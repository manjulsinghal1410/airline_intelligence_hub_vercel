import { Suspense } from "react";
import { RunView } from "@/components/RunView";

async function Run({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  return <RunView runId={runId} />;
}

export default function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  return (
    <div>
      <h1 className="page-title">Recovery Run</h1>
      <p className="page-sub">Live event stream from the durable run. Refresh, or open this URL on another device: the history replays from the run log.</p>
      <Suspense fallback={<div className="skel" style={{ height: 200 }} />}><Run params={params} /></Suspense>
    </div>
  );
}
