import { PGlite } from "@electric-sql/pglite";
import { SEED_SQL, EXTENSIONS_SQL } from "@/db/sql";

/**
 * The mock "lakehouse". Embedded Postgres (PGlite, WASM) seeded with the exact
 * Unity Catalog seed data from the original Databricks Apps.
 *
 * Deliberate choice: in-memory per function instance. Fluid Compute reuses warm
 * instances, so writes (approved recovery plans) are visible for the length of a
 * demo, but a cold start resets the data. That is acceptable for a mock of a system
 * the customer owns; the real thing is a Databricks SQL warehouse.
 */
let dbPromise: Promise<PGlite> | null = null;

export function getDb(): Promise<PGlite> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = new PGlite();
      await db.exec(SEED_SQL);
      await db.exec(EXTENSIONS_SQL);
      return db;
    })();
    // Don't cache a failed seed: the next request retries instead of failing forever.
    dbPromise.catch(() => { dbPromise = null; });
  }
  return dbPromise;
}

export async function resetDb() {
  const db = await getDb();
  await db.exec("DROP SCHEMA airline_hub CASCADE;");
  await db.exec(SEED_SQL);
  await db.exec(EXTENSIONS_SQL);
}
