// Generated from db/seed.sql and db/extensions.sql (embedded so the SQL ships inside the
// serverless bundle with no file-tracing config). Regenerate with: npm run embed-sql
export const SEED_SQL = String.raw`-- Generated from the original airline-intelligence-hub Unity Catalog seed scripts.
-- Databricks SQL -> Postgres dialect: STRING->TEXT, DOUBLE->DOUBLE PRECISION, no USING DELTA,
-- catalog.schema.table -> schema.table. Same tables, same rows, so the Vercel app sees the
-- exact shapes the Databricks Apps read today.
CREATE SCHEMA IF NOT EXISTS airline_hub;

-- ==== source: apps/hub/server/sql/seed_agnostic_tables.sql ====
-- ============================================================
-- Agnostic seed data for the Intelligence Hub
-- All carrier codes are FICTIONAL (ZZ-prefix per the migration spec).
-- Re-runnable: drops + recreates the two new tables on every execution.
-- ============================================================

DROP TABLE IF EXISTS airline_hub.flights_live;
DROP TABLE IF EXISTS airline_hub.tails_health;

-- ---------- flights_live ---------------------------------------------------
-- Ticker + dashboard data. ZZ001-ZZ999 fictional flight numbers, neutral
-- airport pairs.
CREATE TABLE airline_hub.flights_live (
  flight_no       TEXT,
  route           TEXT,
  status          TEXT,
  scheduled_at    TIMESTAMP,
  pax             INT,
  detail          TEXT
  );

INSERT INTO airline_hub.flights_live VALUES
  ('ZZ100', 'LGW→AMS', 'on_time',   timestamp '2026-05-22 06:30:00', 184, '06:30 · 184 PAX'),
  ('ZZ101', 'LTN→BCN', 'on_time',   timestamp '2026-05-22 07:00:00', 168, '07:00 · 168 PAX'),
  ('ZZ102', 'BRS→ALC', 'delayed',   timestamp '2026-05-22 07:15:00', 172, '+45m · Crew'),
  ('ZZ103', 'EDI→MAD', 'on_time',   timestamp '2026-05-22 07:30:00', 176, '07:30 · 176 PAX'),
  ('ZZ123', 'LGW→AMS', 'cancelled', timestamp '2026-05-22 08:00:00', 184, 'Tech · 184 PAX affected'),
  ('ZZ104', 'MAN→ALC', 'on_time',   timestamp '2026-05-22 08:15:00', 180, '08:15 · 180 PAX'),
  ('ZZ456', 'LTN→BCN', 'delayed',   timestamp '2026-05-22 08:45:00', 168, '+2h · Weather'),
  ('ZZ501', 'BRS→ALC', 'delayed',   timestamp '2026-05-22 09:00:00', 162, '+1h · Crew shortfall'),
  ('ZZ108', 'LGW→IBZ', 'on_time',   timestamp '2026-05-22 10:00:00', 178, '10:00 · 178 PAX'),
  ('ZZ789', 'BRS→MXP', 'diverted',  timestamp '2026-05-22 10:15:00', 158, 'ATC · LIN'),
  ('ZZ210', 'LGW→MAD', 'rebooked',  timestamp '2026-05-22 11:30:00', 180, 'Alt ZZ214'),
  ('ZZ114', 'LGW→ATH', 'on_time',   timestamp '2026-05-22 13:30:00', 184, '13:30 · 184 PAX');

-- ---------- tails_health ---------------------------------------------------
-- Fleet reliability snapshot. ZZ-prefix tail registrations replace the
-- easyJet G-EZ block.
CREATE TABLE airline_hub.tails_health (
  tail_no            TEXT,
  fleet_type         TEXT,
  health_score       DOUBLE PRECISION,
  ata_chapter        TEXT,
  last_inspection_at TIMESTAMP,
  status             TEXT
  );

INSERT INTO airline_hub.tails_health VALUES
  ('G-ZZAA', 'A320neo', 92.4, 'ATA-32',  timestamp '2026-05-18 08:00:00', 'healthy'),
  ('G-ZZAB', 'A320neo', 88.1, 'ATA-29',  timestamp '2026-05-19 09:30:00', 'healthy'),
  ('G-ZZAC', 'A319',    74.8, 'ATA-21',  timestamp '2026-05-17 14:00:00', 'watch'),
  ('G-ZZAD', 'A320',    69.2, 'ATA-49',  timestamp '2026-05-16 11:15:00', 'watch'),
  ('G-ZZAE', 'A320neo', 85.6, 'ATA-72',  timestamp '2026-05-20 07:45:00', 'healthy'),
  ('G-ZZAF', 'A321neo', 78.3, 'ATA-32',  timestamp '2026-05-19 16:20:00', 'healthy'),
  ('G-ZZAG', 'A319',    63.5, 'ATA-21',  timestamp '2026-05-15 10:00:00', 'watch'),
  ('G-ZZAH', 'A320',    48.7, 'ATA-29',  timestamp '2026-05-14 09:00:00', 'aog'),
  ('G-ZZAI', 'A320neo', 91.0, 'ATA-57',  timestamp '2026-05-21 12:30:00', 'healthy'),
  ('G-ZZAJ', 'A321neo', 82.9, 'ATA-49',  timestamp '2026-05-20 15:00:00', 'healthy');

-- ---------- kpi_snapshots refresh (neutral values) ------------------------
-- kpi_snapshots pre-existed in the original workspace (created by the hub bootstrap),
-- so its DDL is not in the seed scripts. Recreated here from the hub's /api/kpis query.
CREATE TABLE airline_hub.kpi_snapshots (kpi_id TEXT, value DOUBLE PRECISION, status TEXT, updated_at TIMESTAMP);

INSERT INTO airline_hub.kpi_snapshots VALUES
  ('revenue_today_gbp_m',      4.82, 'success', current_timestamp),
  ('yield_per_ask_gbp',        0.061,'success', current_timestamp),
  ('load_factor_pct',          88.4, 'success', current_timestamp),
  ('fleet_avg_health',         78.5, 'success', current_timestamp),
  ('tails_below_70',           6.0,  'warning', current_timestamp),
  ('tails_below_50',           1.0,  'error',   current_timestamp),
  ('active_disruptions',       7.0,  'warning', current_timestamp),
  ('avg_ttr_minutes',          7.3,  'success', current_timestamp),
  ('crew_optimisation_index',  18.0, 'success', current_timestamp),
  ('illegal_pairings_per_1k',  3.0,  'success', current_timestamp);


-- ==== source: apps/rms/server/sql/seed_rms_tables.sql ====
-- ============================================================
-- Agnostic RMS seed — airline_hub.rms_*
-- All routes use IATA airport pairs LGW-AMS style with ZZ-prefix
-- flight refs only in the recommendation rationale text. No real
-- carrier identifiers.
-- Re-runnable.
-- ============================================================

DROP TABLE IF EXISTS airline_hub.rms_kpis;
DROP TABLE IF EXISTS airline_hub.rms_load_factor;
DROP TABLE IF EXISTS airline_hub.rms_recommendations;
DROP TABLE IF EXISTS airline_hub.rms_alerts;
DROP TABLE IF EXISTS airline_hub.rms_forecast_metrics;

-- ---------- 5 KPI cards backing /api/v1/kpis ------------------------------
CREATE TABLE airline_hub.rms_kpis (
  kpi_id    TEXT,
  name      TEXT,
  value     DOUBLE PRECISION,
  unit      TEXT,
  status    TEXT,
  delta_pct DOUBLE PRECISION
  );

INSERT INTO airline_hub.rms_kpis VALUES
  ('revenue_today',      'Revenue Today',      4.82, 'GBP_M',    'success',  5.2),
  ('yield_per_ask',      'Yield / ASK',        0.061,'GBP',      'success',  3.1),
  ('load_factor',        'Load Factor',        88.4, 'PCT',      'success',  1.4),
  ('forecast_mape',      'Forecast MAPE',      7.4,  'PCT',      'success', -0.6),
  ('override_rate',      'Override Rate',      14.0, 'PCT',      'success', -1.2);

-- ---------- 30-day load-factor series per route ---------------------------
CREATE TABLE airline_hub.rms_load_factor (
  route                TEXT,
  ts                   DATE,
  load_factor          DOUBLE PRECISION,
  profitability_index  DOUBLE PRECISION
  );

-- 6 fictional ZZ-airline routes × 30 days each, deterministic-looking values
INSERT INTO airline_hub.rms_load_factor
SELECT
  route,
  ts,
  ROUND((0.72 + 0.18 * SIN(day_idx * 0.21 + route_idx * 0.7) + (route_idx * 0.015))::numeric, 3) AS load_factor,
  ROUND((0.92 + 0.20 * COS(day_idx * 0.18 + route_idx * 1.1) + (route_idx * 0.010))::numeric, 3) AS profitability_index
FROM (
  SELECT
    routes.route,
    routes.idx          AS route_idx,
    current_date - days.day_idx AS ts,
    days.day_idx
  FROM (
    SELECT 'LGW-AMS' AS route, 0 AS idx UNION ALL
    SELECT 'LGW-BCN', 1 UNION ALL
    SELECT 'LTN-MAD', 2 UNION ALL
    SELECT 'BRS-ALC', 3 UNION ALL
    SELECT 'MAN-FCO', 4 UNION ALL
    SELECT 'EDI-CDG', 5
  ) routes
  CROSS JOIN (SELECT generate_series(0, 29) AS day_idx) days
) AS gen; -- Postgres dialect: generate_series replaces explode(sequence()), ROUND needs numeric

-- ---------- Active pricing recommendations --------------------------------
CREATE TABLE airline_hub.rms_recommendations (
  rec_id                  TEXT,
  route                   TEXT,
  rec_type                TEXT,
  current_price_gbp       DOUBLE PRECISION,
  recommended_price_gbp   DOUBLE PRECISION,
  reasoning               TEXT,
  confidence              DOUBLE PRECISION,
  revenue_impact_gbp      DOUBLE PRECISION,
  status                  TEXT,
  created_at              TIMESTAMP
  );

INSERT INTO airline_hub.rms_recommendations VALUES
  ('rec_zz0001', 'LGW-BCN', 'INCREASE', 109.00, 122.08,
    'High demand detected — load factor 94% on ZZ123 cluster. Competitors at £118 leaves headroom to raise fare.',
    0.88, 5494.00, 'PENDING', timestamp '2026-05-22 09:14:00'),
  ('rec_zz0002', 'LTN-MAD', 'DECREASE',  98.00,  90.16,
    'Load factor 74% with competitors averaging £88 (-10% vs our price). Cut price to defend share on ZZ501 outbound.',
    0.81, -3293.00, 'PENDING', timestamp '2026-05-22 09:42:00'),
  ('rec_zz0003', 'BRS-ALC', 'DYNAMIC',   89.00,  92.56,
    'Load factor climbing to 89% on weekend ZZ102/ZZ501 pair. Apply tier bump for surge window.',
    0.74, 1495.00, 'PENDING', timestamp '2026-05-22 09:55:00'),
  ('rec_zz0004', 'EDI-CDG', 'INCREASE', 134.00, 143.38,
    'Reliability uplift on G-ZZAI freed late-availability seats. Bump fare class STANDARD on ZZ103.',
    0.79, 3940.00, 'ACCEPTED', timestamp '2026-05-22 08:30:00');

-- ---------- Threshold alerts ---------------------------------------------
CREATE TABLE airline_hub.rms_alerts (
  alert_id    TEXT,
  severity    TEXT,
  title       TEXT,
  detail      TEXT,
  route       TEXT,
  created_at  TIMESTAMP,
  dismissed   BOOLEAN
  );

INSERT INTO airline_hub.rms_alerts VALUES
  ('alt_zz01', 'warning', 'Load factor dip',
    'ZZ501 BRS-ALC slipped to 74% on a 5-day moving average. Crew shortfall impact projected.',
    'BRS-ALC', timestamp '2026-05-22 09:10:00', false),
  ('alt_zz02', 'info',    'Competitor cut',
    'A competing carrier dropped mid-week LTN-MAD fares by ~9%. Watching for follow-on bookings.',
    'LTN-MAD', timestamp '2026-05-22 08:48:00', false),
  ('alt_zz03', 'success', 'Yield uplift confirmed',
    'EDI-CDG STANDARD fare uplift booked +£3,940 vs forecast in first 6 hours.',
    'EDI-CDG', timestamp '2026-05-22 14:00:00', false);

-- ---------- Per-route forecast accuracy ----------------------------------
CREATE TABLE airline_hub.rms_forecast_metrics (
  route          TEXT,
  mape           DOUBLE PRECISION,
  bias           DOUBLE PRECISION,
  sample_count   INT
  );

INSERT INTO airline_hub.rms_forecast_metrics VALUES
  ('LGW-AMS', 6.2, -0.4, 240),
  ('LGW-BCN', 7.8,  1.1, 240),
  ('LTN-MAD', 9.1, -2.3, 220),
  ('BRS-ALC', 8.4,  0.8, 210),
  ('MAN-FCO', 7.0, -0.2, 195),
  ('EDI-CDG', 6.6,  0.5, 200);


-- ==== source: apps/disruption/server/sql/seed.sql ====
-- ============================================================
-- Agnostic Disruption Engine seed
-- airline_hub.disruption_*
-- All flight numbers ZZ-prefix. Re-runnable.
-- ============================================================

DROP TABLE IF EXISTS airline_hub.disruption_events;
DROP TABLE IF EXISTS airline_hub.disruption_steps;
DROP TABLE IF EXISTS airline_hub.disruption_flights_live;

CREATE TABLE airline_hub.disruption_events (
  id                 TEXT,
  flight_no          TEXT,
  route              TEXT,
  reason             TEXT,
  status             TEXT,
  priority           TEXT,
  pax_count          INT,
  voucher_cost_gbp   DOUBLE PRECISION,
  hotel_cost_gbp     DOUBLE PRECISION,
  created_at         TIMESTAMP,
  resolved_at        TIMESTAMP
  );

INSERT INTO airline_hub.disruption_events VALUES
  ('d_zz0001', 'ZZ123', 'LGW-AMS', 'tech',     'open',       'high',   184, 0.0,   0.0,   timestamp '2026-05-22 08:00:00', NULL),
  ('d_zz0002', 'ZZ456', 'LTN-BCN', 'weather',  'in_progress','medium', 168, 920.0, 0.0,   timestamp '2026-05-22 06:40:00', NULL),
  ('d_zz0003', 'ZZ501', 'BRS-ALC', 'crew',     'in_progress','medium', 162, 0.0,   0.0,   timestamp '2026-05-22 09:00:00', NULL),
  ('d_zz0004', 'ZZ789', 'BRS-MXP', 'atc',      'in_progress','low',    158, 0.0,   0.0,   timestamp '2026-05-22 10:15:00', NULL),
  ('d_zz0005', 'ZZ210', 'LGW-MAD', 'tech',     'resolved',   'medium', 180, 540.0, 2160.0, timestamp '2026-05-22 04:30:00', timestamp '2026-05-22 06:15:00'),
  ('d_zz0006', 'ZZ099', 'EDI-CDG', 'weather',  'resolved',   'low',    176, 380.0, 0.0,   timestamp '2026-05-22 05:00:00', timestamp '2026-05-22 06:48:00'),
  ('d_zz0007', 'ZZ088', 'MAN-FCO', 'tech',     'resolved',   'high',   190, 1240.0, 3160.0, timestamp '2026-05-22 02:45:00', timestamp '2026-05-22 05:30:00');

CREATE TABLE airline_hub.disruption_steps (
  step_id        TEXT,
  disruption_id  TEXT,
  step_name      TEXT,
  state          TEXT,
  completed_at   TIMESTAMP
  );

INSERT INTO airline_hub.disruption_steps VALUES
  ('s_001', 'd_zz0001', 'identify',  'done',    timestamp '2026-05-22 08:02:00'),
  ('s_002', 'd_zz0001', 'score',     'pending', NULL),
  ('s_003', 'd_zz0002', 'identify',  'done',    timestamp '2026-05-22 06:42:00'),
  ('s_004', 'd_zz0002', 'score',     'done',    timestamp '2026-05-22 06:50:00'),
  ('s_005', 'd_zz0002', 'voucher',   'done',    timestamp '2026-05-22 07:10:00'),
  ('s_006', 'd_zz0002', 'allocate',  'pending', NULL),
  ('s_007', 'd_zz0005', 'identify',  'done',    timestamp '2026-05-22 04:32:00'),
  ('s_008', 'd_zz0005', 'score',     'done',    timestamp '2026-05-22 04:40:00'),
  ('s_009', 'd_zz0005', 'voucher',   'done',    timestamp '2026-05-22 05:10:00'),
  ('s_010', 'd_zz0005', 'allocate',  'done',    timestamp '2026-05-22 05:35:00'),
  ('s_011', 'd_zz0005', 'notify',    'done',    timestamp '2026-05-22 06:10:00');

CREATE TABLE airline_hub.disruption_flights_live (
  callsign       TEXT,
  flight_no      TEXT,
  origin         TEXT,
  destination    TEXT,
  lat            DOUBLE PRECISION,
  lon            DOUBLE PRECISION,
  altitude_m     DOUBLE PRECISION,
  velocity_ms    DOUBLE PRECISION,
  status         TEXT,
  observed_at    TIMESTAMP
  );

INSERT INTO airline_hub.disruption_flights_live VALUES
  ('ZZX100', 'ZZ100', 'LGW', 'AMS', 51.93, 1.84, 10362.0, 232.1, 'cruise',    timestamp '2026-05-22 11:30:00'),
  ('ZZX101', 'ZZ101', 'LTN', 'BCN', 47.20, 1.42, 11280.0, 246.7, 'cruise',    timestamp '2026-05-22 11:31:00'),
  ('ZZX102', 'ZZ102', 'BRS', 'ALC', 44.68, -1.21,11430.0, 240.8, 'cruise',    timestamp '2026-05-22 11:32:00'),
  ('ZZX103', 'ZZ103', 'EDI', 'MAD', 49.12, -1.84, 9450.0, 215.0, 'descending',timestamp '2026-05-22 11:30:00'),
  ('ZZX104', 'ZZ104', 'MAN', 'ALC', 46.85,  0.12,11580.0, 248.4, 'cruise',    timestamp '2026-05-22 11:32:00'),
  ('ZZX108', 'ZZ108', 'LGW', 'IBZ', 49.92,  2.16,10980.0, 238.2, 'cruise',    timestamp '2026-05-22 11:31:00'),
  ('ZZX114', 'ZZ114', 'LGW', 'ATH', 47.40, 12.84,11250.0, 241.6, 'cruise',    timestamp '2026-05-22 11:30:00');


-- ==== source: apps/reliability/server/sql/seed.sql ====
-- ============================================================
-- Agnostic Reliability seed
-- Reuses airline_hub.tails_health (already seeded)
-- Adds per-tail ATA-chapter defect rollup + alerts feed.
-- Re-runnable.
-- ============================================================

DROP TABLE IF EXISTS airline_hub.reliability_ata_chapters;
DROP TABLE IF EXISTS airline_hub.reliability_alerts;

CREATE TABLE airline_hub.reliability_ata_chapters (
  tail_no             TEXT,
  ata_chapter         TEXT,
  defects_30d         INT,
  severity            TEXT,
  last_reported_at    TIMESTAMP
  );

INSERT INTO airline_hub.reliability_ata_chapters VALUES
  ('G-ZZAA', 'ATA-32',  2, 'low',    timestamp '2026-05-18 08:00:00'),
  ('G-ZZAA', 'ATA-72',  1, 'low',    timestamp '2026-05-15 10:30:00'),
  ('G-ZZAB', 'ATA-29',  3, 'medium', timestamp '2026-05-19 09:30:00'),
  ('G-ZZAB', 'ATA-21',  1, 'low',    timestamp '2026-05-12 14:00:00'),
  ('G-ZZAC', 'ATA-21',  6, 'high',   timestamp '2026-05-21 14:00:00'),
  ('G-ZZAC', 'ATA-49',  2, 'medium', timestamp '2026-05-17 12:00:00'),
  ('G-ZZAD', 'ATA-49',  5, 'high',   timestamp '2026-05-19 11:15:00'),
  ('G-ZZAE', 'ATA-72',  2, 'low',    timestamp '2026-05-20 07:45:00'),
  ('G-ZZAF', 'ATA-32',  4, 'medium', timestamp '2026-05-19 16:20:00'),
  ('G-ZZAG', 'ATA-21',  7, 'high',   timestamp '2026-05-22 06:00:00'),
  ('G-ZZAH', 'ATA-29', 12, 'critical', timestamp '2026-05-22 08:30:00'),
  ('G-ZZAI', 'ATA-57',  3, 'medium', timestamp '2026-05-21 12:30:00'),
  ('G-ZZAJ', 'ATA-49',  2, 'low',    timestamp '2026-05-20 15:00:00');

CREATE TABLE airline_hub.reliability_alerts (
  alert_id    TEXT,
  tail_no     TEXT,
  severity    TEXT,
  title       TEXT,
  detail      TEXT,
  created_at  TIMESTAMP,
  dismissed   BOOLEAN
  );

INSERT INTO airline_hub.reliability_alerts VALUES
  ('ral_01', 'G-ZZAH', 'critical', 'AOG — ATA-29 recurrence',
    '4th hydraulics fault in 14 days. Aircraft out of service pending engineering review.',
    timestamp '2026-05-22 08:30:00', false),
  ('ral_02', 'G-ZZAG', 'warning',  'Health score below 65',
    'Reliability score 63.5 with 7 ATA-21 defects last 30d. Recommend deep inspection.',
    timestamp '2026-05-22 06:10:00', false),
  ('ral_03', 'G-ZZAC', 'warning',  'ATA-21 cluster',
    '6 air-conditioning defects in 30d, all on short-haul rotations. Trend up.',
    timestamp '2026-05-21 14:30:00', false),
  ('ral_04', 'G-ZZAD', 'info',     'Watch list',
    'Health score 69.2 — borderline. Continue normal ops with monitoring.',
    timestamp '2026-05-20 11:30:00', false);


-- ==== source: apps/crew/server/sql/seed.sql ====
-- ============================================================
-- Agnostic Crew Optimiser seed
-- airline_hub.crew_*
-- Fictional crew IDs (CR00xx). EASA FTL constants. Re-runnable.
-- ============================================================

DROP TABLE IF EXISTS airline_hub.crew_roster;
DROP TABLE IF EXISTS airline_hub.crew_pairings;
DROP TABLE IF EXISTS airline_hub.crew_alerts;

CREATE TABLE airline_hub.crew_roster (
  crew_id            TEXT,
  name               TEXT,
  role               TEXT,
  base               TEXT,
  status             TEXT,
  fatigue_score      INT,
  hours_30d          DOUBLE PRECISION,
  hours_28d          DOUBLE PRECISION
  );

INSERT INTO airline_hub.crew_roster VALUES
  ('CR0001', 'A. Carter',   'Captain',       'LGW', 'on_duty',     42, 88.5, 82.1),
  ('CR0002', 'B. Mendoza',  'First Officer', 'LGW', 'on_duty',     35, 72.0, 68.4),
  ('CR0003', 'C. Patel',    'Cabin Crew',    'LGW', 'standby',     22, 64.3, 60.1),
  ('CR0004', 'D. Russo',    'Captain',       'LTN', 'rest',        18, 56.0, 52.8),
  ('CR0005', 'E. Tanaka',   'First Officer', 'LTN', 'on_duty',     61, 92.0, 88.7),
  ('CR0006', 'F. Adler',    'Cabin Crew',    'LTN', 'on_duty',     54, 84.1, 79.3),
  ('CR0007', 'G. Singh',    'Captain',       'BRS', 'on_duty',     38, 76.2, 72.0),
  ('CR0008', 'H. Volkov',   'First Officer', 'BRS', 'rest',        12, 48.0, 45.6),
  ('CR0009', 'I. Okafor',   'Cabin Crew',    'EDI', 'on_duty',     58, 90.3, 86.4),
  ('CR0010', 'J. Lindberg', 'Captain',       'EDI', 'standby',     28, 70.8, 66.2),
  ('CR0011', 'K. Müller',   'First Officer', 'MAN', 'on_duty',     45, 80.5, 76.0),
  ('CR0012', 'L. Romano',   'Cabin Crew',    'MAN', 'on_duty',     82, 94.7, 90.5);

CREATE TABLE airline_hub.crew_pairings (
  pairing_id      TEXT,
  rotation        TEXT,
  captain_id      TEXT,
  fo_id           TEXT,
  cabin_lead_id   TEXT,
  start_at        TIMESTAMP,
  end_at          TIMESTAMP,
  fatigue_max     INT,
  illegal         BOOLEAN
  );

INSERT INTO airline_hub.crew_pairings VALUES
  ('p_001', 'LGW-AMS-LGW',     'CR0001', 'CR0002', 'CR0003', timestamp '2026-05-22 06:00:00', timestamp '2026-05-22 12:30:00', 42, false),
  ('p_002', 'LTN-BCN-LTN',     'CR0004', 'CR0005', 'CR0006', timestamp '2026-05-22 07:00:00', timestamp '2026-05-22 14:00:00', 61, false),
  ('p_003', 'BRS-ALC-BRS',     'CR0007', 'CR0008', NULL,     timestamp '2026-05-22 08:00:00', timestamp '2026-05-22 16:30:00', 38, false),
  ('p_004', 'EDI-MAD-EDI',     'CR0010', NULL,     'CR0009', timestamp '2026-05-22 09:00:00', timestamp '2026-05-22 17:30:00', 58, true),
  ('p_005', 'MAN-FCO-MAN',     'CR0001', 'CR0011', 'CR0012', timestamp '2026-05-22 10:00:00', timestamp '2026-05-22 19:00:00', 82, true);

CREATE TABLE airline_hub.crew_alerts (
  alert_id     TEXT,
  crew_id      TEXT,
  severity     TEXT,
  title        TEXT,
  detail       TEXT,
  created_at   TIMESTAMP,
  dismissed    BOOLEAN
  );

INSERT INTO airline_hub.crew_alerts VALUES
  ('cal_01', 'CR0012', 'critical', 'Fatigue ceiling',
    'Score 82 with 94.7h flown last 30d — at EASA FTL ceiling. Block early-start pairings.',
    timestamp '2026-05-22 08:00:00', false),
  ('cal_02', 'CR0005', 'warning',  'Fatigue rising',
    'Score 61, hours_30d 92.0. Recommend swap to standby for next rotation.',
    timestamp '2026-05-22 09:15:00', false),
  ('cal_03', NULL,     'warning',  'Pairing p_004 illegal',
    'EDI-MAD-EDI rotation missing First Officer. Cannot operate without legal pairing.',
    timestamp '2026-05-22 07:30:00', false),
  ('cal_04', NULL,     'warning',  'Pairing p_005 over-cap',
    'MAN-FCO-MAN rotation has cabin lead at fatigue 82. EASA breach risk.',
    timestamp '2026-05-22 09:45:00', false);
`;

