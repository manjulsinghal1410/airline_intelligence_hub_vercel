import { Suspense } from "react";
import { APPS } from "@/lib/apps";
import { AppCard, RmsRecommendations } from "@/components/panels";

// App page: the original Hub AppPage (title + large AppCard), plus live rows from
// this app's own Unity Catalog tables, read through the cached Databricks client.
export default function Page() {
  const app = APPS.rms;
  return (
    <div>
      <h1 className="page-title">{app.label}</h1>
      <p className="page-sub">{app.type} · data stays in Unity Catalog · served by Vercel</p>
      <div className="card-dark" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div><div className="section-title" style={{ margin: 0 }}>Morning review (pilot)</div><div className="muted" style={{ fontSize: 13 }}>Which routes missed their margin budget? Ranked, with the figures from the Revenue API.</div></div>
        <a href="/rms/margin-review" className="btn">Open Morning review →</a>
      </div>
      <AppCard app={app} large />
      <div className="section-heading">Pending price recommendations</div>
      <div className="card-dark">
        <Suspense fallback={<div className="skel" style={{ height: 220 }} />}><RmsRecommendations /></Suspense>
      </div>
    </div>
  );
}
