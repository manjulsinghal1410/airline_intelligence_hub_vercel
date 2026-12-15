import { HOST, getToken } from "./databricks";

/**
 * Client for the airline's Revenue API (the RMS app's service), used by the
 * Morning Margin Review. Unlike the Supervisor Agent's SQL tools, this calls the
 * revenue domain's own API, because that API owns the margin definition and the
 * access check. We call it directly only because it enforces the analyst's
 * permission (X-On-Behalf-Of); if the supervisor were the only permission
 * boundary, this request would go through it instead.
 */
export type RouteMargin = { route: string; actual_margin_pct: number; budget_margin_pct: number; gap_pp: number };
export type MarginResponse = { period: string; definition: string; source: string; authorised_for: string; generated_at: string; routes: RouteMargin[] };
export type MarginResult =
  | { ok: true; data: MarginResponse; ms: number }
  | { ok: false; status: number; code: string; message: string; ms: number };

export const DEMO_ANALYST = "revenue-analyst-demo";

export async function fetchRouteMargins(month: string, opts: { analyst?: string; simulateOutage?: boolean } = {}): Promise<MarginResult> {
  const started = Date.now();
  try {
    const res = await fetch(`${HOST}/api/v1/revenue/route-margins?month=${encodeURIComponent(month)}`, {
      headers: {
        authorization: `Bearer ${await getToken()}`,
        "x-on-behalf-of": opts.analyst ?? DEMO_ANALYST,
        ...(opts.simulateOutage ? { "x-mock-outage": "1" } : {}),
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, code: body.error_code ?? "HTTP_ERROR", message: body.message ?? res.statusText, ms: Date.now() - started };
    return { ok: true, data: body as MarginResponse, ms: Date.now() - started };
  } catch (e) {
    return { ok: false, status: 0, code: "NETWORK_ERROR", message: (e as Error).message, ms: Date.now() - started };
  }
}
