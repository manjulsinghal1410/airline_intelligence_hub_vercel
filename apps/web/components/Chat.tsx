"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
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
  const q = useSearchParams().get("q");
  const sentQ = useRef<string | null>(null);
  const { messages, sendMessage, status, error, stop } = useChat<Msg>({ transport: new DefaultChatTransport({ api: "/api/chat" }) });
  const busy = status === "submitted" || status === "streaming";
  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text }, { body: { model } });
    setInput("");
  };
  // A question handed over from the bottom bar or an app card's "Try asking" pill.
  useEffect(() => {
    if (q && sentQ.current !== q) { sentQ.current = q; send(q); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <div className="grid g2" style={{ gridTemplateColumns: "1fr 320px" }}>
      <div className="card-dark chat-panel">
        <div className="chat-log">
          {messages.length === 0 && <div className="chat-msg system">Ask about revenue, reliability, crew or disruptions. The agent reads live data from Databricks through typed, read-only tools.</div>}
          {messages.map((m) => (
            <div key={m.id} className={`chat-msg ${m.role}`}>
              {m.parts.map((p, i) => {
                if (p.type === "text") return <span key={i}>{p.text}</span>;
                if (p.type.startsWith("tool-")) {
                  const tp = p as { type: string; state: string; input?: unknown; output?: unknown };
                  const err = tp.output && typeof tp.output === "object" && "error" in tp.output;
                  return (
                    <div key={i} className="tool-call">
                      ⚙ {tp.type.slice(5)}({tp.input ? JSON.stringify(tp.input) : ""}) →{" "}
                      {tp.state === "output-available" ? (err ? <span className="s-error">error</span> : "rows from Databricks") : tp.state === "output-error" ? "failed" : "running…"}
                    </div>
                  );
                }
                return null;
              })}
              {m.role === "assistant" && <Trace m={m.metadata} />}
            </div>
          ))}
          {busy && messages.at(-1)?.role === "user" && <div className="chat-msg system">Supervisor Agent is thinking…</div>}
          {error && <div className="chat-msg system s-error">Error: {error.message}</div>}
        </div>
        <form className="row" onSubmit={(e) => { e.preventDefault(); send(input); }}>
          <input style={{ flex: 1 }} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask the Supervisor Agent…" maxLength={2000} />
          {busy ? <button type="button" className="secondary" onClick={stop}>Stop</button> : <button type="submit">Send</button>}
        </form>
      </div>
      <aside className="grid" style={{ alignContent: "start" }}>
        <div className="card-dark" style={{ marginBottom: 0 }}>
          <div className="section-title">Model (via AI Gateway)</div>
          <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>Switching models is a config value, not a code change. The others are always configured as gateway fallbacks.</p>
          <select value={model} onChange={(e) => setModel(e.target.value)} style={{ width: "100%" }}>
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
        </div>
        <div className="card-dark">
          <div className="section-title">Try these</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {PROMPTS.map((p) => <button key={p} className="sample-pill" style={{ textAlign: "left" }} onClick={() => send(p)} disabled={busy}>{p}</button>)}
          </div>
        </div>
      </aside>
    </div>
  );
}
