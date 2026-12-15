import { generateText, isStepCount, tool } from "ai";
import { z } from "zod";
import { DEFAULT_MODEL, fallbacksFor, gatewayTags } from "@/lib/models";
import { readGateway } from "@/lib/run-metrics";
import { fetchRouteMargins, type MarginResult } from "@/lib/revenue";
import { checkSummary, rankRoutes } from "@/lib/margin-check";

export const maxDuration = 60;

/**
 * Morning Margin Review: "Which routes missed their margin budget in November?"
 *
 * The model's job is narrow: turn the question into a period and call one
 * read-only tool, then write a short summary. Application code owns everything
 * the analyst relies on:
 *  - the figures come from the Revenue API response, never from model output;
 *  - the ranking is computed in code;
 *  - the summary is checked against the source and withheld if it cites anything
 *    the API did not return;
 *  - if the Revenue API fails, no figures and no summary are shown, so an outage
 *    can never look like "zero routes missed".
 */
export async function POST(req: Request) {
  const { question, simulateOutage } = (await req.json().catch(() => ({}))) as { question?: string; simulateOutage?: boolean };
  if (!question || typeof question !== "string" || question.length > 500) {
    return Response.json({ status: "invalid", message: "Ask a question of up to 500 characters." }, { status: 400 });
  }

  let fetched: MarginResult | null = null;
  let month: string | null = null;
  const today = new Date().toISOString().slice(0, 10);
  const started = Date.now();

  const getRouteMargins = tool({
    description: "Route margin actuals vs budget for one month from the airline's Revenue API. Read-only. Returns route-level aggregates only.",
    inputSchema: z.object({ month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).describe("Calendar month as YYYY-MM") }),
    execute: async ({ month: m }) => {
      month = m;
      fetched = await fetchRouteMargins(m, { simulateOutage: !!simulateOutage });
      if (!fetched.ok) return { error: fetched.code, message: "Revenue figures are unavailable. Do not state or estimate any figures." };
      // Data boundary: only route aggregates reach the model provider.
      return { period: fetched.data.period, routes: fetched.data.routes };
    },
  });

  let summary: string | null = null;
  let modelError: string | null = null;
  let gw: ReturnType<typeof readGateway> = {};
  try {
    const result = await generateText({
      model: DEFAULT_MODEL,
      providerOptions: { gateway: { models: fallbacksFor(DEFAULT_MODEL), tags: gatewayTags("margin-review") } },
      tools: { getRouteMargins },
      stopWhen: isStepCount(3),
      maxOutputTokens: 3000,
      system: `You help a revenue analyst prepare the morning revenue meeting. Today is ${today}.
Call getRouteMargins exactly once with the month the analyst means. A month name without a year means its most recent occurrence that has fully ended.
Then write at most 3 sentences: which routes missed their margin budget, biggest gap first, quoting actual, budget and gap exactly as returned, in the form "LGW-AMS: 12% actual vs 16% budget, -4 pp". Never write field names.
Write route codes exactly as returned (e.g. LGW-AMS). Do not explain causes: these figures do not show them. If the tool returns an error, reply only: "Figures unavailable."`,
      prompt: question,
    });
    summary = result.text.trim() || null;
    gw = readGateway(result.providerMetadata);
  } catch (e) {
    modelError = (e as Error).message.slice(0, 200);
    console.error("margin-review model error", modelError);
  }

  // If the model failed before calling the tool, read the month without it so the
  // analyst still gets the verified table (with no summary).
  if (!fetched && modelError) {
    const m = monthFromText(question, new Date());
    if (m) { month = m; fetched = await fetchRouteMargins(m, { simulateOutage: !!simulateOutage }); }
  }

  const trace = { requestedModel: DEFAULT_MODEL, modelError, served: gw.served, attempts: gw.attempts, costUsd: gw.costUsd, ms: Date.now() - started };
  const f = fetched as MarginResult | null;

  if (!f) {
    return Response.json({ status: modelError ? "model_unavailable" : "no_period", message: modelError ? "The assistant is unavailable and no figures were fetched. Try again." : "I could not tell which month you mean. Try e.g. \"in November\".", trace });
  }
  if (!f.ok) {
    // Outage: withhold figures AND the summary, and say why.
    return Response.json({ status: "unavailable", month, message: `The revenue service did not return figures (${f.code}, HTTP ${f.status}). Nothing is shown rather than a partial or guessed answer.`, trace: { ...trace, apiMs: f.ms } });
  }

  const ranked = rankRoutes(f.data.routes);
  const check = summary ? checkSummary(summary, f.data.routes) : null;
  return Response.json({
    status: "ok",
    month,
    routes: ranked,
    missedCount: ranked.filter((r) => r.gap_pp < 0).length,
    summary: check?.ok ? summary : null,
    summaryCheck: check ?? { ok: false, unsupported: [], reason: modelError ? "model unavailable" : "no summary" },
    source: f.data,
    trace: { ...trace, apiMs: f.ms },
  });
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
/** Deterministic fallback: "November" -> most recent fully ended November as YYYY-MM. */
function monthFromText(text: string, now: Date): string | null {
  const iso = text.match(/\b(20\d\d)-(0[1-9]|1[0-2])\b/);
  if (iso) return iso[0];
  const idx = MONTHS.findIndex((m) => new RegExp(`\\b${m}\\b`, "i").test(text));
  if (idx < 0) return null;
  const year = idx < now.getUTCMonth() ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  return `${year}-${String(idx + 1).padStart(2, "0")}`;
}
