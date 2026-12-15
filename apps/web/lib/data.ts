import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { sql } from "./databricks";

/**
 * Cached reads for the cockpit. Each function is a cache entry keyed by its
 * arguments and tagged by the domain it reads, so a change on the Databricks side
 * invalidates exactly what changed (see app/api/revalidate/route.ts).
 *
 * Why each lifetime:
 *  - kpis: 'minutes'. Aggregates refreshed by Databricks pipelines every few
 *    minutes. Serving a 1-minute-old KPI is fine; a warehouse round trip per page
 *    view is not.
 *  - flights / disruptions: short custom profile + tag invalidation. Ops data must
 *    be fresh during IRROPS, so the webhook expires these tags immediately, and the
 *    30s revalidate is only the safety net if a webhook is lost.
 *  - fleet health: 'hours'. Reliability scores are recomputed by a daily job.
 */

const OPS_LIFE = { stale: 30, revalidate: 30, expire: 300 };

export type Kpi = { kpi_id: string; value: number; status: string; updated_at: string };
export async function getKpis() {
  "use cache";
  cacheLife("minutes");
  cacheTag("kpis");
  const { rows, meta } = await sql<Kpi>(
    "SELECT kpi_id, value, status, updated_at FROM airline_hub.kpi_snapshots ORDER BY kpi_id"
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}

export type Flight = { flight_no: string; route: string; status: string; scheduled_at: string; pax: number; detail: string; tail_no: string | null; tail_status: string | null };
export async function getFlights() {
  "use cache";
  cacheLife(OPS_LIFE);
  cacheTag("flights");
  const { rows, meta } = await sql<Flight>(
    `SELECT f.flight_no, f.route, f.status, f.scheduled_at, f.pax, f.detail, a.tail_no, t.status AS tail_status
       FROM airline_hub.flights_live f
       LEFT JOIN airline_hub.flight_tail_assignments a ON a.flight_no = f.flight_no
       LEFT JOIN airline_hub.tails_health t ON t.tail_no = a.tail_no
      ORDER BY f.scheduled_at`
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}

export type Disruption = { id: string; flight_no: string; route: string; reason: string; status: string; priority: string; pax_count: number; created_at: string };
export async function getOpenDisruptions() {
  "use cache";
  cacheLife(OPS_LIFE);
  cacheTag("disruptions");
  const { rows, meta } = await sql<Disruption>(
    `SELECT id, flight_no, route, reason, status, priority, pax_count, created_at
       FROM airline_hub.disruption_events
      WHERE status <> 'resolved'
      ORDER BY CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, created_at DESC`
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}

export type Tail = { tail_no: string; fleet_type: string; health_score: number; ata_chapter: string; status: string };
export async function getFleetHealth() {
  "use cache";
  cacheLife("hours");
  cacheTag("fleet");
  const { rows, meta } = await sql<Tail>(
    "SELECT tail_no, fleet_type, health_score, ata_chapter, status FROM airline_hub.tails_health ORDER BY health_score ASC"
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}

export type RecoveryPlanRow = { plan_id: string; disruption_id: string; flight_no: string; summary: string; est_cost_gbp: number; approved_by: string; approved_at: string; model_used: string };
export async function getRecoveryPlans() {
  "use cache";
  cacheLife(OPS_LIFE);
  cacheTag("recovery-plans");
  const { rows } = await sql<RecoveryPlanRow>(
    "SELECT plan_id, disruption_id, flight_no, summary, est_cost_gbp, approved_by, approved_at, model_used FROM airline_hub.recovery_plans ORDER BY approved_at DESC LIMIT 10"
  );
  return rows;
}
