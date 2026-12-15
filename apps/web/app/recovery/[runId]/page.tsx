import { Suspense } from "react";
import { RunView } from "@/components/RunView";

async function Run({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  return <RunView runId={runId} />;
}

export default function RunPage({ params }: { params: Promise<{ runId: string }> }) {
  return (
    <>
      <h1>Recovery run</h1>
      <p className="sub">Live event stream from the durable run. Refresh, or open this URL on another device: the history replays from the run log.</p>
      <Suspense fallback={<div className="skeleton" />}><Run params={params} /></Suspense>
    </>
  );
}
