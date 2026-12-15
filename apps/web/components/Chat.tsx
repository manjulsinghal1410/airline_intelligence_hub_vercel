"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useState } from "react";
import { MODELS, DEFAULT_MODEL } from "@/lib/models";
import type { TurnMetadata } from "@/lib/run-metrics";

type Msg = UIMessage<TurnMetadata>;

// Canned prompts for reviewers. Each one needs a different mix of tools.
const PROMPTS = [
  "Which flights today are at risk because of AOG or watch-list aircraft, and do we have standby crew at those bases?",
  "Give me the cost so far of open disruptions and which ones will likely trigger UK261 compensation.",
  "Is pairing p_004 legal? If not, who could fix it from standby?",
  "ZZ123 LGW-AMS is cancelled. What is the revenue at stake on that route and what does RMS recommend?",
];

function Trace({ m }: { m?: TurnMetadata }) {
  if (!m?.steps?.length) return null;
  const tokensIn = m.steps.reduce((a, s) => a + s.inputTokens, 0);
  const tokensOut = m.steps.reduce((a, s) => a + s.outputTokens, 0);
  const served = [...new Set(m.steps.map((s) => s.model))].join(", ");
  const failover = m.steps.some((s) => s.attempts?.some((a) => !a.success));
  return (
    <div className="trace">
      requested {m.requestedModel} · served by {served}
      {failover && <span className="s-retrying"> · GATEWAY FAILOVER</span>}
      <br />
      {m.steps.length} steps · {tokensIn.toLocaleString()} in / {tokensOut.toLocaleString()} out tokens
      {m.totalCostUsd !== undefined && ` · $${m.totalCostUsd.toFixed(4)}`}
      {m.totalMs !== undefined && ` · ${(m.totalMs / 1000).toFixed(1)}s`}
      <br />
      {m.steps.map((s, i) => (
        <span key={i}>
          step {i + 1}: {s.tools.length ? s.tools.join("+") : "answer"} {(s.ms / 1000).toFixed(1)}s{s.provider ? ` via ${s.provider}` : ""}
          {s.attempts?.filter((a) => !a.success).map((a) => ` [${a.model} failed: ${a.error ?? "error"}]`)}
          {i < m.steps.length - 1 ? " → " : ""}
        </span>
      ))}
    </div>
  );
}

export function Chat() {
  const [model, setModel] = useState<string>(DEFAULT_MODEL);
  const [input, setInput] = useState("");
  const { messages, sendMessage, status, error, stop } = useChat<Msg>({ transport: new DefaultChatTransport({ api: "/api/chat" }) });
  const busy = status === "submitted" || status === "streaming";
  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text }, { body: { model } });
    setInput("");
  };

  return (
    <div className="grid g2" style={{ gridTemplateColumns: "1fr 320px" }}>
      <div className="chat">
        {messages.length === 0 && <p className="muted">Ask about flights, fleet, crew, disruptions or revenue. The copilot reads live data from Databricks through typed, read-only tools.</p>}
        {messages.map((m) => (
          <div key={m.id} className={`msg ${m.role}`}>
            {m.parts.map((p, i) => {
              if (p.type === "text") return <span key={i}>{p.text}</span>;
              if (p.type.startsWith("tool-")) {
                const tp = p as { type: string; state: string; input?: unknown; output?: unknown };
                const err = tp.output && typeof tp.output === "object" && "error" in tp.output;
                return (
                  <div key={i} className="tool">
                    ⚙ {tp.type.slice(5)}({tp.input ? JSON.stringify(tp.input) : ""}) →{" "}
                    {tp.state === "output-available" ? (err ? <span className="s-critical">error</span> : "rows from Databricks") : tp.state === "output-error" ? "failed" : "running…"}
                  </div>
                );
              }
              return null;
            })}
            {m.role === "assistant" && <Trace m={m.metadata} />}
          </div>
        ))}
        {error && <div className="msg assistant s-critical">Error: {error.message}</div>}
        <form className="row" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input style={{ flex: 1 }} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask the ops copilot…" maxLength={2000} />
          {busy ? <button type="button" className="secondary" onClick={stop}>Stop</button> : <button type="submit">Send</button>}
        </form>
      </div>
      <aside className="grid" style={{ alignContent: "start" }}>
        <div className="panel">
          <h2>Model (via AI Gateway)</h2>
          <p className="muted" style={{ fontSize: 12 }}>Switching models is a config value, not a code change. The other two are always configured as gateway fallbacks.</p>
          <select value={model} onChange={(e) => setModel(e.target.value)} style={{ width: "100%" }}>
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
        <div className="panel prompts">
          <h2>Try these</h2>
          {PROMPTS.map((p) => <button key={p} onClick={() => send(p)} disabled={busy}>{p}</button>)}
        </div>
      </aside>
    </div>
  );
}
