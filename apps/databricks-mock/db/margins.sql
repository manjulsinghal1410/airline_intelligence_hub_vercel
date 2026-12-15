-- ============================================================================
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