export const EXTENSIONS_SQL = String.raw`-- ============================================================================
-- Tables ADDED for the Vercel demo (not in the original Databricks workspace).
-- ============================================================================

-- In the real workspace the flight -> tail link lives in the ops schedule feed.
-- The original seeds never joined flights to tails, so the agent could not answer
-- "which flights are at risk from AOG tails?". This small mapping closes that gap.
CREATE TABLE airline_hub.flight_tail_assignments (
  flight_no TEXT PRIMARY KEY,
  tail_no   TEXT,
  base      TEXT
);
INSERT INTO airline_hub.flight_tail_assignments VALUES
  ('ZZ100','G-ZZAA','LGW'), ('ZZ101','G-ZZAB','LTN'), ('ZZ102','G-ZZAC','BRS'),
  ('ZZ103','G-ZZAI','EDI'), ('ZZ123','G-ZZAH','LGW'), ('ZZ104','G-ZZAE','MAN'),
  ('ZZ456','G-ZZAF','LTN'), ('ZZ501','G-ZZAG','BRS'), ('ZZ108','G-ZZAJ','LGW'),
  ('ZZ789','G-ZZAD','BRS'), ('ZZ210','G-ZZAH','LGW'), ('ZZ114','G-ZZAA','LGW');

-- The ONLY table the Vercel service principal may write to. Approved recovery
-- plans land here (written by the durable workflow after human approval) so the
-- data team's pipelines on Databricks stay the system of record for decisions.
CREATE TABLE airline_hub.recovery_plans (
  plan_id        TEXT PRIMARY KEY,      -- = workflow run id, makes write-back idempotent
  disruption_id  TEXT,
  flight_no      TEXT,
  summary        TEXT,
  actions_json   TEXT,
  est_cost_gbp   DOUBLE PRECISION,
  approved_by    TEXT,
  approved_at    TIMESTAMP,
  model_used     TEXT
);
`;

