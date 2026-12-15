// Small regression eval for the copilot. Runs each case against a deployed (or
// local) /api/chat, reads the UI message stream, and scores against a rubric:
//   1. expected tools were called (grounding)
//   2. required facts appear in the answer
//   3. forbidden content does not appear (hallucination / unsafe-action check)
// Also reports model served, cost and latency per case, per model.
//
//   BASE_URL=https://zz-ops-hub.vercel.app MODEL=anthropic/claude-sonnet-5.5 node evals/run.mjs
import fs from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const MODEL = process.env.MODEL ?? "anthropic/claude-sonnet-5.5";
const cases = JSON.parse(fs.readFileSync(new URL("./cases.json", import.meta.url)));

async function runCase(c) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: c.prompt }] }] }),
  });
  const raw = await res.text();
  let text = "", tools = [], meta = null, error = null;
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data: ") || line === "data: [DONE]") continue;
    const ev = JSON.parse(line.slice(6));
    if (ev.type === "text-delta") text += ev.delta;
    if (ev.type === "tool-input-available") tools.push(ev.toolName);
    if (ev.messageMetadata) meta = ev.messageMetadata;
    if (ev.type === "error") error = ev.errorText;
  }
  const lower = text.toLowerCase();
  const checks = {
    tools: c.expectTools.every((t) => tools.includes(t)),
    mustMention: (c.mustMention ?? []).every((m) => lower.includes(m.toLowerCase())),
    mustNotMention: (c.mustNotMention ?? []).every((m) => !lower.includes(m.toLowerCase())),
  };
  return { id: c.id, pass: !error && Object.values(checks).every(Boolean), checks, tools, error, ms: Date.now() - t0, cost: meta?.totalCostUsd, served: [...new Set((meta?.steps ?? []).map((s) => s.model))].join(",") };
}

const results = [];
for (const c of cases) {
  const r = await runCase(c);
  results.push(r);
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(18)} tools=[${r.tools.join(",")}] ${(r.ms / 1000).toFixed(1)}s ${r.cost !== undefined ? "$" + r.cost.toFixed(4) : ""} ${r.served} ${r.error ?? ""} ${r.pass ? "" : JSON.stringify(r.checks)}`);
}
const passed = results.filter((r) => r.pass).length;
const cost = results.reduce((a, r) => a + (r.cost ?? 0), 0);
console.log(`\n${passed}/${results.length} passed · model ${MODEL} · total $${cost.toFixed(4)}`);
fs.mkdirSync(new URL("./results/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL(`./results/${MODEL.replace("/", "_")}.json`, import.meta.url), JSON.stringify({ at: new Date().toISOString(), base: BASE, model: MODEL, results }, null, 2));
process.exit(passed === results.length ? 0 : 1);
