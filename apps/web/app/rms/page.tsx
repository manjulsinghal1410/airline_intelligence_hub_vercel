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
      <AppCard app={app} large />
      <div className="section-heading">Pending price recommendations</div>
      <div className="card-dark">
        <Suspense fallback={<div className="skel" style={{ height: 220 }} />}><RmsRecommendations /></Suspense>
      </div>
    </div>
  );
}
