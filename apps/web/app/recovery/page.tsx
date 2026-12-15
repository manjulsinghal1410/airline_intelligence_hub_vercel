import { Suspense } from "react";
import { getOpenDisruptions } from "@/lib/data";
import { StartRecovery } from "@/components/StartRecovery";

async function Starter() {
  const { rows } = await getOpenDisruptions();
  return <StartRecovery disruptions={rows} />;
}

export default function RecoveryPage() {
  return (
    <>
      <h1>Disruption recovery</h1>
      <p className="sub">
        A durable workflow: assess impact → find spare aircraft and standby crew → draft options with an LLM → <b>wait for an ops
        controller to approve</b> → write the plan back to Databricks. Each step is persisted, so the run survives crashes,
        timeouts and redeploys, and the wait for approval costs nothing.
      </p>
      <div className="grid g2">
        <section className="panel">
          <div className="panel-head"><h2>Start a run</h2></div>
          <Suspense fallback={<div className="skeleton" style={{ height: 100 }} />}><Starter /></Suspense>
        </section>
        <section className="panel">
          <h2>Try the durability</h2>
          <ol className="muted">
            <li>Start a run with the fault injected. Watch step 1 fail with a 503 and retry by itself.</li>
            <li>When it pauses for approval, close the tab, or push a new deployment. Come back to the run URL later: it is still waiting.</li>
            <li>Approve with the approver PIN (see README). The plan is written to <span className="mono">airline_hub.recovery_plans</span> and appears on the cockpit.</li>
          </ol>
        </section>
      </div>
    </>
  );
}
