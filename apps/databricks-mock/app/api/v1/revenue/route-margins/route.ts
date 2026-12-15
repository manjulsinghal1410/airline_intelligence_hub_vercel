import { verifyBearer } from "@/lib/auth";
import { getDb } from "@/lib/db";

/**
 * The airline's Revenue API (stands in for the RMS app's /api/v1/* service).
 * This, not the Vercel app, owns the margin definition, the source tables and
 * the access check. It returns route-level aggregates only, never bookings.
 *
 *   GET /api/v1/revenue/route-margins?month=YYYY-MM
 *   Authorization: Bearer <OAuth M2M token>        (401 without it)
 *   X-On-Behalf-Of: <analyst id>                   (403 if not a revenue analyst)
 *   X-Mock-Outage: 1                               (demo only: forces a 503)
 */
const REVENUE_ANALYSTS = new Set(["revenue-analyst-demo", "ops-controller-demo"]);
const DEFINITION = "margin % = (route revenue - fully allocated route cost) / route revenue. gap_pp = actual - budget, in percentage points.";

export async function GET(req: Request) {
  if (!verifyBearer(req.headers.get("authorization"))) {
    return Response.json({ error_code: "UNAUTHENTICATED", message: "Missing or invalid bearer token" }, { status: 401 });
  }
  const analyst = req.headers.get("x-on-behalf-of");
  if (!analyst || !REVENUE_ANALYSTS.has(analyst)) {
    return Response.json({ error_code: "PERMISSION_DENIED", message: "Caller is not authorised for route margins" }, { status: 403 });
  }
  if (req.headers.get("x-mock-outage") === "1") {
    return Response.json({ error_code: "TEMPORARILY_UNAVAILABLE", message: "Revenue service is unavailable" }, { status: 503 });
  }
  const month = new URL(req.url).searchParams.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return Response.json({ error_code: "INVALID_PARAMETER_VALUE", message: "month must be YYYY-MM" }, { status: 400 });
  }
  const db = await getDb();
  const { rows } = await db.query<{ route: string; actual_margin_pct: number; budget_margin_pct: number }>(
    `SELECT route, actual_margin_pct, budget_margin_pct FROM airline_hub.rms_route_margins WHERE period = $1 ORDER BY route`,
    [month]
  );
  const routes = rows.map((r) => ({
    route: r.route,
    actual_margin_pct: Number(r.actual_margin_pct),
    budget_margin_pct: Number(r.budget_margin_pct),
    gap_pp: Math.round((Number(r.actual_margin_pct) - Number(r.budget_margin_pct)) * 10) / 10,
  }));
  return Response.json({
    period: month,
    definition: DEFINITION,
    source: "airline_hub.rms_route_margins",
    authorised_for: analyst,
    generated_at: new Date().toISOString(),
    routes,
  });
}
