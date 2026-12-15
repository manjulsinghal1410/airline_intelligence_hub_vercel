"use client";
import { useState } from "react";
import type { RouteMargin, MarginResponse } from "@/lib/revenue";

// Column label for actual minus budget. The release-preview demo changes this one
// string on a branch so the analyst can compare preview and production side by side.
const GAP_LABEL = "Gap in percentage points";

type Attempt = { model: string; success: boolean; error?: string };
type Trace = { requestedModel: string; served?: string; attempts?: Attempt[]; costUsd?: number; ms: number; apiMs?: number };
type Result =
  | { status: "ok"; month: string; routes: RouteMargin[]; missedCount: number; summary: string | null; summaryCheck: { ok: boolean; unsupported: string[]; reason?: string }; source: MarginResponse; trace: Trace }
  | { status: "unavailable" | "no_period" | "model_unavailable" | "invalid"; month?: string; message: string; trace?: Trace };

const PROMPTS = [
  "Which routes missed their margin budget in November?",
  "Which routes missed their margin budget in October?",
  "How far below budget was LGW-AMS in November?",
];
const pp = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)} pp`;
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function MarginReview() {
  const [q, setQ] = useState(PROMPTS[0]);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [showSource, setShowSource] = useState(false);

  async function ask(question: string, simulateOutage = false) {
    setQ(question); setBusy(true); setRes(null); setShowSource(false);
    const r = await fetch("/api/margin-review", { method: "POST", body: JSON.stringify({ question, simulateOutage }) });
    setRes(await r.json().catch(() => ({ status: "model_unavailable", message: `Request failed (${r.status})` })));
    setBusy(false);
  }

  return (
    <div>
      <div className="card-dark">
        <form className="row" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
          <input style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} />
          <button type="submit" disabled={busy}>{busy ? "Checking…" : "Ask"}</button>
        </form>
        <div className="app-card-samples" style={{ marginTop: 10 }}>
          {PROMPTS.map((p) => (
            <button key={p} className="sample-pill" disabled={busy} onClick={() => ask(p)}>
              <span style={{ color: "var(--brand-primary)", marginRight: 6, fontWeight: 700 }}>›</span>{p}
            </button>
          ))}
          <button className="sample-pill" disabled={busy} onClick={() => ask(PROMPTS[0], true)}>
            <span style={{ color: "#FF3B30", marginRight: 6, fontWeight: 700 }}>›</span>Same question, revenue service unavailable (canned outage)
          </button>
        </div>
      </div>

      {busy && <div className="skel" style={{ height: 160, marginBottom: 14 }} />}

      {res && res.status !== "ok" && (
        <div className="card-dark" style={{ borderLeft: `3px solid ${res.status === "unavailable" ? "#FF3B30" : "#FFB300"}` }}>
          <div className="section-title">{res.status === "unavailable" ? "Figures withheld: revenue service unavailable" : "No answer"}</div>
          <p style={{ margin: 0, color: "#9CA3AF", fontSize: 13 }}>{res.message}</p>
          {res.trace && <TraceLine t={res.trace} />}
        </div>
      )}

      {res?.status === "ok" && (
        <div className="card-dark">
          <div className="panel-head">
            <div className="section-title" style={{ margin: 0 }}>{monthName(res.month)}: {res.missedCount} of {res.routes.length} routes missed their margin budget</div>
            <span className="vbadge cache">figures from the Revenue API, not from the model</span>
          </div>
          {res.summary ? (
            <p style={{ fontSize: 14, lineHeight: 1.6, margin: "0 0 4px" }}>{res.summary} <span className="vbadge static">✓ checked against source</span></p>
          ) : (
            <p className="muted" style={{ fontSize: 13 }}>
              Summary withheld{res.summaryCheck.unsupported.length ? `: it cited ${res.summaryCheck.unsupported.join(", ")}, which the source did not return` : res.summaryCheck.reason ? ` (${res.summaryCheck.reason})` : ""}. The verified table below is unaffected.
            </p>
          )}
          <p className="muted" style={{ fontSize: 12, margin: "6px 0 14px" }}>These figures show where to look first. They do not show what caused a gap.</p>
          <table className="data-table">
            <thead><tr><th>#</th><th>Route</th><th>Actual margin</th><th>Budget margin</th><th>{GAP_LABEL}</th></tr></thead>
            <tbody>
              {res.routes.map((r, i) => (
                <tr key={r.route} className={r.gap_pp < 0 ? "risk" : ""}>
                  <td className="muted">{i + 1}</td>
                  <td className="mono">{r.route.replace("-", "–")}</td>
                  <td>{r.actual_margin_pct}%</td>
                  <td>{r.budget_margin_pct}%</td>
                  <td className={r.gap_pp < 0 ? "s-error" : "s-success"}>{pp(r.gap_pp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="vercel-meta">Gap = actual margin − budget margin, in percentage points. Margin definition owned by the Revenue API: {res.source.definition.split(".")[0]}.</div>
          <TraceLine t={res.trace} />
          <div style={{ marginTop: 10 }}>
            <button className="secondary" onClick={() => setShowSource((s) => !s)}>{showSource ? "Hide" : "Open"} the source response</button>
          </div>
          {showSource && <pre className="tool-call" style={{ whiteSpace: "pre-wrap", maxHeight: 320, overflow: "auto" }}>{JSON.stringify(res.source, null, 2)}</pre>}
        </div>
      )}
    </div>
  );
}

function TraceLine({ t }: { t: Trace }) {
  const failed = t.attempts?.filter((a) => !a.success) ?? [];
  return (
    <div className="trace">
      getRouteMargins → Revenue API{t.apiMs !== undefined ? ` ${t.apiMs}ms` : ""} · requested {t.requestedModel} · served by {t.served ?? "?"}
      {failed.length > 0 && <span className="s-retrying"> · GATEWAY FAILOVER ({failed.map((a) => `${a.model}: ${a.error ?? "error"}`).join("; ")})</span>}
      {t.costUsd !== undefined && ` · $${t.costUsd.toFixed(4)}`} · {(t.ms / 1000).toFixed(1)}s
    </div>
  );
}
