import Link from "next/link";
import { io } from "next/cache";
import {
  getAtaBreakdown, getCrew, getDisruptionBoard, getFlights, getFleetHealth, getKpis, getOpenDisruptions,
  getRecoveryPlans, getRmsRecommendations,
} from "@/lib/data";
import type { HubApp } from "@/lib/apps";
import { askHref } from "@/lib/apps";

// Server components for the Hub pages. Each one awaits a "use cache" function
// tagged by domain, so it renders from cache on a hit and streams in behind a
// Suspense fallback on a miss. Class names are the original Hub's (styles.css).

const ukTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const gbp = (v: number) => `£${Math.round(v).toLocaleString("en-GB")}`;

/** The one piece of Vercel-specific chrome: shows that a block came from cache, and how old the entry is. */
export function CacheMeta({ tag, cachedAt, ms, cold }: { tag: string; cachedAt: string; ms?: number; cold?: boolean }) {
  return (
    <div className="vercel-meta">
      cache tag &apos;{tag}&apos; · built {ukTime(cachedAt)} UK
      {ms !== undefined && ` · warehouse ${ms}ms${cold ? " (cold start)" : ""}`}
    </div>
  );
}

// ---------- Shell: LIVE OPS ticker ----------

export function TickerFallback() {
  return (
    <div className="ticker">
      <div className="ticker-label">LIVE OPS</div>
      <div className="ticker-track"><div className="ticker-item"><span style={{ color: "#9CA3AF" }}>Connecting to the lakehouse…</span></div></div>
    </div>
  );
}

