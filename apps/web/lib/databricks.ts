// No "server-only" import here: this module is also bundled into durable workflow
// steps (workflows/recovery.ts), which compile outside the React Server graph.

/**
 * Client for the customer's Databricks SQL warehouse, via the SQL Statement
 * Execution API. This is THE boundary in the architecture: everything above this
 * file runs on Vercel, everything it talks to stays in the customer's cloud.
 *
 * Auth: OAuth M2M with a dedicated service principal (client id/secret stored as
 * encrypted Vercel env vars). The short-lived token is cached per function
 * instance; Fluid Compute reuses instances across requests, so we pay for the
 * token exchange roughly once an hour, not per request.
 *
 * Network path in production: Vercel Secure Compute gives these functions static
 * egress IPs (added to the workspace IP access list) or VPC peering into the
 * customer's AWS VPC with PrivateLink to the workspace. The demo uses the public
 * internet to a mock, but the code does not change, only DATABRICKS_HOST.
 */

export const HOST = (process.env.DATABRICKS_HOST ?? "http://localhost:3001").replace(/\/$/, "");
const WAREHOUSE_ID = process.env.DATABRICKS_WAREHOUSE_ID ?? "demo-warehouse";

let cachedToken: { value: string; expiresAt: number } | null = null;

export async function getToken(): Promise<string> {
  // Refresh 60s before expiry so an in-flight query never carries an expired token.
  if (cachedToken && cachedToken.expiresAt - 60_000 > Date.now()) return cachedToken.value;
  const basic = Buffer.from(`${process.env.DATABRICKS_CLIENT_ID ?? "vercel-hub-sp"}:${process.env.DATABRICKS_CLIENT_SECRET ?? "dev-sp-secret"}`).toString("base64");
  const res = await fetch(`${HOST}/oidc/v1/token`, {
    method: "POST",
    headers: { authorization: `Basic ${basic}`, "content-type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials&scope=all-apis",
    cache: "no-store",
  });
  if (!res.ok) throw new DatabricksError("UNAUTHENTICATED", `Token exchange failed (${res.status})`, res.status);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return cachedToken.value;
}

export class DatabricksError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(`${code}: ${message}`);
  }
  /** 429/5xx are worth retrying (warehouse resuming, throttling); 4xx are not. */
  get retryable() {
    return this.status === 429 || this.status >= 500;
  }
}

type Param = { name: string; value: string | number | boolean | null };
type Column = { name: string; type_name: string };

function coerce(v: string | null, type: string): unknown {
  if (v === null) return null;
  switch (type) {
    case "INT": case "LONG": case "SHORT": case "DOUBLE": case "FLOAT": case "DECIMAL":
      return Number(v);
    case "BOOLEAN":
      return v === "true";
    default:
      return v;
  }
}

export type QueryResult<T> = { rows: T[]; meta: { ms: number; warehouseColdStart: boolean; statementId: string } };

/**
 * Run one parameterised statement. Parameters are always bound (:name), never
 * string-interpolated: the agent's tools pass model-generated values through here.
 */
export async function sql<T = Record<string, unknown>>(
  statement: string,
  params: Param[] = [],
  opts: { failOnceKey?: string } = {}
): Promise<QueryResult<T>> {
  const started = Date.now();
  const headers: Record<string, string> = { authorization: `Bearer ${await getToken()}`, "content-type": "application/json" };
  if (opts.failOnceKey) headers["x-mock-fail-once"] = opts.failOnceKey; // demo-only fault injection
  const res = await fetch(`${HOST}/api/2.0/sql/statements`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      warehouse_id: WAREHOUSE_ID,
      statement,
      // Typed parameters, as the Statement Execution API expects (value is always a string).
      parameters: params.map((p) => ({
        name: p.name,
        value: p.value === null ? null : String(p.value),
        type: typeof p.value === "number" ? "DOUBLE" : typeof p.value === "boolean" ? "BOOLEAN" : "STRING",
      })),
      wait_timeout: "30s",
      format: "JSON_ARRAY",
      disposition: "INLINE",
    }),
    cache: "no-store",
  });
  if (res.status === 401) cachedToken = null;
  const body = await res.json();
  if (body?.status?.state !== "SUCCEEDED") {
    const err = body?.status?.error ?? { error_code: "UNKNOWN", message: JSON.stringify(body).slice(0, 200) };
    throw new DatabricksError(err.error_code, err.message, res.status);
  }
  const cols: Column[] = body.manifest.schema.columns;
  const rows = (body.result?.data_array ?? []).map((r: (string | null)[]) =>
    Object.fromEntries(cols.map((c, i) => [c.name, coerce(r[i], c.type_name)]))
  ) as T[];
  return { rows, meta: { ms: Date.now() - started, warehouseColdStart: !!body.x_mock?.warehouse_cold_start, statementId: body.statement_id } };
}
