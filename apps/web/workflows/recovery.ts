import { defineHook, FatalError, getStepMetadata, getWorkflowMetadata, getWritable } from "workflow";
import { generateText, Output } from "ai";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { sql, DatabricksError } from "@/lib/databricks";
import { DEFAULT_MODEL, fallbacksFor, gatewayTags } from "@/lib/models";
import { readGateway } from "@/lib/run-metrics";

/**
 * Disruption recovery as a durable workflow (Vercel Workflows / Workflow SDK).
 *
 *   assess impact -> find recovery options -> draft plan (LLM) -> WAIT for a
 *   human ops controller -> write the approved plan back to Databricks
 *
 * Why durable: the approval wait can be minutes or hours, and the run must
 * survive function timeouts, crashes and new deployments in between. Each step's
 * result is persisted; on resume the workflow replays from the log and does not
 * re-run completed steps. In particular the LLM call is never paid for twice.
 *
 * Why a workflow and not a tool on the chat agent: this is the only path that
 * WRITES to the customer's system of record, so it gets an explicit approval gate,
 * an audit trail (the run log) and idempotent write-back.
 */

// ---------- event stream for the UI ----------
export type RecoveryEvent =
  | { type: "step"; step: StepName; state: "running" | "done" | "retrying"; detail?: string; at: string; attempt?: number }
  | { type: "plan"; plan: RecoveryPlan; model: string; costUsd?: number; attempts?: { model: string; success: boolean }[] }
  | { type: "awaiting_approval"; token: string }
  | { type: "decision"; approved: boolean; approver: string; comment?: string }
  | { type: "done"; outcome: "written" | "rejected"; planId?: string };
type StepName = "assess" | "options" | "draft" | "approval" | "writeback";

// ---------- human approval ----------
export const approvalHook = defineHook({
  schema: z.object({
    approved: z.boolean(),
    approver: z.string().trim().min(1).max(60),
    comment: z.string().max(300).optional(),
  }),
});
export const approvalToken = (runId: string) => `recovery-approval:${runId}`;

// ---------- plan schema (LLM structured output) ----------
const planSchema = z.object({
  summary: z.string().describe("Two sentences: what happened and what we recommend."),
  recommended_option_id: z.string(),
  options: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        actions: z.array(z.string()).min(1).max(6),
        est_cost_gbp: z.number().describe("Passenger care + compensation + ops cost estimate, using the cost rules given."),
        pax_impact: z.string(),
        risks: z.array(z.string()).max(3),
      })
    )
    .min(2)
    .max(3),
});
export type RecoveryPlan = z.infer<typeof planSchema>;

export type RecoveryInput = { disruptionId: string; injectFault?: boolean };

export async function disruptionRecovery(input: RecoveryInput) {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();
  const events = getWritable<RecoveryEvent>();

  const impact = await assessImpact(input.disruptionId, input.injectFault ? `${workflowRunId}:assess` : undefined, events);
  const options = await findRecoveryOptions(impact, events);
  const drafted = await draftPlan(impact, options, events);

  // Durable pause. No compute runs (or is billed) while we wait; the run survives
  // deploys. The token is derived from the run id so the UI can address it.
  const hook = approvalHook.create({ token: approvalToken(workflowRunId) });
  await hook.getConflict(); // commit the hook registration before telling the UI it can approve
  await emit(events, { type: "awaiting_approval", token: approvalToken(workflowRunId) });
  const decision = await hook;
  await emit(events, { type: "decision", ...decision });

  if (!decision.approved) {
    await emit(events, { type: "done", outcome: "rejected" }, true);
    return { outcome: "rejected" as const };
  }

  await writeBack(workflowRunId, impact, drafted, decision.approver, events);
  await emit(events, { type: "done", outcome: "written", planId: workflowRunId }, true);
  return { outcome: "written" as const, planId: workflowRunId };
}

// ---------- steps ----------
// Each "use step" function runs as its own durable unit: automatic retries on
// thrown errors, result persisted on success.

async function emit(events: WritableStream<RecoveryEvent>, ev: RecoveryEvent, close = false) {
  "use step";
  const w = events.getWriter();
  await w.write(ev);
  w.releaseLock();
  if (close) await events.close();
}

