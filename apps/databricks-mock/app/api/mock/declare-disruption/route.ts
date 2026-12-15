import { isAdmin } from "@/lib/auth";
import { getDb } from "@/lib/db";

/**
 * Simulates the customer's side of the world changing: an ops pipeline on
 * Databricks declares a new disruption. It updates the tables, then fires a
 * webhook at the Vercel app so it can revalidate only the affected cache tags.
 * In production this would be a Databricks job / Delta change-feed trigger.
 */
export async function POST(req: Request) {
  if (!isAdmin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  const { flight_no = "ZZ108", reason = "tech" } = await req.json().catch(() => ({}));
  const db = await getDb();
  const f = await db.query<{ route: string; pax: number }>("SELECT route, pax FROM airline_hub.flights_live WHERE flight_no = $1", [flight_no]);
  if (!f.rows[0]) return Response.json({ error: `unknown flight ${flight_no}` }, { status: 404 });
  const id = `d_zz${Date.now().toString().slice(-6)}`;
  await db.query(
    `INSERT INTO airline_hub.disruption_events VALUES ($1,$2,$3,$4,'open','high',$5,0,0,now(),NULL)`,
    [id, flight_no, f.rows[0].route.replace("→", "-"), reason, f.rows[0].pax]
  );
  await db.query(`UPDATE airline_hub.flights_live SET status='cancelled', detail=$2 WHERE flight_no=$1`, [flight_no, `${reason} · ${f.rows[0].pax} PAX affected`]);
  await db.query(`UPDATE airline_hub.kpi_snapshots SET value = value + 1, updated_at = now() WHERE kpi_id='active_disruptions'`);

  let webhook: unknown = "not configured";
  if (process.env.WEB_REVALIDATE_URL) {
    const r = await fetch(process.env.WEB_REVALIDATE_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-webhook-secret": process.env.WEB_REVALIDATE_SECRET ?? "" },
      body: JSON.stringify({ tags: ["disruptions", "flights", "kpis"], source: "databricks-mock", disruption_id: id }),
    });
    webhook = { status: r.status };
  }
  return Response.json({ disruption_id: id, flight_no, webhook });
}
