import { Chat } from "@/components/Chat";

export default function CopilotPage() {
  return (
    <>
      <h1>Ops Copilot</h1>
      <p className="sub">
        One agent with a tool per domain replaces the old Hub&apos;s keyword router. It chains tools for cross-domain questions,
        routes every model call through AI Gateway with cross-vendor failover, and shows what each answer cost.
      </p>
      <Chat />
    </>
  );
}