// Plain helpers (not steps): called from inside steps to stream progress.
async function write(events: WritableStream<RecoveryEvent>, ev: RecoveryEvent) {
  const w = events.getWriter();
  await w.write(ev);
  w.releaseLock();
}
const progress = (events: WritableStream<RecoveryEvent>, ev: Omit<Extract<RecoveryEvent, { type: "step" }>, "type" | "at">) =>
  write(events, { type: "step", at: new Date().toISOString(), ...ev });

type Impact = {
  disruption: { id: string; flight_no: string; route: string; reason: string; status: string; pax_count: number; created_at: string };
  flight: { scheduled_at: string; status: string; detail: string; tail_no: string | null; base: string | null } | null;
  tail: { tail_no: string; status: string; health_score: number; ata_chapter: string } | null;
};

async function assessImpact(disruptionId: string, failOnceKey: string | undefined, events: WritableStream<RecoveryEvent>): Promise<Impact> {
  "use step";
  const { attempt } = getStepMetadata();
  await progress(events, { step: "assess", state: "running", attempt, detail: `Reading disruption ${disruptionId} from Databricks` });
  try {
    const d = await sql<Impact["disruption"]>(
      "SELECT id, flight_no, route, reason, status, pax_count, created_at FROM airline_hub.disruption_events WHERE id = :id",
      [{ name: "id", value: disruptionId }],
      { failOnceKey }
    );
    if (!d.rows[0]) throw new FatalError(`Disruption ${disruptionId} not found`); // not retryable
    const f = await sql<NonNullable<Impact["flight"]>>(
      `SELECT f.scheduled_at, f.status, f.detail, a.tail_no, a.base FROM airline_hub.flights_live f
         LEFT JOIN airline_hub.flight_tail_assignments a ON a.flight_no = f.flight_no WHERE f.flight_no = :fn`,
      [{ name: "fn", value: d.rows[0].flight_no }]
    );
    const tailNo = f.rows[0]?.tail_no ?? null;
    const t = tailNo
      ? await sql<NonNullable<Impact["tail"]>>("SELECT tail_no, status, health_score, ata_chapter FROM airline_hub.tails_health WHERE tail_no = :t", [{ name: "t", value: tailNo }])
      : { rows: [] };
    const impact = { disruption: d.rows[0], flight: f.rows[0] ?? null, tail: t.rows[0] ?? null };
    await progress(events, { step: "assess", state: "done", attempt, detail: `${impact.disruption.flight_no} ${impact.disruption.route}: ${impact.disruption.reason}, ${impact.disruption.pax_count} pax` });
    return impact;
  } catch (e) {
    if (e instanceof DatabricksError && e.retryable) {
      // Surface the retry in the UI, then rethrow so the workflow runtime retries this step.
      await progress(events, { step: "assess", state: "retrying", attempt, detail: `${e.message.replace(/\.$/, "")}. Retrying with backoff.` });
    }
    throw e;
  }
}
assessImpact.maxRetries = 4;

type Options = {
  spareTails: { tail_no: string; fleet_type: string; health_score: number; assigned_flights: number }[];
  standbyCrew: { crew_id: string; name: string; role: string; base: string; fatigue_score: number }[];
  revenueAtRisk: { route: string; revenue_impact_gbp: number; rec_type: string }[];
};

async function findRecoveryOptions(impact: Impact, events: WritableStream<RecoveryEvent>): Promise<Options> {
  "use step";
  await progress(events, { step: "options", state: "running", detail: "Querying spare aircraft, standby crew and revenue at risk" });
  const [tails, crew, rev] = await Promise.all([
    sql<Options["spareTails"][number]>(
      `SELECT t.tail_no, t.fleet_type, t.health_score, COUNT(a.flight_no) AS assigned_flights
         FROM airline_hub.tails_health t LEFT JOIN airline_hub.flight_tail_assignments a ON a.tail_no = t.tail_no
        WHERE t.status = 'healthy' GROUP BY t.tail_no, t.fleet_type, t.health_score ORDER BY assigned_flights, t.health_score DESC LIMIT 4`
    ),
    sql<Options["standbyCrew"][number]>(
      "SELECT crew_id, name, role, base, fatigue_score FROM airline_hub.crew_roster WHERE status = 'standby' ORDER BY fatigue_score"
    ),
    sql<Options["revenueAtRisk"][number]>(
      "SELECT route, revenue_impact_gbp, rec_type FROM airline_hub.rms_recommendations WHERE route = :r",
      [{ name: "r", value: impact.disruption.route }]
    ),
  ]);
  const options = { spareTails: tails.rows, standbyCrew: crew.rows, revenueAtRisk: rev.rows };
  await progress(events, { step: "options", state: "done", detail: `${options.spareTails.length} spare tails, ${options.standbyCrew.length} standby crew` });
  return options;
}