export const MARGINS_SQL = String.raw`-- ============================================================================
-- Route margin actuals vs budget, behind the Revenue API (/api/v1/revenue/*).
-- Added for the Morning Margin Review pilot. Synthetic figures from the project
-- brief scenario (November: LGW-AMS 12% vs 16% budget, LGW-CDG 13% vs 15%).
-- Idempotent: runs on every cold start, so an already-seeded database picks it up.
-- Business definition (owned by the airline's revenue team, not by Vercel):
--   margin % = (route revenue - fully allocated route cost) / route revenue
-- ============================================================================
CREATE TABLE IF NOT EXISTS airline_hub.rms_route_margins (
  route              TEXT,
  period             TEXT,               -- YYYY-MM
  actual_margin_pct  DOUBLE PRECISION,
  budget_margin_pct  DOUBLE PRECISION,
  revenue_gbp_k      DOUBLE PRECISION,
  PRIMARY KEY (route, period)
);
INSERT INTO airline_hub.rms_route_margins VALUES
  ('LGW-AMS','2026-11',12,16,1840), ('LGW-CDG','2026-11',13,15,1520), ('LGW-MAD','2026-11',17,16,1690),
  ('LTN-BCN','2026-11',18,17,1410), ('BRS-ALC','2026-11',15,14,1180), ('EDI-MAD','2026-11',14,14,980),
  ('MAN-FCO','2026-11',11,10,1260), ('LGW-IBZ','2026-11',9,8,640),
  ('LGW-AMS','2026-10',15,16,1910), ('LGW-CDG','2026-10',16,15,1580), ('LGW-MAD','2026-10',17,16,1720),
  ('LTN-BCN','2026-10',16,17,1490), ('BRS-ALC','2026-10',16,14,1260), ('EDI-MAD','2026-10',14,14,1010),
  ('MAN-FCO','2026-10',12,10,1300), ('LGW-IBZ','2026-10',13,12,920)
ON CONFLICT (route, period) DO NOTHING;
`;
