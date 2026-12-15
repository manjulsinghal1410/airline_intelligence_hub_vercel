"use client";
import { useEffect, useState } from "react";
import type { RecoveryEvent, RecoveryPlan } from "@/workflows/recovery";

const STEPS = [
  ["assess", "Assess impact (Databricks)"],
  ["options", "Find spare tails, standby crew, revenue at risk"],
  ["draft", "Draft options (LLM via AI Gateway)"],
  ["approval", "Ops controller approval (durable pause)"],
  ["writeback", "Write approved plan back to Databricks"],
] as const;

export function RunView({ runId }: { runId: string }) {
  const [events, setEvents] = useState<RecoveryEvent[]>([]);
  const [conn, setConn] = useState<"connecting" | "live" | "ended">("connecting");
  const [runStatus, setRunStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/recovery/${runId}/stream`);
      if (!res.body) return;
      setConn("live");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      while (!cancelled) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        const parsed = lines.filter(Boolean).map((l) => JSON.parse(l) as RecoveryEvent);
        if (parsed.length) setEvents((e) => [...e, ...parsed]);
      }
      setConn("ended");
      const st = await fetch(`/api/recovery/${runId}/status`).then((r) => r.json()).catch(() => null);
      if (!cancelled && st) setRunStatus(st.status);
    })();
    return () => { cancelled = true; };
  }, [runId]);

  const plan = events.findLast((e) => e.type === "plan") as Extract<RecoveryEvent, { type: "plan" }> | undefined;
  const awaiting = events.some((e) => e.type === "awaiting_approval");
  const decision = events.findLast((e) => e.type === "decision") as Extract<RecoveryEvent, { type: "decision" }> | undefined;
  const done = events.findLast((e) => e.type === "done") as Extract<RecoveryEvent, { type: "done" }> | undefined;
  const stepState = (name: string) => {
    if (name === "approval") return decision ? "done" : awaiting ? "running" : "";
    const last = events.filter((e) => e.type === "step" && e.step === name).at(-1) as Extract<RecoveryEvent, { type: "step" }> | undefined;
    return last?.state ?? "";
  };

  return (
    <div className="grid g2">
      <section className="panel">
        <div className="panel-head"><h2>Run timeline</h2><span className="badge mono">{runId.slice(0, 18)}… · stream {conn}</span></div>
        <ul className="timeline">
          {STEPS.map(([name, label]) => (
            <li key={name} className={stepState(name)}>
              <b>{label}</b> <span className={`s-${stepState(name)}`}>{stepState(name)}</span>
              {events.filter((e): e is Extract<RecoveryEvent, { type: "step" }> => e.type === "step" && e.step === name).map((e, i) => (
                <div key={i} className="mono muted">
                  {new Date(e.at).toLocaleTimeString("en-GB")} {e.attempt ? `[attempt ${e.attempt}] ` : ""}{e.detail}
                </div>
              ))}
              {name === "approval" && decision && (
                <div className="mono muted">{decision.approved ? "Approved" : "Rejected"} by {decision.approver}{decision.comment ? `: ${decision.comment}` : ""}</div>
              )}
            </li>
          ))}
        </ul>
        {!done && runStatus === "failed" && <div className="callout s-critical" style={{ marginTop: 12 }}>Run failed after exhausting step retries. Nothing was written. See the run in the Vercel Workflows dashboard.</div>}
        {done && <div className="callout" style={{ marginTop: 12 }}>{done.outcome === "written" ? <>Plan written to Databricks. <a href="/">See it on the cockpit →</a></> : "Plan rejected. Nothing was written."}</div>}
      </section>
      <section className="grid" style={{ alignContent: "start" }}>
        {plan && <PlanCard plan={plan.plan} model={plan.model} costUsd={plan.costUsd} />}
        {awaiting && !decision && <Approve runId={runId} />}
      </section>
    </div>
  );
}

function PlanCard({ plan, model, costUsd }: { plan: RecoveryPlan; model: string; costUsd?: number }) {
  return (
    <div className="panel">
      <div className="panel-head"><h2>Drafted plan</h2><span className="badge">{model}{costUsd !== undefined ? ` · $${costUsd.toFixed(4)}` : ""}</span></div>
      <p>{plan.summary}</p>
      <div className="grid" style={{ gap: 10 }}>
        {plan.options.map((o) => (
          <div key={o.id} className={`option ${o.id === plan.recommended_option_id ? "rec" : ""}`}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>{o.title}</b>
              <span>{o.id === plan.recommended_option_id && <span className="badge b-static">recommended</span>} £{Math.round(o.est_cost_gbp).toLocaleString()}</span>
            </div>
            <ul>{o.actions.map((a, i) => <li key={i}>{a}</li>)}</ul>
            <div className="muted">Pax: {o.pax_impact}</div>
            {o.risks.length > 0 && <div className="muted">Risks: {o.risks.join("; ")}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Approve({ runId }: { runId: string }) {
  const [approver, setApprover] = useState("Duty Ops Controller");
  const [pin, setPin] = useState("");
  const [comment, setComment] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  async function decide(approved: boolean) {
    setErr(null);
    const r = await fetch(`/api/recovery/${runId}/decision`, { method: "POST", body: JSON.stringify({ approved, approver, comment, pin }) });
    if (r.ok) setSent(true);
    else setErr((await r.json()).error);
  }
  if (sent) return <div className="panel muted">Decision sent. The workflow is resuming…</div>;
  return (
    <div className="panel">
      <h2>Approval required</h2>
      <p className="muted">The run is paused and using no compute. It will wait here through deploys until someone decides.</p>
      <div className="grid" style={{ gap: 8 }}>
        <input value={approver} onChange={(e) => setApprover(e.target.value)} placeholder="Approver name" />
        <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Comment (optional)" />
        <input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Approver PIN" type="password" />
        <div className="row">
          <button onClick={() => decide(true)}>Approve & write back</button>
          <button className="danger" onClick={() => decide(false)}>Reject</button>
        </div>
        {err && <div className="s-critical">{err}</div>}
      </div>
    </div>
  );
}
