import type { RouteMargin } from "./revenue";

/**
 * Checks a model-written summary against the figures the Revenue API returned.
 * Every number in the summary (other than a year) and every route code must
 * appear in the source response, or the summary is withheld. The table on the
 * page never comes from the model, so this only guards the prose.
 */
export function checkSummary(summary: string, routes: RouteMargin[]) {
  const round = (v: number) => Math.round(v * 10) / 10;
  const allowed = new Set<number>();
  for (const r of routes) for (const v of [r.actual_margin_pct, r.budget_margin_pct, Math.abs(r.gap_pp)]) allowed.add(round(v));
  // Counts are fine too: "2 of 8 routes missed".
  allowed.add(routes.length);
  allowed.add(routes.filter((r) => r.gap_pp < 0).length);
  const knownRoutes = new Set(routes.map((r) => r.route.replace("-", "")));
  const unsupported: string[] = [];

  // Route codes like LGW-AMS, LGW–AMS or LGW→AMS. Strip them before reading numbers.
  let rest = summary;
  for (const m of summary.matchAll(/\b([A-Z]{3})\s*[-–→/]\s*([A-Z]{3})\b/g)) {
    if (!knownRoutes.has(m[1] + m[2])) unsupported.push(m[0]);
    rest = rest.replace(m[0], " ");
  }
  for (const m of rest.matchAll(/\d+(?:\.\d+)?/g)) {
    const n = Number(m[0]);
    if (/^(19|20)\d\d$/.test(m[0])) continue; // a year, e.g. "November 2026"
    if (!allowed.has(round(n))) unsupported.push(m[0]);
  }
  return { ok: unsupported.length === 0, unsupported };
}

/** Ranked for review: biggest miss first. Missed = actual below budget. */
export function rankRoutes(routes: RouteMargin[]) {
  return [...routes].sort((a, b) => a.gap_pp - b.gap_pp || a.route.localeCompare(b.route));
}
