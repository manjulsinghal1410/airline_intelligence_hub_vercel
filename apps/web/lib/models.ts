/**
 * Model routing policy, in one place. The application code never names a
 * provider SDK: every call goes through AI Gateway with a "creator/model" string,
 * so switching or adding a model is a config change, not a code change.
 */
export const MODELS = [
  { id: "anthropic/claude-sonnet-5.5", label: "Claude Sonnet 5.5 (default)" },
  { id: "openai/gpt-5.4-mini", label: "GPT-5.4 mini" },
  { id: "google/gemini-3.5-flash", label: "Gemini 3.5 Flash" },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];
export const DEFAULT_MODEL: ModelId = "anthropic/claude-sonnet-5.5";

export function isAllowedModel(id: unknown): id is ModelId {
  return MODELS.some((m) => m.id === id);
}

/**
 * Failover chain handed to AI Gateway (providerOptions.gateway.models). If every
 * provider for the primary model fails, the gateway tries these in order, inside
 * the same request: no retry loop in our code, no second SDK. Cross-vendor on
 * purpose: an Anthropic-wide incident should not take the copilot down.
 */
export function fallbacksFor(primary: ModelId): string[] {
  return MODELS.map((m) => m.id).filter((id) => id !== primary);
}

/** Tags show up in AI Gateway usage + spend reports, so Finance can split cost by feature. */
export const gatewayTags = (feature: "copilot" | "recovery-workflow" | "eval") => ["app:zz-ops-hub", `feature:${feature}`];
