import { io } from "next/cache";
import { getFlights, getFleetHealth, getKpis, getOpenDisruptions, getRecoveryPlans } from "@/lib/data";

const KPI_LABELS: Record<string, [string, (v: number) => string]> = {
  revenue_today_gbp_m: ["Revenue today", (v) => `£${v.toFixed(2)}m`],
  load_factor_pct: ["Load factor", (v) => `${v.toFixed(1)}%`],
  active_disruptions: ["Active disruptions", (v) => v.toFixed(0)],
  fleet_avg_health: ["Fleet avg health", (v) => v.toFixed(1)],
  tails_below_50: ["Tails AOG risk (<50)", (v) => v.toFixed(0)],
};
const t = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Europe/London" });

/** Footer that makes the caching visible: when this entry was cached vs. now. */
function CacheMeta({ tag, cachedAt, ms, cold }: { tag: string; cachedAt: string; ms: number; cold: boolean }) {
  return (
    <div className="meta">
      cache tag &apos;{tag}&apos; · entry built {t(cachedAt)} UK · warehouse {ms}ms{cold ? " (cold start)" : ""}
    </div>
  );
}

export async function Kpis() {
  const { rows, meta, cachedAt } = await getKpis();
  return (
    <div>
      <div className="kpis">
        {Object.entries(KPI_LABELS).map(([id, [label, fmt]]) => {
          const k = rows.find((r) => r.kpi_id === id);
          return (
            <div className="kpi" key={id}>
              <div className={`v s-${k?.status === "error" ? "critical" : k?.status === "warning" ? "medium" : ""}`}>{k ? fmt(k.value) : "–"}</div>
              <div className="l">{label}</div>
            </div>
          );
        })}
      </div>
      <CacheMeta tag="kpis" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </div>
  );
}

export async function FlightBoard() {
  const { rows, meta, cachedAt } = await getFlights();
  return (
    <>
      <table>
        <thead><tr><th>Flight</th><th>Route</th><th>Status</th><th>Tail</th><th>Detail</th></tr></thead>
        <tbody>
          {rows.map((f) => (
            <tr key={f.flight_no} className={f.tail_status === "aog" && f.status !== "cancelled" ? "risk" : ""}>
              <td className="mono">{f.flight_no}</td>
              <td>{f.route}</td>
              <td className={`s-${f.status}`}>{f.status.replace("_", " ")}</td>
              <td className="mono">{f.tail_no} <span className={`s-${f.tail_status}`}>{f.tail_status === "healthy" ? "" : f.tail_status}</span></td>
              <td className="muted">{f.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <CacheMeta tag="flights" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </>
  );
}

export async function Disruptions() {
  const { rows, meta, cachedAt } = await getOpenDisruptions();
  return (
    <>
      <table>
        <thead><tr><th>Flight</th><th>Reason</th><th>Priority</th><th>Pax</th><th></th></tr></thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.id}>
              <td className="mono">{d.flight_no}<div className="muted">{d.route}</div></td>
              <td>{d.reason}<div className={`s-${d.status}`}>{d.status.replace("_", " ")}</div></td>
              <td className={`s-${d.priority}`}>{d.priority}</td>
              <td>{d.pax_count}</td>
              <td><a href={`/recovery?d=${d.id}`}>Recover →</a></td>
            </tr>
          ))}
        </tbody>
      </table>
      <CacheMeta tag="disruptions" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </>
  );
}

export async function Fleet() {
  const { rows, meta, cachedAt } = await getFleetHealth();
  return (
    <>
      <table>
        <thead><tr><th>Tail</th><th>Type</th><th>Health</th><th>Status</th></tr></thead>
        <tbody>
          {rows.slice(0, 6).map((r) => (
            <tr key={r.tail_no}>
              <td className="mono">{r.tail_no}</td><td>{r.fleet_type}</td><td>{r.health_score.toFixed(1)}</td>
              <td className={`s-${r.status}`}>{r.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <CacheMeta tag="fleet" cachedAt={cachedAt} ms={meta.ms} cold={meta.warehouseColdStart} />
    </>
  );
}

export async function ApprovedPlans() {
  const rows = await getRecoveryPlans();
  if (!rows.length) return <p className="muted">No plans approved yet. Start one from a disruption.</p>;
  return (
    <table>
      <thead><tr><th>Flight</th><th>Plan</th><th>Est. cost</th><th>Approved</th></tr></thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.plan_id}>
            <td className="mono">{p.flight_no}</td><td>{p.summary}</td><td>£{Math.round(p.est_cost_gbp).toLocaleString()}</td>
            <td>{p.approved_by}<div className="muted">{t(p.approved_at)}</div></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * The one deliberately dynamic piece of the cockpit: per-request info. `await io()`
 * keeps it out of the static shell; it streams in after the shell.
 */
export async function RequestInfo() {
  await io();
  return (
    <span className="badge b-dyn">
      request rendered {new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/London" })} UK · region {process.env.VERCEL_REGION ?? "local"}
    </span>
  );
}
