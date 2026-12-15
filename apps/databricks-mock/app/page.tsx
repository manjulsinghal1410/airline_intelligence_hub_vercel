export default function Home() {
  return (
    <main>
      <h1>Mock Databricks workspace</h1>
      <p>
        Stands in for the airline&apos;s existing Databricks lakehouse in the Vercel take-home demo. It is a separate
        deployment with its own credentials, so the Vercel app crosses a real network and auth boundary.
      </p>
      <ul>
        <li><code>POST /oidc/v1/token</code>: OAuth M2M client-credentials for the Vercel service principal</li>
        <li><code>POST /api/2.0/sql/statements</code>: SQL Statement Execution API (JSON_ARRAY, INLINE)</li>
        <li><code>POST /api/mock/declare-disruption</code>: admin, simulates a new disruption and fires the revalidation webhook</li>
        <li><code>POST /api/mock/reset</code>: admin, reseeds the data</li>
      </ul>
      <p>Data: the Unity Catalog seed scripts from the original Databricks Apps, loaded into embedded Postgres.</p>
    </main>
  );
}
