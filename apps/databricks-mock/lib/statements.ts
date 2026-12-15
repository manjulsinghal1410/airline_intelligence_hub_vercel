import { randomUUID } from "node:crypto";
import { getDb } from "./db";

/**
 * A faithful-enough mock of the Databricks SQL Statement Execution API
 * (POST /api/2.0/sql/statements, format JSON_ARRAY, disposition INLINE).
 * Response shape matches the real API so the Vercel-side client would work
 * unchanged against a real workspace: only DATABRICKS_HOST and credentials change.
 */
export type StatementParam = { name: string; value: string | null; type?: string };
export type StatementRequest = {
  warehouse_id: string;
  statement: string;
  parameters?: StatementParam[];
  wait_timeout?: string;
  format?: string;
};

const WAREHOUSE_ID = process.env.MOCK_WAREHOUSE_ID ?? "demo-warehouse";

// Simulated warehouse behaviour: a serverless SQL warehouse that has been idle
// takes a few seconds to resume. This is the latency the Vercel cache hides.
let lastQueryAt = 0;
const IDLE_MS = 5 * 60_000;
const COLD_START_MS = 2_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Per-instance fault injection for the durability demo: a request carrying
// `x-mock-fail-once: <key>` gets a 503 the first time that key is seen.
const failedOnce = new Set<string>();

/** Least-privilege grants for the Vercel service principal. */
function checkGrants(sql: string): string | null {
  const s = sql.trim().replace(/;\s*$/, "");
  if (s.includes(";")) return "Multiple statements are not allowed.";
  if (/^(select|with)\b/i.test(s)) {
    if (!/\bairline_hub\./i.test(s)) return "SELECT is granted only on schema airline_hub.";
    return null;
  }
  if (/^insert\s+into\s+airline_hub\.recovery_plans\b/i.test(s)) return null;
  return "PERMISSION_DENIED: service principal has SELECT on airline_hub.* and INSERT on airline_hub.recovery_plans only.";
}

const PG_TYPE: Record<string, string> = { STRING: "text", INT: "int", BIGINT: "bigint", LONG: "bigint", DOUBLE: "float8", FLOAT: "float8", DECIMAL: "numeric", BOOLEAN: "bool", TIMESTAMP: "timestamp", DATE: "date" };

/** Databricks uses :named parameters; Postgres uses $n. */
function bindParams(sql: string, params: StatementParam[] = []) {
  const values: (string | null)[] = [];
  const index = new Map<string, number>();
  const text = sql.replace(/(?<!:):([A-Za-z_]\w*)/g, (m, name: string) => {
    const p = params.find((x) => x.name === name);
    if (!p) throw new Error(`UNBOUND_PARAMETER: :${name}`);
    if (!index.has(name)) {
      values.push(p.value);
      index.set(name, values.length);
    }
    // Databricks params carry a type (default STRING). Cast explicitly so Postgres
    // can type "$1 IS NULL" style optional filters, like the warehouse does.
    return `$${index.get(name)}::${PG_TYPE[(p.type ?? "STRING").toUpperCase()] ?? "text"}`;
  });
  return { text, values };
}

const pgTypeToDatabricks = (oid: number) =>
  ({ 16: "BOOLEAN", 20: "LONG", 21: "SHORT", 23: "INT", 700: "FLOAT", 701: "DOUBLE", 1700: "DECIMAL", 1114: "TIMESTAMP", 1184: "TIMESTAMP", 1082: "DATE" } as Record<number, string>)[oid] ?? "STRING";

function toCell(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().replace("T", " ").replace("Z", "");
  return String(v); // the real JSON_ARRAY format returns every value as a string
}

export async function executeStatement(req: StatementRequest, failKey?: string | null) {
  const statement_id = randomUUID();
  const fail = (status: number, error_code: string, message: string) => ({
    status,
    body: { statement_id, status: { state: "FAILED", error: { error_code, message } } },
  });

  if (req.warehouse_id !== WAREHOUSE_ID) return fail(404, "RESOURCE_DOES_NOT_EXIST", `Warehouse ${req.warehouse_id} not found.`);
  if (failKey && !failedOnce.has(failKey)) {
    failedOnce.add(failKey);
    return fail(503, "TEMPORARILY_UNAVAILABLE", "Warehouse is restarting (injected fault).");
  }
  const denied = checkGrants(req.statement);
  if (denied) return fail(403, "PERMISSION_DENIED", denied);

  const now = Date.now();
  const cold = now - lastQueryAt > IDLE_MS;
  lastQueryAt = now;
  await sleep((cold ? COLD_START_MS : 0) + 150 + Math.random() * 250);

  try {
    const { text, values } = bindParams(req.statement, req.parameters);
    const db = await getDb();
    const res = await db.query<Record<string, unknown>>(text, values);
    const columns = res.fields.map((f, i) => ({ name: f.name, type_name: pgTypeToDatabricks(f.dataTypeID), position: i }));
    const data_array = res.rows.map((r) => columns.map((c) => toCell(r[c.name])));
    return {
      status: 200,
      body: {
        statement_id,
        status: { state: "SUCCEEDED" },
        manifest: { format: "JSON_ARRAY", schema: { column_count: columns.length, columns }, total_row_count: data_array.length, truncated: false },
        result: { chunk_index: 0, row_offset: 0, row_count: data_array.length, data_array },
        // Not part of the real API: lets the demo UI show when the warehouse was cold.
        x_mock: { warehouse_cold_start: cold },
      },
    };
  } catch (e) {
    return fail(400, "BAD_REQUEST", e instanceof Error ? e.message : String(e));
  }
}
