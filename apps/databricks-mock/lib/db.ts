import { PGlite } from "@electric-sql/pglite";
import postgres from "postgres";
import { SEED_SQL, EXTENSIONS_SQL, MARGINS_SQL } from "@/db/sql";

/**
 * The mock "lakehouse" storage. Two backends behind one tiny interface:
 *
 *  - DATABASE_URL set (deployed): a real external Postgres (Neon via the Vercel
 *    Marketplace). Every function instance sees the same data, so a write on one
 *    instance (declare disruption, approved recovery plan) is visible to reads on
 *    another. This is what the deployed demo uses.
 *  - No DATABASE_URL (local dev): embedded Postgres (PGlite, WASM), in memory.
 *    Fine on one machine; on Vercel it would give each instance its own copy.
 *
 * Seeded with the exact Unity Catalog seed data of the original Databricks Apps.
 */
export type Field = { name: string; dataTypeID: number };
export type Db = { query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[]; fields: Field[] }> };

let dbPromise: Promise<Db> | null = null;

async function seedIfEmpty(exec: (sql: string) => Promise<unknown>, isSeeded: () => Promise<boolean>) {
  if (!(await isSeeded())) {
    await exec(SEED_SQL);
    await exec(EXTENSIONS_SQL);
  }
}

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const pg = postgres(url, { max: 3, idle_timeout: 20, prepare: false, onnotice: () => {} });
    // Advisory lock so two cold instances don't seed at the same time.
    await pg.begin(async (tx) => {
      await tx`SELECT pg_advisory_xact_lock(424242)`;
      await seedIfEmpty(
        (s) => tx.unsafe(s),
        async () => (await tx`SELECT to_regclass('airline_hub.recovery_plans') AS t`)[0].t !== null
      );
      await tx.unsafe(MARGINS_SQL); // idempotent, so databases seeded before it existed get it too

    });
    return {
      async query(text, values = []) {
        const res = await pg.unsafe(text, values as never[]);
        return { rows: [...res] as never[], fields: (res.columns ?? []).map((c) => ({ name: c.name, dataTypeID: c.type })) };
      },
    };
  }
  const lite = new PGlite();
  await seedIfEmpty((s) => lite.exec(s), async () => false);
  await lite.exec(MARGINS_SQL);
  return {
    async query(text, values = []) {
      const res = await lite.query(text, values as never[], { rowMode: "object" });
      return { rows: res.rows as never[], fields: res.fields.map((f) => ({ name: f.name, dataTypeID: f.dataTypeID })) };
    },
  };
}

export function getDb(): Promise<Db> {
  if (!dbPromise) {
    dbPromise = createDb();
    // Don't cache a failed init: the next request retries instead of failing forever.
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

export async function resetDb() {
  const db = await getDb();
  await db.query("DROP SCHEMA IF EXISTS airline_hub CASCADE");
  for (const block of [SEED_SQL, EXTENSIONS_SQL, MARGINS_SQL]) {
    // Split on statement boundaries so it works through the parameterised path too.
    for (const stmt of block.split(/;\s*\n/).map((s) => s.trim()).filter((s) => s && !/^(--[^\n]*\n?)+$/.test(s))) {
      await db.query(stmt);
    }
  }
}
