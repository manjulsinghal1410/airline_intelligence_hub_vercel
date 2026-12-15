import { Suspense } from "react";
import { APPS } from "@/lib/apps";
import { AppCard, DisruptionKanban, openDisruptions } from "@/components/panels";
import { StartRecovery } from "@/components/StartRecovery";
import { SimulateDisruption } from "@/components/SimulateDisruption";

async function Starter() {
  return <StartRecovery disruptions={await openDisruptions()} />;
}

/**
 * Disruption Engine: the original Hub's live task board, now built from
 * airline_hub.disruption_events, plus the recovery run. In the Databricks build
 * the recovery steps (identify, score, voucher, allocate, notify) were a chain of
 * API calls that could not survive a crash or wait for a person. Here they are a
 * durable Vercel Workflow with a human approval step.
 */
export default function DisruptionPage() {
  return (
    <div>
      <h1 className="page-title">Disruption Engine</h1>
      <p className="page-sub">Databricks App · live task cards · durable recovery runs on Vercel Workflows</p>
      <AppCard app={APPS.disruption} large />

      <div className="section-heading">Live Task Board</div>
      <Suspense fallback={<div className="skel" style={{ height: 200 }} />}><DisruptionKanban /></Suspense>
      <div style={{ marginTop: 10 }}><SimulateDisruption /></div>

      <div className="section-heading" id="recover">Recovery Run</div>
      <div className="grid g2">
        <div className="card-dark">
          <div className="section-title">Start a recovery run</div>
          <p style={{ marginTop: 0, color: "#9CA3AF", fontSize: 13 }}>
            Assess impact → find spare aircraft and standby crew → AI drafts options → <b>an ops controller approves</b> → the plan is
            written back to Databricks. Every step is persisted, so the run survives crashes, timeouts and redeploys, and waiting for
            approval costs nothing.
          </p>
          <Suspense fallback={<div className="skel" style={{ height: 100 }} />}><Starter /></Suspense>
        </div>
        <div className="card-dark">
          <div className="section-title">Try the durability</div>
          <div className="flow-list">
            {[
              ["Fault", "Leave the fault box ticked. Step 1 fails with a warehouse 503 and retries by itself."],
              ["Pause", "When it waits for approval, close the tab or push a new deploy. Open the run URL later: it is still waiting."],
              ["Approve", "Approve with the approver PIN. The plan is written to airline_hub.recovery_plans and shows on Home."],
            ].map(([who, what], i) => (
              <div className="flow-row" key={who}>
                <div className="flow-step">{i + 1}</div>
                <div className="flow-content"><div className="flow-who"><strong>{who}</strong></div><div className="flow-via">{what}</div></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
