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

// ---- Per-app reads for the Revenue, Reliability, Crew and Disruption pages ----

export type RmsRec = { rec_id: string; route: string; rec_type: string; current_price_gbp: number; recommended_price_gbp: number; reasoning: string; confidence: number; revenue_impact_gbp: number; status: string };
export async function getRmsRecommendations() {
  "use cache";
  cacheLife("minutes");
  cacheTag("rms");
  const { rows, meta } = await sql<RmsRec>(
    `SELECT rec_id, route, rec_type, current_price_gbp, recommended_price_gbp, reasoning, confidence, revenue_impact_gbp, status
       FROM airline_hub.rms_recommendations ORDER BY created_at DESC LIMIT 25`
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}

export type Ata = { tail_no: string; ata_chapter: string; defects_30d: number; severity: string };
export async function getAtaBreakdown() {
  "use cache";
  cacheLife("hours");
  cacheTag("fleet");
  const { rows, meta } = await sql<Ata>(
    `SELECT tail_no, ata_chapter, defects_30d, severity FROM airline_hub.reliability_ata_chapters ORDER BY defects_30d DESC LIMIT 8`
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}

export type CrewMember = { crew_id: string; name: string; role: string; base: string; status: string; fatigue_score: number; hours_28d: number };
export type Pairing = { pairing_id: string; rotation: string; start_at: string; fatigue_max: number; illegal: boolean; missing: string | null };
export async function getCrew() {
  "use cache";
  cacheLife("minutes");
  cacheTag("crew");
  const roster = await sql<CrewMember>(
    `SELECT crew_id, name, role, base, status, fatigue_score, hours_28d FROM airline_hub.crew_roster ORDER BY fatigue_score DESC LIMIT 25`
  );
  const pairings = await sql<Pairing>(
    `SELECT pairing_id, rotation, start_at, fatigue_max, illegal,
            CASE WHEN fo_id IS NULL THEN 'First Officer' WHEN cabin_lead_id IS NULL THEN 'Cabin lead' ELSE NULL END AS missing
       FROM airline_hub.crew_pairings ORDER BY start_at LIMIT 25`
  );
  return { roster: roster.rows, pairings: pairings.rows, meta: roster.meta, cachedAt: new Date().toISOString() };
}

/** All disruptions (open, in progress and resolved) for the Disruption Engine task board. */
export async function getDisruptionBoard() {
  "use cache";
  cacheLife(OPS_LIFE);
  cacheTag("disruptions");
  const { rows, meta } = await sql<Disruption & { voucher_cost_gbp: number; hotel_cost_gbp: number }>(
    `SELECT id, flight_no, route, reason, status, priority, pax_count, created_at, voucher_cost_gbp, hotel_cost_gbp
       FROM airline_hub.disruption_events ORDER BY created_at DESC LIMIT 25`
  );
  return { rows, meta, cachedAt: new Date().toISOString() };
}
