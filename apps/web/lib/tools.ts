import "server-only";
import { tool } from "ai";
import { z } from "zod";
import { sql } from "./databricks";

/**
 * The copilot's tools: one per domain the old Hub routed to by keyword
 * (RMS, Disruption, Reliability, Crew) plus the flight board.
 *
 * Tool boundary decisions:
 *  - Read-only. Every statement here is a parameterised SELECT; the service
 *    principal only has SELECT anyway (defence in depth). The copilot never
 *    writes. Writes (approved recovery plans) go through the durable workflow,
 *    behind a human approval.
 *  - Small, typed outputs. Results are capped so one tool call cannot flood the
 *    context window (and the bill).
 *  - Errors are returned as data, not thrown, so the model can say "crew data is
 *    unavailable" instead of the whole turn failing.
 */

const LIMIT = 25;

async function safe<T>(fn: () => Promise<T>) {
  try {
    return await fn();
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export const copilotTools = {
  getFlights: tool({
    description:
      "Today's flights from the ops flight board, with the tail (aircraft) assigned to each flight and that tail's health status (healthy | watch | aog). Use to answer what is delayed, cancelled or at risk.",
    inputSchema: z.object({
      status: z.enum(["on_time", "delayed", "cancelled", "diverted", "rebooked"]).optional().describe("Filter by flight status"),
      flight_no: z.string().regex(/^ZZ\d{3}$/).optional(),
    }),
    execute: ({ status, flight_no }) =>
      safe(async () => {
        const { rows } = await sql(
          `SELECT f.flight_no, f.route, f.status, f.scheduled_at, f.pax, f.detail, a.tail_no, a.base, t.status AS tail_status, t.health_score
             FROM airline_hub.flights_live f
             LEFT JOIN airline_hub.flight_tail_assignments a ON a.flight_no = f.flight_no
             LEFT JOIN airline_hub.tails_health t ON t.tail_no = a.tail_no
            WHERE (:status IS NULL OR f.status = :status) AND (:flight_no IS NULL OR f.flight_no = :flight_no)
            ORDER BY f.scheduled_at LIMIT ${LIMIT}`,
          [{ name: "status", value: status ?? null }, { name: "flight_no", value: flight_no ?? null }]
        );
        return { flights: rows };
      }),
  }),

  getFleetHealth: tool({
    description:
      "Fleet reliability: health score per tail, AOG/watch status, ATA chapter defect counts (last 30 days) and open reliability alerts. Use for maintenance, AOG and aircraft questions, and to find healthy spare aircraft.",
    inputSchema: z.object({
      status: z.enum(["healthy", "watch", "aog"]).optional(),
      tail_no: z.string().regex(/^G-ZZ[A-Z]{2}$/).optional(),
    }),
    execute: ({ status, tail_no }) =>
      safe(async () => {
        const p = [{ name: "status", value: status ?? null }, { name: "tail_no", value: tail_no ?? null }];
        const [tails, defects, alerts] = await Promise.all([
          sql(`SELECT tail_no, fleet_type, health_score, ata_chapter, status, last_inspection_at FROM airline_hub.tails_health
                WHERE (:status IS NULL OR status = :status) AND (:tail_no IS NULL OR tail_no = :tail_no) ORDER BY health_score LIMIT ${LIMIT}`, p),
          sql(`SELECT tail_no, ata_chapter, defects_30d, severity FROM airline_hub.reliability_ata_chapters
                WHERE (:tail_no IS NULL OR tail_no = :tail_no) ORDER BY defects_30d DESC LIMIT ${LIMIT}`, p.slice(1)),
          sql(`SELECT tail_no, severity, title, detail FROM airline_hub.reliability_alerts WHERE dismissed = false AND (:tail_no IS NULL OR tail_no = :tail_no)`, p.slice(1)),
        ]);
        return { tails: tails.rows, defects: defects.rows, alerts: alerts.rows };
      }),
  }),

  getCrewStatus: tool({
    description:
      "Crew roster (role, base, status on_duty/standby/rest, fatigue score, hours flown), pairings with legality flags, and open crew alerts (EASA FTL). Use for crew availability, standby cover and legality questions.",
    inputSchema: z.object({
      base: z.enum(["LGW", "LTN", "BRS", "EDI", "MAN"]).optional(),
      status: z.enum(["on_duty", "standby", "rest"]).optional(),
    }),
    execute: ({ base, status }) =>
      safe(async () => {
        const [roster, pairings, alerts] = await Promise.all([
          sql(`SELECT crew_id, name, role, base, status, fatigue_score, hours_28d FROM airline_hub.crew_roster
                WHERE (:base IS NULL OR base = :base) AND (:status IS NULL OR status = :status) ORDER BY base, role LIMIT ${LIMIT}`,
            [{ name: "base", value: base ?? null }, { name: "status", value: status ?? null }]),
          sql(`SELECT pairing_id, rotation, captain_id, fo_id, cabin_lead_id, fatigue_max, illegal FROM airline_hub.crew_pairings ORDER BY pairing_id`),
          sql(`SELECT crew_id, severity, title, detail FROM airline_hub.crew_alerts WHERE dismissed = false`),
        ]);
        return { roster: roster.rows, pairings: pairings.rows, alerts: alerts.rows };
      }),
  }),

  getDisruptions: tool({
    description:
      "Disruption events (tech, weather, crew, ATC) with status, priority, passengers affected, voucher/hotel costs so far, and the recovery steps completed. Use for disruption, delay cost and passenger care questions.",
    inputSchema: z.object({ include_resolved: z.boolean().default(false) }),
    execute: ({ include_resolved }) =>
      safe(async () => {
        const [events, steps] = await Promise.all([
          sql(`SELECT id, flight_no, route, reason, status, priority, pax_count, voucher_cost_gbp, hotel_cost_gbp, created_at FROM airline_hub.disruption_events
                WHERE (:all = 'true' OR status <> 'resolved') ORDER BY created_at DESC LIMIT ${LIMIT}`, [{ name: "all", value: String(include_resolved) }]),
          sql(`SELECT disruption_id, step_name, state FROM airline_hub.disruption_steps ORDER BY step_id`),
        ]);
        return { events: events.rows, steps: steps.rows };
      }),
  }),

  getRevenueSnapshot: tool({
    description:
      "Revenue management: today's revenue KPIs, open pricing recommendations per route, RMS alerts and forecast accuracy. Use for revenue, yield, pricing and load-factor questions, including the revenue at stake on a disrupted route.",
    inputSchema: z.object({ route: z.string().regex(/^[A-Z]{3}-[A-Z]{3}$/).optional().describe("e.g. LGW-AMS") }),
    execute: ({ route }) =>
      safe(async () => {
        const p = [{ name: "route", value: route ?? null }];
        const [kpis, recs, alerts] = await Promise.all([
          sql(`SELECT name, value, unit, delta_pct FROM airline_hub.rms_kpis`),
          sql(`SELECT route, rec_type, current_price_gbp, recommended_price_gbp, confidence, revenue_impact_gbp, status FROM airline_hub.rms_recommendations
                WHERE (:route IS NULL OR route = :route) ORDER BY revenue_impact_gbp DESC LIMIT 10`, p),
          sql(`SELECT * FROM airline_hub.rms_alerts LIMIT 10`),
        ]);
        return { kpis: kpis.rows, recommendations: recs.rows, alerts: alerts.rows };
      }),
  }),
};

export const COPILOT_INSTRUCTIONS = `You are the ZZ Airways Ops Copilot, used by operations controllers in the Integrated Operations Control Centre.
You answer from live airline data via tools. The data is owned by the airline's Databricks lakehouse; you only read it.

Rules:
- Always call tools for facts. Never invent flight numbers, tails, crew or costs. If a tool returns an error, say which data is unavailable.
- Cross-domain questions are normal: chain tools (e.g. flights -> fleet health -> crew at that base -> revenue on that route).
- Be concise and operational: lead with the answer, then a short bulleted rationale citing flight numbers, tails (G-ZZxx) and crew ids.
- Money in GBP. Times are local UK ops times as given by the data.
- You cannot change anything. If a recovery action is needed, recommend it and point the controller to the Disruption Engine page (/disruption), where recovery plans are drafted and require human approval before they are written back.
- UK261/EC261 compensation: flag when a delay > 3h or cancellation is likely to trigger it, but do not give legal advice.`;
