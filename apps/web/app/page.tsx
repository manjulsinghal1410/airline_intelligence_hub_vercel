import { Suspense } from "react";
import { ApprovedPlans, Disruptions, Fleet, FlightBoard, Kpis, RequestInfo } from "@/components/panels";
import { SimulateDisruption } from "@/components/SimulateDisruption";

const Sk = ({ h = 120 }: { h?: number }) => <div className="skeleton" style={{ height: h }} />;

/**
 * Cockpit. Rendering model (Cache Components):
 *  - Everything outside <Suspense> is the static shell, prerendered at build time
 *    and served instantly from the CDN.
 *  - Each panel is a cached function ("use cache" + cacheTag). On a cache hit the
 *    panel is in the shell-adjacent payload with no warehouse round trip; on a miss
 *    it streams in when Databricks answers.
 *  - RequestInfo is truly per-request and always streams.
 */
export default function Cockpit() {
  return (
    <>
      <div className="panel-head">
        <div>
          <h1>Integrated Operations Control</h1>
          <p className="sub">Live ops picture for ZZ Airways. Data stays in the airline&apos;s Databricks lakehouse; this page is served by Vercel with a static shell, tag-cached panels and targeted invalidation.</p>
        </div>
        <div className="row">
          <span className="badge b-static">static shell</span>
          <span className="badge b-cache">cached · tag-invalidated</span>
          <Suspense fallback={<span className="badge b-dyn">streaming…</span>}><RequestInfo /></Suspense>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head"><h2>Network KPIs</h2><span className="badge b-cache">cacheLife minutes</span></div>
        <Suspense fallback={<Sk h={90} />}><Kpis /></Suspense>
      </section>

      <div className="grid g2">
        <section className="panel">
          <div className="panel-head"><h2>Flight board</h2><span className="badge b-cache">30s + webhook</span></div>
          <Suspense fallback={<Sk h={360} />}><FlightBoard /></Suspense>
        </section>
        <div className="grid">
          <section className="panel">
            <div className="panel-head"><h2>Open disruptions</h2><span className="badge b-cache">30s + webhook</span></div>
            <Suspense fallback={<Sk />}><Disruptions /></Suspense>
            <div style={{ marginTop: 12 }}><SimulateDisruption /></div>
          </section>
          <section className="panel">
            <div className="panel-head"><h2>Fleet health (lowest first)</h2><span className="badge b-cache">cacheLife hours</span></div>
            <Suspense fallback={<Sk />}><Fleet /></Suspense>
          </section>
        </div>
      </div>

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head"><h2>Approved recovery plans (written back to Databricks)</h2><span className="badge b-cache">tag recovery-plans</span></div>
        <Suspense fallback={<Sk h={60} />}><ApprovedPlans /></Suspense>
      </section>
    </>
  );
}