const COST_RULES = `Cost rules (GBP, per passenger): care voucher 15 for delays over 2h; hotel 95 if overnight;
UK261 compensation 220 for cancellations or arrival delay over 3h on short-haul (unless extraordinary circumstances: weather and ATC are extraordinary, tech and crew are not);
rebooking on a later own flight 0; rebooking on another carrier 180. Wet-lease or spare-aircraft swap ops cost 4,000 flat.`;

async function draftPlan(impact: Impact, options: Options, events: WritableStream<RecoveryEvent>) {
  "use step";
  await progress(events, { step: "draft", state: "running", detail: `Drafting options with ${DEFAULT_MODEL} via AI Gateway` });
  const result = await generateText({
    model: DEFAULT_MODEL,
    providerOptions: { gateway: { models: fallbacksFor(DEFAULT_MODEL), tags: gatewayTags("recovery-workflow") } },
    output: Output.object({ schema: planSchema }),
    // 4000, not 1500: reasoning models (gpt-5-mini is the free-tier fallback) spend
    // part of the budget on hidden reasoning tokens. At 1500 the JSON was cut off and
    // failed to parse (AI_NoObjectGeneratedError). Still a hard cap per draft.
    maxOutputTokens: 4000,
    system: `You are an airline Integrated Operations Control Centre planner. Propose 2-3 concrete recovery options for one disruption, using ONLY the data given. Reference tails, crew ids and flight numbers exactly. ${COST_RULES}`,
    prompt: JSON.stringify({ impact, options }),
  });
  const plan = result.output;
  const gw = readGateway(result.providerMetadata);
  const servedBy = gw.served ?? result.response.modelId;
  await write(events, { type: "plan", plan, model: servedBy, costUsd: gw.costUsd, attempts: gw.attempts });
  await progress(events, { step: "draft", state: "done", detail: `${plan.options.length} options drafted by ${servedBy}` });
  return { plan, model: servedBy };
}
draftPlan.maxRetries = 2;

async function writeBack(runId: string, impact: Impact, drafted: { plan: RecoveryPlan; model: string }, approver: string, events: WritableStream<RecoveryEvent>) {
  "use step";
  await progress(events, { step: "writeback", state: "running", detail: "Writing approved plan to airline_hub.recovery_plans" });
  const chosen = drafted.plan.options.find((o) => o.id === drafted.plan.recommended_option_id) ?? drafted.plan.options[0];
  // Idempotent: plan_id = run id, ON CONFLICT DO NOTHING. If this step is retried
  // after the INSERT landed but before the step was recorded, no duplicate row.
  await sql(
    `INSERT INTO airline_hub.recovery_plans (plan_id, disruption_id, flight_no, summary, actions_json, est_cost_gbp, approved_by, approved_at, model_used)
     VALUES (:id, :d, :f, :s, :a, :c, :by, now(), :m) ON CONFLICT (plan_id) DO NOTHING`,
    [
      { name: "id", value: runId },
      { name: "d", value: impact.disruption.id },
      { name: "f", value: impact.disruption.flight_no },
      { name: "s", value: `${chosen.title}: ${drafted.plan.summary}` },
      { name: "a", value: JSON.stringify(chosen.actions) },
      { name: "c", value: chosen.est_cost_gbp },
      { name: "by", value: approver },
      { name: "m", value: drafted.model },
    ]
  );
  try {
    // The cockpit's "approved plans" panel reads a cached query tagged
    // recovery-plans; expire it so the next view shows this plan.
    revalidateTag("recovery-plans", { expire: 0 });
  } catch (e) {
    console.warn("revalidateTag outside request scope; plan list will refresh on its 30s cacheLife", e);
  }
  await progress(events, { step: "writeback", state: "done", detail: `Plan ${runId.slice(0, 12)}… written, approved by ${approver}` });
}