export async function FlightTicker() {
  const { rows } = await getFlights();
  const items = [...rows, ...rows];
  return (
    <div className="ticker">
      <div className="ticker-label">LIVE OPS</div>
      <div className="ticker-track">
        {items.map((f, i) => (
          <div className="ticker-item" key={i}>
            <span className="ticker-flight">{f.flight_no}</span>
            <span className="ticker-route">{f.route.replace("-", "→")}</span>
            <span className={`ticker-status ${f.status}`}>{f.status.replace("_", " ").toUpperCase()}</span>
            <span style={{ color: "#9CA3AF" }}>{f.detail}</span>
            <span className="ticker-sep">·</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Home ----------

export async function HeroBanner() {
  const [{ rows: flights }, { rows: kpis }, crew] = await Promise.all([getFlights(), getKpis(), getCrew()]);
  const kpi = (id: string) => kpis.find((k) => k.kpi_id === id)?.value ?? 0;
  const chips = [
    { label: "Flights Today", value: String(flights.length) },
    { label: "Disruptions", value: String(Math.round(kpi("active_disruptions"))) },
    { label: "Crew On Duty", value: String(crew.roster.filter((c) => c.status === "on_duty").length) },
    { label: "Load Factor", value: `${kpi("load_factor_pct").toFixed(1)}%` },
  ];
  return (
    <div className="hero-chips">
      {chips.map((c) => (
        <div className="stat-chip" key={c.label}>
          <span className="stat-chip-label">{c.label}</span>
          <span className="stat-chip-value">{c.value}</span>
        </div>
      ))}
    </div>
  );
}

const TILES: { id: string; label: string; href: string; fmt: (v: number) => string }[] = [
  { id: "active_disruptions", label: "Flights in Disruption", href: "/disruption", fmt: (v) => String(Math.round(v)) },
  { id: "revenue_today_gbp_m", label: "Revenue Today", href: "/rms", fmt: (v) => `£${v.toFixed(2)}m` },
  { id: "fleet_avg_health", label: "Fleet Health", href: "/reliability", fmt: (v) => `${v.toFixed(1)}%` },
  { id: "illegal_pairings_per_1k", label: "Crew Risk (illegal / 1k)", href: "/crew", fmt: (v) => String(Math.round(v)) },
  { id: "load_factor_pct", label: "Load Factor", href: "/rms", fmt: (v) => `${v.toFixed(1)}%` },
];

export function KpiSkeleton() {
  return (
    <div className="kpi-grid">
      {TILES.map((t) => (
        <div className="kpi-tile" key={t.id}>
          <div className="skel" style={{ height: 12, width: "60%", marginBottom: 12 }} />
          <div className="skel" style={{ height: 28, width: "40%" }} />
        </div>
      ))}
    </div>
  );
}

export async function LiveKpis() {
  const { rows, meta, cachedAt } = await getKpis();
  return (
    <>
      <div className="kpi-grid">
        {TILES.map((t) => {
          const k = rows.find((r) => r.kpi_id === t.id);
          const status = k?.status ?? "info";
          return (
            <Link key={t.id} href={t.href} className={`kpi-tile ${status}`} style={{ textDecoration: "none", color: "inherit" }}>
              <div className="kpi-label">{t.label}</div>
              <div className="kpi-value">{k ? t.fmt(k.value) : "–"}</div>
              <div className={`kpi-status status-${status}`}><span className={`kpi-dot dot-${status}`}></span>{status.toUpperCase()}</div>
            </Link>
          );
        })}
      </div>
      <CacheMeta tag="kpis" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </>
  );
}

export function AppCard({ app, large, href }: { app: HubApp; large?: boolean; href?: string }) {
  return (
    <div className={`app-card ${large ? "large" : ""}`} style={{ borderLeftColor: app.accent }}>
      <div className="app-card-head">
        <div className="app-card-icon" style={{ background: app.accent }}>{app.mono}</div>
        <div style={{ flex: 1 }}>
          <div className="app-card-title">{app.label}</div>
          <div className="app-card-meta">
            <span className="live-badge live"><span className="live-badge-dot"></span>LIVE</span>
            <span className="tag-pill">{app.type}</span>
            <span className="tag-pill">data: Unity Catalog</span>
          </div>
        </div>
        {href && <Link href={href} className="btn">Open →</Link>}
      </div>
      <p className="app-card-blurb">{app.blurb}</p>
      <div className="app-card-metrics">
        {app.metrics.map((m) => (
          <div className="app-card-metric" key={m.label}>
            <div className="app-card-metric-label">{m.label}</div>
            <div className={`app-card-metric-value status-${m.tone}`}>{m.value}</div>
          </div>
        ))}
      </div>
      {large && (
        <div>
          <div className="app-card-samples-title">Try asking the Supervisor Agent</div>
          <div className="app-card-samples">
            {app.samples.map((s) => (
              <Link key={s} href={askHref(s)} className="sample-pill" style={{ textDecoration: "none" }}>
                <span style={{ color: app.accent, marginRight: 6, fontWeight: 700 }}>›</span>{s}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export async function ApprovedPlans() {
  const rows = await getRecoveryPlans();
  if (!rows.length) return <p className="muted" style={{ margin: 0 }}>No plans approved yet. Start a recovery run from the Disruption Engine.</p>;
  return (
    <table className="data-table">
      <thead><tr><th>Flight</th><th>Plan</th><th>Est. cost</th><th>Approved</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.plan_id}>
            <td className="mono">{p.flight_no}</td><td>{p.summary}</td><td>{gbp(p.est_cost_gbp)}</td>
            <td>{p.approved_by}<div className="muted">{ukTime(p.approved_at)} UK</div></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Per-request render info. `await io()` keeps it out of the prerendered shell, so it always streams. */
export async function RequestInfo() {
  await io();
  return (
    <span className="vbadge dyn">
      rendered {ukTime(new Date().toISOString())} UK · region {process.env.VERCEL_REGION ?? "local"}
    </span>
  );
}

// ---------- Revenue Management ----------

export async function RmsRecommendations() {
  const { rows, meta, cachedAt } = await getRmsRecommendations();
  return (
    <>
      <table className="data-table">
        <thead><tr><th>Route</th><th>Action</th><th>Fare</th><th>Impact</th><th>Why</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.rec_id}>
              <td className="mono">{r.route}</td>
              <td className={r.rec_type === "DECREASE" ? "s-warning" : "s-success"}>{r.rec_type}</td>
              <td className="mono">£{r.current_price_gbp.toFixed(0)} → £{r.recommended_price_gbp.toFixed(0)}</td>
              <td className={r.revenue_impact_gbp < 0 ? "s-error" : "s-success"}>{gbp(r.revenue_impact_gbp)}</td>
              <td className="muted">{r.reasoning}<div>confidence {(r.confidence * 100).toFixed(0)}%</div></td>
              <td>{r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <CacheMeta tag="rms" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </>
  );
}

// ---------- Fleet Reliability ----------

export async function FleetHealth() {
  const [{ rows, meta, cachedAt }, ata] = await Promise.all([getFleetHealth(), getAtaBreakdown()]);
  return (
    <div className="grid g2">
      <div>
        <div className="section-title">Health score by tail (lowest first)</div>
        <table className="data-table">
          <thead><tr><th>Tail</th><th>Type</th><th>Health</th><th>Top ATA</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.tail_no} className={r.status === "aog" ? "risk" : ""}>
                <td className="mono">{r.tail_no}</td><td>{r.fleet_type}</td>
                <td className={r.health_score < 50 ? "s-error" : r.health_score < 70 ? "s-warning" : "s-success"}>{r.health_score.toFixed(1)}</td>
                <td className="mono">{r.ata_chapter}</td>
                <td className={`s-${r.status}`}>{r.status.toUpperCase()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <CacheMeta tag="fleet" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
      </div>
      <div>
        <div className="section-title">ATA chapters with most defects (30 days)</div>
        <table className="data-table">
          <thead><tr><th>Tail</th><th>ATA</th><th>Defects</th><th>Severity</th></tr></thead>
          <tbody>
            {ata.rows.map((a) => (
              <tr key={a.tail_no + a.ata_chapter}>
                <td className="mono">{a.tail_no}</td><td className="mono">{a.ata_chapter}</td><td>{a.defects_30d}</td>
                <td className={`s-${a.severity}`}>{a.severity}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Crew Optimiser ----------

export async function CrewBoard() {
  const { roster, pairings, meta, cachedAt } = await getCrew();
  return (
    <div className="grid g2">
      <div>
        <div className="section-title">Roster by fatigue (highest first)</div>
        <table className="data-table">
          <thead><tr><th>Crew</th><th>Role</th><th>Base</th><th>Status</th><th>Fatigue</th><th>Hours 28d</th></tr></thead>
          <tbody>
            {roster.map((c) => (
              <tr key={c.crew_id}>
                <td>{c.name}<div className="muted mono">{c.crew_id}</div></td><td>{c.role}</td><td className="mono">{c.base}</td>
                <td>{c.status.replace("_", " ")}</td>
                <td className={c.fatigue_score >= 80 ? "s-error" : c.fatigue_score >= 60 ? "s-warning" : "s-success"}>{c.fatigue_score}</td>
                <td>{c.hours_28d.toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <CacheMeta tag="crew" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
      </div>
      <div>
        <div className="section-title">Pairings</div>
        <table className="data-table">
          <thead><tr><th>Pairing</th><th>Rotation</th><th>Start</th><th>Max fatigue</th><th>Legal</th></tr></thead>
          <tbody>
            {pairings.map((p) => (
              <tr key={p.pairing_id} className={p.illegal ? "risk" : ""}>
                <td className="mono">{p.pairing_id}</td><td className="mono">{p.rotation}</td><td>{ukTime(p.start_at).slice(0, 5)}</td>
                <td>{p.fatigue_max}</td>
                <td className={p.illegal ? "s-error" : "s-success"}>{p.illegal ? `ILLEGAL${p.missing ? ` · no ${p.missing}` : ""}` : "OK"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Disruption Engine: live task board ----------

const REASON: Record<string, string> = { tech: "Tech", weather: "Weather", crew: "Crew", atc: "ATC" };

export async function DisruptionKanban() {
  const { rows, meta, cachedAt } = await getDisruptionBoard();
  const cols = [
    { col: "Action Required", items: rows.filter((d) => d.status === "open") },
    { col: "In Progress", items: rows.filter((d) => d.status === "in_progress") },
    { col: "Resolved", items: rows.filter((d) => d.status === "resolved") },
  ];
  return (
    <>
      <div className="kanban">
        {cols.map((c) => (
          <div className="kanban-column" key={c.col}>
            <div className="kanban-col-title">{c.col} ({c.items.length})</div>
            {c.items.map((d) => {
              const sev = d.status === "resolved" ? "success" : d.priority === "high" ? "error" : "warning";
              const spend = (d.voucher_cost_gbp ?? 0) + (d.hotel_cost_gbp ?? 0);
              return (
                <div className={`kanban-card ${sev}`} key={d.id}>
                  <div className="kanban-card-title">{d.flight_no} {d.status === "resolved" ? "resolved" : d.status === "open" ? "needs a decision" : "in recovery"}</div>
                  <div className="kanban-card-meta">
                    {d.route.replace("-", " → ")} · {d.pax_count} PAX · {REASON[d.reason] ?? d.reason} · {d.priority}
                    {spend > 0 && ` · ${gbp(spend)} spent`}
                  </div>
                  {d.status !== "resolved" && (
                    <div style={{ marginTop: 8 }}>
                      <Link href={`/disruption?d=${d.id}#recover`} className="btn btn-secondary" style={{ padding: "4px 10px", fontSize: 11.5 }}>Start recovery →</Link>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <CacheMeta tag="disruptions" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </>
  );
}

/** Open disruptions for the recovery starter form. */
export async function openDisruptions() {
  return (await getOpenDisruptions()).rows;
}
