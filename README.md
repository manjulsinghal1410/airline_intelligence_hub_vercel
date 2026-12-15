# ZZ Airways Ops Hub on Vercel

Vercel Solutions Architect take-home. An airline's **Airline Intelligence Hub** runs on Databricks (Unity Catalog, SQL warehouse, Databricks Apps). This repo adds a Vercel experience and agent layer next to it, and keeps the data where it is.

| Path | What it is | Vercel project |
|---|---|---|
| `apps/web` | Next.js 16 ops cockpit, AI copilot, durable recovery workflow | `zz-ops-hub` (Root Directory `apps/web`) |
| `apps/databricks-mock` | Stand-in for the customer's Databricks workspace (SQL Statement Execution API + OAuth M2M) | `zz-databricks-mock` (Root Directory `apps/databricks-mock`) |

Full write-up, architecture and run instructions are being added as the build progresses.
