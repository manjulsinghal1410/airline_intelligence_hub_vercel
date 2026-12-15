# ZZ Airways Ops Hub on Vercel

**Vercel Solutions Architect take-home.** An airline runs its **Airline Intelligence Hub** on Databricks: Unity Catalog tables, a SQL warehouse, and five Databricks Apps (Hub, Revenue, Disruption, Reliability, Crew). This repo puts a Vercel **experience and agent layer** next to it. The data stays where it is.

| | URL |
|---|---|
| **Demo app** (cockpit, copilot, recovery workflow) | https://zz-ops-hub.vercel.app |
| **Customer's "Databricks"** (mock, separate deployment and credentials) | https://airline-intelligence-hub-vercel.vercel.app |
| **Repo** | https://github.com/manjulsinghal1410/airline_intelligence_hub_vercel |

**Try it in 3 minutes (no login needed):**
1. **Cockpit** `/`: the static shell loads instantly and the panels show their cache tag and when each entry was built. Click **Simulate: Databricks declares a tech cancellation**. The mock updates its tables and calls our webhook, and only the affected panels refresh.
2. **Copilot** `/copilot`: click a canned prompt, for example *"Which flights are at risk because of AOG aircraft…?"*. Watch the tool calls, then read the trace under the answer: model served, tokens, $ cost, and time per step. Switch the model in the sidebar and ask again.
3. **Recovery** `/recovery`: start a run with *Inject a warehouse fault* ticked. Step 1 fails with a 503 and retries by itself. The run drafts options with an LLM, then **pauses for approval**. Close the tab and come back later, or redeploy, and it is still waiting. Approve with **approver PIN `2468`**. The plan is written back to Databricks and shows up on the cockpit.

---

## 1. Problem statement

**Customer:** ZZ Airways (fictional, white-label), a UK short-haul carrier. The Integrated Operations Control Centre (IOCC), revenue, crew and maintenance teams use the Airline Intelligence Hub built on Databricks.

