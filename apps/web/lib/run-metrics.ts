/**
 * Per-turn trace that rides along with each assistant message (AI SDK message
 * metadata). Gives the controller, and Finance, what each answer cost and where
 * the time went, without a separate tracing product for the demo. In production
 * the same numbers are in AI Gateway's request logs, grouped by our tags.
 */
export type StepTrace = {
  model: string;            // model that actually answered (after any gateway failover)
  provider?: string;        // provider the gateway routed to
  attempts?: { model: string; success: boolean; error?: string }[];
  inputTokens: number;
  outputTokens: number;
  costUsd?: number;
  ms: number;
  tools: string[];
};
export type TurnMetadata = { requestedModel: string; steps: StepTrace[]; totalMs?: number; totalCostUsd?: number };

// Gateway metadata is loosely typed JSON; read it defensively.
export function readGateway(meta: unknown): Pick<StepTrace, "provider" | "costUsd" | "attempts"> & { served?: string } {
  const g = (meta as { gateway?: Record<string, unknown> } | undefined)?.gateway;
  if (!g) return {};
  const routing = g.routing as { finalProvider?: string; resolvedProvider?: string; canonicalSlug?: string; modelAttempts?: unknown } | undefined;
  // modelAttempts sits under routing in current gateway responses; older ones had it top-level.
  const attempts = ((g.modelAttempts ?? routing?.modelAttempts) as { canonicalSlug: string; success: boolean; providerAttempts?: { error?: string }[] }[] | undefined)?.map((a) => ({
    model: a.canonicalSlug,
    success: a.success,
    error: a.providerAttempts?.find((p) => p.error)?.error ?? (a.success ? undefined : "unavailable on this plan"),
  }));
  const cost = Number(g.cost ?? g.marketCost);
  // The response modelId echoes the requested model; the successful gateway attempt is the one that served.
  const served = attempts?.filter((a) => a.success).at(-1)?.model ?? routing?.canonicalSlug;
  return { served, provider: routing?.finalProvider ?? routing?.resolvedProvider, costUsd: Number.isFinite(cost) ? cost : undefined, attempts };
}
