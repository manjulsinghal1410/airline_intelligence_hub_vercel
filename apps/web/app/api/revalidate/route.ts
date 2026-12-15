import { revalidateTag } from "next/cache";

const ALLOWED = new Set(["kpis", "flights", "disruptions", "fleet", "recovery-plans", "rms", "crew"]);

/**
 * Webhook called by the customer's side (a Databricks job / change-feed trigger)
 * when ops data changes. Targeted invalidation: only the tags that changed.
 *
 * expire: 0 rather than the usual 'max' (stale-while-revalidate): during
 * irregular operations a controller must never be served a stale cancellation,
 * so the next request blocks on fresh data instead of seeing the old value.
 */
export async function POST(req: Request) {
  if (req.headers.get("x-webhook-secret") !== (process.env.REVALIDATE_SECRET ?? "dev-revalidate-secret")) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const { tags = [] } = (await req.json()) as { tags?: string[] };
  const applied = tags.filter((t) => ALLOWED.has(t));
  for (const t of applied) revalidateTag(t, { expire: 0 });
  return Response.json({ revalidated: applied, at: new Date().toISOString() });
}
