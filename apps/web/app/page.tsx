import Link from "next/link";
import { Suspense } from "react";
import { APPS, CROSS_DOMAIN, askHref } from "@/lib/apps";
import { AppCard, ApprovedPlans, HeroBanner, KpiSkeleton, LiveKpis, RequestInfo } from "@/components/panels";
import { SimulateDisruption } from "@/components/SimulateDisruption";

/**
 * Home: the original Hub home (hero, Live KPIs, Connected Apps, cross-domain
 * prompts), now rendered by Next.js on Vercel.
 *
 * Rendering model (Cache Components):
 *  - Everything outside <Suspense> is the static shell: prerendered at build time,
 *    served from the CDN with no function call and no warehouse query.
 *  - The hero stats and KPI tiles are "use cache" reads tagged 'kpis' / 'flights'.
 *    A Databricks-side change calls our webhook, which expires just those tags.
 *  - RequestInfo is the only per-request part and always streams.
 */
export default function Home() {
  return (
    <div>
      <div className="hero">
        <div className="hero-bg"></div>
        <div className="hero-overlay"></div>
        <div className="hero-content">
          <div>
            <div className="hero-eyebrow">ZZ AIRWAYS · INTELLIGENCE HUB</div>
            <h1 className="hero-title">Operations Intelligence Centre</h1>
            <p className="hero-sub">
              Four mission-critical apps unified into one cockpit. Real-time KPIs and the Supervisor Agent, served by Vercel,
              with every number read live from the Databricks lakehouse.
            </p>
          </div>
          <Suspense fallback={<div className="hero-chips" />}><HeroBanner /></Suspense>
        </div>
      </div>

      <div className="row" style={{ marginTop: 12 }}>
        <span className="vbadge static">static shell · CDN</span>
        <span className="vbadge cache">cached · tag-invalidated</span>
        <Suspense fallback={<span className="vbadge dyn">streaming…</span>}><RequestInfo /></Suspense>
      </div>

      <div className="section-heading">Live KPIs</div>
      <Suspense fallback={<KpiSkeleton />}><LiveKpis /></Suspense>

      <div className="section-heading">Connected Apps</div>
      <div className="app-grid">
        <AppCard app={APPS.rms} href="/rms" large />
        <AppCard app={APPS.reliability} href="/reliability" large />
        <AppCard app={APPS.crew} href="/crew" large />
        <AppCard app={APPS.disruption} href="/disruption" large />
      </div>

      <div className="section-heading">Supervisor Agent — Cross-Domain Prompts</div>
      <div className="card-dark">
        <p style={{ marginTop: 0, color: "#9CA3AF", fontSize: 13 }}>
          The Supervisor Agent picks the right app&apos;s data for your question, chaining several when the question crosses domains. Try one of these:
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {CROSS_DOMAIN.map((q) => <Link key={q} href={askHref(q)} className="btn btn-secondary">{q}</Link>)}
        </div>
      </div>

      <div className="section-heading">Live Change from Databricks</div>
      <div className="card-dark">
        <p style={{ marginTop: 0, color: "#9CA3AF", fontSize: 13 }}>
          Simulate the airline&apos;s side declaring a cancellation. Databricks writes the event and calls this app&apos;s webhook, which expires
          only the flights, disruptions and KPI caches. Refresh and the ticker, tiles and task board show it.
        </p>
        <SimulateDisruption />
      </div>

      <div className="section-heading">Approved Recovery Plans (written back to Databricks)</div>
      <div className="card-dark">
        <Suspense fallback={<div className="skel" style={{ height: 40 }} />}><ApprovedPlans /></Suspense>
      </div>
    </div>
  );
}
