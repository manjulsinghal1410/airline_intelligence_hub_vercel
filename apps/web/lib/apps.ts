// The four connected apps, carried over from the original Hub catalog
// (apps/hub/static/app.js APPS). Same names, blurbs, headline metrics and
// "Try asking" prompts. What changed: the samples now go to the Supervisor Agent
// on Vercel (/agent?q=...), and each app page shows live, cached rows from the
// app's own Unity Catalog tables instead of an "Open App" link only.

export type AppId = "rms" | "reliability" | "crew" | "disruption";
export type HubApp = {
  id: AppId; label: string; mono: string; type: string; accent: string; blurb: string;
  metrics: { label: string; value: string; tone: "success" | "warning" | "error" }[];
  samples: string[];
};

export const APPS: Record<AppId, HubApp> = {
  rms: {
    id: "rms", label: "Revenue Management", mono: "RM", type: "Databricks App", accent: "var(--brand-primary)",
    blurb: "Real-time demand forecasting and dynamic seat pricing. Models trained on booking curves, competitor signals and macro demand.",
    metrics: [
      { label: "Revenue / Seat", value: "+5.2%", tone: "success" },
      { label: "Forecast MAPE", value: "7.4%", tone: "success" },
      { label: "Override Rate", value: "14%", tone: "success" },
    ],
    samples: [
      "Which routes have pending price recommendations, and what revenue impact does RMS expect?",
      "ZZ123 LGW-AMS is cancelled. What is the revenue at stake on that route and what does RMS recommend?",
      "Which routes are under-priced given today's disruption-driven demand?",
    ],
  },
  reliability: {
    id: "reliability", label: "Fleet Reliability", mono: "FH", type: "Databricks App", accent: "#00C853",
    blurb: "0–100 Reliability Health Score per tail number. Weighted temporal decay model: recent events count 3× more than events 30+ days old.",
    metrics: [
      { label: "Fleet Avg Health", value: "78.5%", tone: "success" },
      { label: "Tails ≤ 70", value: "6", tone: "warning" },
      { label: "Tails ≤ 50", value: "1", tone: "error" },
    ],
    samples: [
      "Which aircraft scored below 70 and what's driving it?",
      "Which flights today are at risk because of AOG or watch-list aircraft, and do we have standby crew at those bases?",
      "Compare reliability of the A320neo and A319 fleets.",
    ],
  },
  crew: {
    id: "crew", label: "Crew Optimiser", mono: "CR", type: "Databricks App", accent: "#4FC3F7",
    blurb: "AI-powered crew scheduling on EASA FTL + company policy. Prevents illegal or high-fatigue pairings before disruptions cascade.",
    metrics: [
      { label: "Optimisation Index", value: "+18%", tone: "success" },
      { label: "Standby Util.", value: "67%", tone: "success" },
      { label: "Illegal / 1k", value: "3", tone: "success" },
    ],
    samples: [
      "Which LGW standby crew are available without breaking minimum rest rules?",
      "Is pairing p_004 legal? If not, who could fix it from standby?",
      "Which crew have a fatigue score of 80 or more?",
    ],
  },
  disruption: {
    id: "disruption", label: "Disruption Engine", mono: "DE", type: "Databricks App", accent: "#FF3B30",
    blurb: "Real-time decision support for Ops Control. Task cards for every disruption, and a durable recovery run that drafts options and waits for a controller to approve.",
    metrics: [
      { label: "Active Disruptions", value: "7", tone: "warning" },
      { label: "Avg TTR", value: "7.3 min", tone: "success" },
      { label: "Voice Parse", value: "94%", tone: "success" },
    ],
    samples: [
      "ZZ123 is cancelled. How many passengers are affected and what are the recovery options?",
      "Give me the cost so far of open disruptions and which ones will likely trigger UK261 compensation.",
      "Which open disruptions are high priority right now?",
    ],
  },
};

/** Supervisor Agent cross-domain prompts from the original Home page. */
export const CROSS_DOMAIN = [
  "Should I rebook ZZ456 passengers given current reliability?",
  "What's the optimal standby deployment if LGW closes for 3 hours?",
  "Which routes are under-priced given today's disruption-driven demand?",
  "Show me today's full operational risk picture for LGW.",
];

export const askHref = (q: string) => `/agent?q=${encodeURIComponent(q)}`;
