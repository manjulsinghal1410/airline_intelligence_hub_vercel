import { Suspense } from "react";
import { Chat } from "@/components/Chat";

export default function AgentPage() {
  return (
    <div>
      <h1 className="page-title">Supervisor Agent</h1>
      <p className="page-sub">
        The Hub&apos;s Supervisor Agent, rebuilt on the AI SDK. Instead of a keyword router that picked one app, one agent has a tool per
        app and chains them for cross-domain questions. Every model call goes through AI Gateway with cross-vendor failover, and each
        answer shows what it cost.
      </p>
      <Suspense fallback={<div className="skel" style={{ height: 300 }} />}><Chat /></Suspense>
    </div>
  );
}
