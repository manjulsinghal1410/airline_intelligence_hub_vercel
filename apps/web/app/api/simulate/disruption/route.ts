/**
 * Demo control: asks the mock Databricks workspace to declare a new disruption.
 * The mock updates its tables and calls our /api/revalidate webhook, exactly as a
 * real Databricks job would. The browser never holds the admin token.
 */
export async function POST(req: Request) {
  const { flight_no = "ZZ108", reason = "tech" } = await req.json().catch(() => ({}));
  const host = (process.env.DATABRICKS_HOST ?? "http://localhost:3001").replace(/\/$/, "");
  const res = await fetch(`${host}/api/mock/declare-disruption`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-admin-token": process.env.MOCK_ADMIN_TOKEN ?? "dev-admin-token" },
    body: JSON.stringify({ flight_no, reason }),
  });
  return Response.json(await res.json(), { status: res.status });
}
