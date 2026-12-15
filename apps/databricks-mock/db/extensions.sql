-- ============================================================================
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