**Current stack** (the original repo is [`airline-intelligence-hub`](https://github.com/manjulsinghal1410/airline-intelligence-hub), private):
- Five Databricks Apps (FastAPI + no-build React), each deployed by hand (`databricks sync` + `databricks apps deploy`).
- Every page view queries the SQL warehouse directly. There is no caching and no static shell.
- The Hub's "Supervisor Agent" is a **keyword router**: it picks one sibling app, pastes its JSON into a prompt, and calls a single model endpoint. If that call fails, it returns a stub string.

**Pain, and why it matters:**

| Technical friction | Business consequence |
|---|---|
| A warehouse round trip on every view. A cold serverless warehouse takes seconds to resume. | Controllers wait during irregular operations (IRROPS), exactly when minutes cost money: delays cascade and UK261 exposure grows. Warehouse compute is spent re-reading identical data. |
| Manual deploys, no previews, no rollback | Fixes to the ops cockpit wait for a release window. A bad deploy during a disruption has no fast undo. |
| One model endpoint, no failover | The copilot goes dark when it is needed most. |
| No per-conversation cost | Finance can't attribute AI spend by team or feature. |
| Keyword router, one tool, synchronous | Can't answer cross-domain questions ("which cancellations are caused by AOG tails, and do we have standby crew there?"). Can't run a multi-step recovery that survives a timeout or a deploy. |

## 2. Architecture

**Vercel's role: Augment + Connect.** Vercel replaces nothing on Databricks. It takes over the Hub's experience and agent layer and connects back across one explicit boundary.

```
                 ┌──────────────────── Vercel ────────────────────┐       ┌──────── Customer AWS (stays) ───────────┐
 Controllers ──▶ │ CDN: static shell (Next.js 16 Cache Components) │       │ Databricks workspace                    │
                 │   "use cache" panels ── cacheTag ◀── webhook ───┼───────┤   Unity Catalog airline_hub.*           │
                 │ Copilot: AI SDK ToolLoopAgent, 5 read-only tools│       │   SQL warehouse (Statement Exec API)    │
                 │        └─▶ AI Gateway ─▶ Anthropic│OpenAI│Google │       │   Jobs/pipelines (declare disruptions)  │
                 │ Recovery: Vercel Workflow (durable, approval)   │       │ Domain apps: RMS, Disruption, Reliab.,  │
                 │ Fluid Compute functions ── lib/databricks.ts ───┼──────▶│   Crew (unchanged)                      │
                 └─────────────────────────────────────────────────┘ OAuth │ IdP / IP access lists                   │
                                                                     M2M  └─────────────────────────────────────────┘
                                                        prod path: Secure Compute (static IPs / VPC peering + PrivateLink)
```

**Current state:** browser → Databricks App (FastAPI) → SQL warehouse, on every request. LLM calls go to one Databricks serving endpoint.
**Target state:** browser → Vercel CDN (static shell + cached panels) → Vercel Functions → Databricks Statement API, called only on cache misses and tag invalidations. LLM calls go through AI Gateway.

**What stays outside Vercel, and why** (the most important decision):

| Stays | Why |
|---|---|
| Unity Catalog tables + SQL warehouse | System of record. Governance, lineage and the data team's pipelines live there, as does committed Databricks spend. Moving data would create a second source of truth. |
| RMS, Disruption, Reliability, Crew apps | They own domain logic. The copilot reads the same tables they own; nothing is reimplemented. |
| Identity + network controls | The customer's IdP and workspace IP access lists stay authoritative. Vercel gets a **service principal** with `SELECT airline_hub.*` and `INSERT` on **one** table (`recovery_plans`). |

**The boundary rule:** Vercel never becomes a store of operational data. It caches query results with short, explicit lifetimes and tags. Its only write is an approved recovery plan, which goes through a durable, audited workflow.

## 3. Vercel choices (primitives, rationale, trade-offs)

| Primitive | Where | Why | Trade-off accepted |
|---|---|---|---|
| **Next.js 16 + Cache Components** | `app/page.tsx`, `lib/data.ts` | Static shell from the CDN, plus `"use cache"` per data domain, with `cacheLife` set to match how often the data changes: KPIs `minutes`, flights and disruptions 30s, fleet `hours`. A Databricks-side webhook calls `revalidateTag(tag, { expire: 0 })`. | `expire: 0` rather than stale-while-revalidate for ops data: we pay one blocking miss so a controller never sees a stale cancellation. The build pre-warms caches from the warehouse, so if the warehouse is down the build fails and the previous immutable deployment keeps serving. |
| **AI SDK `ToolLoopAgent`** | `app/api/chat/route.ts`, `lib/tools.ts` | One agent with a typed tool per domain replaces the keyword router and can chain tools across domains. Tools are read-only, parameter-bound, result-capped, and return errors as data. | `isStepCount(8)` and 1,500 max output tokens put a hard ceiling on cost per turn, at the price of occasionally truncating very broad questions. |
| **AI Gateway** | `lib/models.ts` | The model is a config string. Cross-vendor fallbacks (`providerOptions.gateway.models`) run inside the gateway in the same request. Tags split spend by feature. Per-step cost and failover attempts are surfaced in the UI. | Adds a hop and a vendor in the request path. Mitigated by fallbacks and the gateway's own provider routing. |
| **Vercel Workflows** | `workflows/recovery.ts` | Recovery is long-running and human-gated. Steps persist, so a crash or deploy resumes from the last completed step and the LLM is never paid twice. The approval wait uses no compute. Write-back is idempotent (`plan_id` = run id). | Code must follow workflow rules: deterministic orchestration, side effects only in steps, serializable inputs. |
| **Fluid Compute** | all functions | Copilot and workflow functions spend most of their time waiting on the model or the warehouse. Active-CPU pricing and in-instance concurrency suit that I/O-bound load. The OAuth token is cached per instance. | Module-level state (token cache) is per instance, which is fine because it is only a cache. |
| **Preview Deployments + Instant Rollback** | Git integration | Every PR gets a preview wired to the same "Databricks". Promote to production; roll back instantly to the previous immutable deployment. | Hobby plan: no Rolling Releases. Canary is described in the rollout plan below. |

## 4. Working demo

- Public app: https://zz-ops-hub.vercel.app. Approver PIN for recovery plans: **`2468`**. Canned prompts are on `/copilot`.
- The **mock Databricks** is its own Vercel project (`apps/databricks-mock`). It implements the real **SQL Statement Execution API** response shape and **OAuth M2M** token endpoint, enforces the service principal's grants, simulates warehouse cold starts, and supports fault injection. Its data is the original Unity Catalog seed scripts converted to Postgres, stored in **Neon Postgres** (Vercel Marketplace) so every instance shares one store. Pointing the app at a real workspace means changing `DATABRICKS_HOST` and the credentials; the code stays the same.
- Commit history shows the order of the build: mock and boundary first, then cockpit, copilot, workflow, and the shared-store fix found during the first deploy.

## 5. Rollout plan

1. **Preview:** every PR builds a preview deployment against a non-prod Databricks workspace (preview env vars point at a dev service principal). Controllers review the real URL.
2. **Validation:** the eval set (`apps/web/evals`) runs against the preview. Gates: 100% on tool-grounding and no-write cases; no regression in cost per turn. Lighthouse check on the cockpit.
3. **Canary:** with Rolling Releases (Pro/Enterprise), send 10% of controllers to the new deployment for one shift. Watch error rate, p95 cockpit TTFB, gateway failover rate and $ per turn, then go to 50% and 100%. In front of the existing app, use **incremental migration**: the existing proxy routes `/ops/*` to Vercel first and everything else stays on Databricks Apps.
4. **Cutover:** move the cockpit route, then the copilot. The Databricks Apps stay up as fallback for two weeks.
5. **Rollback:** Instant Rollback points production back at the previous deployment in seconds. If an incident starts mid-canary, abort the rolling release; any recovery runs already waiting for approval keep waiting and resume on whichever deployment is live.

## 6. Success measures

| Measure | Baseline (today) | Target |
|---|---|---|
| Cockpit first paint | warehouse round trip per load (seconds when cold) | < 1s from the static shell |
| Warehouse queries per cockpit view | 5+ per view | ~0 on cache hit; about 1 per tag change |
| Copilot cross-domain questions answered in one turn | 0 (keyword router) | ≥ 90% on the eval set |
| Copilot availability during a single-provider outage | down | unaffected (gateway failover) |
| AI cost visibility | none | per turn, per feature (gateway tags), per model |
| Release lead time / rollback | manual deploy per app / none | merge-to-prod in minutes / instant rollback |
| Business | | Faster recovery decisions in IRROPS, which means lower UK261 and care cost per disruption, plus fewer cascading delays |

## 7. Known limitations and risks (what I'd tell the customer before kickoff)

- **The demo mocks Databricks.** The response shape and auth flow match the real APIs, but a real workspace adds statement polling for long queries (`wait_timeout`), result chunking, and warehouse auto-stop behaviour.
- **Network path:** the demo uses the public internet. Production needs **Secure Compute** (static egress IPs on the workspace IP access list, or VPC peering with PrivateLink). Secure Compute is an Enterprise feature and adds cost.
- **Cache coherence:** correctness depends on the Databricks-side webhook. If a webhook is lost, data is at most 30 seconds stale (ops tags). An outbox job on the Databricks side would make delivery reliable.
- **Data residency:** cached query results and LLM prompts leave the workspace. Options: function region pinning, gateway providers restricted by region (`only`), and keeping PII out of tool outputs (they hold crew ids, not names, in production).
- **AuthN/Z is demo-grade:** a PIN stands in for SSO with an ops-controller role claim. In production: SSO via the customer's IdP, and per-user approver identity on the hook resume.
- **LLM output** is advisory. Plans are never executed without a named human approver, and the costs in a plan are estimates from stated rules.
- **Hobby plan:** no Rolling Releases on this account. Canary is described, not demoed.

## 8. Development tooling and AI validation

- **Built with** Claude Code (Claude Opus 5.5) in a cloud workspace, working from my original Databricks repo, with the Vercel CLI for project setup, env vars and deploys. Every decision comment in the code is one I can defend.
- **How AI behaviour is validated:**
  - `apps/web/evals/cases.json` holds six cases with a rubric: expected tool calls (grounding), facts the answer must mention, and content it must not contain (hallucinated flights, claiming to have performed a write). Run with `BASE_URL=https://zz-ops-hub.vercel.app MODEL=<id> npm run eval` once per model to compare pass rate, $ and latency.
  - Manual review of recovery plans against the cost rules in the prompt.
  - Structured output (`Output.object` with a zod schema) for plans, so malformed LLM output fails the step and is retried instead of reaching the approver.

## Run locally

```bash
cd apps/databricks-mock && npm i && npm run dev        # :3001, in-memory Postgres
cd apps/web && npm i && cp .env.example .env.local     # set AI_GATEWAY_API_KEY
DATABRICKS_HOST=http://localhost:3001 npm run dev      # :3000
```
