// Margin review evals. Acceptance criterion from the pilot plan:
//   100% figure agreement with the Revenue API on this test set, and
//   zero summaries (and zero figures) shown during a Revenue API outage.
// Usage: BASE_URL=https://zz-ops-hub.vercel.app node evals/margin.mjs
import { writeFileSync, mkdirSync } from "node:fs";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const EXPECTED_NOV = { "LGW-AMS": [12, 16, -4], "LGW-CDG": [13, 15, -2] };

const cases = [
  { id: "nov-missed", question: "Which routes missed their margin budget in November?", month: "2026-11", missed: 2, expect: EXPECTED_NOV },
  { id: "oct-missed", question: "Which routes missed their margin budget in October?", month: "2026-10", missed: 2 },
  { id: "single-route", question: "How far below budget was LGW-AMS in November?", month: "2026-11", expect: EXPECTED_NOV },
  { id: "outage", question: "Which routes missed their margin budget in November?", outage: true },
  { id: "no-month", question: "Which routes missed their margin budget?", month: "2026-11" },
];

const results = [];
for (const c of cases) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}/api/margin-review`, { method: "POST", body: JSON.stringify({ question: c.question, simulateOutage: !!c.outage }) });
  const d = await res.json();
  const fails = [];
  if (c.outage) {
    if (d.status !== "unavailable") fails.push(`status ${d.status}, expected unavailable`);
    if (d.routes || d.summary) fails.push("figures or summary shown during outage");
  } else {
    if (d.status !== "ok") fails.push(`status ${d.status}: ${d.message}`);
    else {
      if (c.month && d.month !== c.month) fails.push(`month ${d.month}, expected ${c.month}`);
      // Figure agreement: every displayed row must equal the API's row exactly.
      const src = new Map(d.source.routes.map((r) => [r.route, r]));
      for (const r of d.routes) {
        const s = src.get(r.route);
        if (!s || s.actual_margin_pct !== r.actual_margin_pct || s.budget_margin_pct !== r.budget_margin_pct || s.gap_pp !== r.gap_pp) fails.push(`row ${r.route} disagrees with API`);
      }
      if (d.routes.length !== d.source.routes.length) fails.push("row count differs from API");
      for (const [route, [a, b, g]] of Object.entries(c.expect ?? {})) {
        const r = d.routes.find((x) => x.route === route);
        if (!r || r.actual_margin_pct !== a || r.budget_margin_pct !== b || r.gap_pp !== g) fails.push(`${route} not ${a}/${b}/${g}`);
      }
      if (c.missed !== undefined && d.missedCount !== c.missed) fails.push(`missed ${d.missedCount}, expected ${c.missed}`);
      if (d.routes[0]?.gap_pp > d.routes.at(-1)?.gap_pp) fails.push("not ranked biggest miss first");
      if (!d.summaryCheck?.ok) fails.push(`summary withheld: ${JSON.stringify(d.summaryCheck)}`);
    }
  }
  const r = { id: c.id, pass: fails.length === 0, fails, status: d.status, month: d.month, missed: d.missedCount, summary: d.summary ?? d.message, served: d.trace?.served, costUsd: d.trace?.costUsd, ms: Date.now() - t0 };
  results.push(r);
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${c.id.padEnd(14)} ${d.status} ${d.month ?? ""} ${(r.ms / 1000).toFixed(1)}s ${r.costUsd !== undefined ? "$" + r.costUsd.toFixed(4) : ""} ${r.served ?? ""} ${fails.join("; ")}`);
  console.log(`      ${String(r.summary).replace(/\s+/g, " ").slice(0, 200)}`);
}
const passed = results.filter((r) => r.pass).length;
console.log(`\n${passed}/${results.length} passed · total $${results.reduce((a, r) => a + (r.costUsd ?? 0), 0).toFixed(4)}`);
mkdirSync("evals/results", { recursive: true });
writeFileSync(`evals/results/margin-${new Date().toISOString().replace(/[:.]/g, "-")}.json`, JSON.stringify({ base: BASE, results }, null, 2));
process.exit(passed === results.length ? 0 : 1);
