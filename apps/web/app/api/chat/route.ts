import { ToolLoopAgent, createAgentUIStreamResponse, isStepCount, type UIMessage } from "ai";
import { copilotTools, COPILOT_INSTRUCTIONS } from "@/lib/tools";
import { DEFAULT_MODEL, fallbacksFor, gatewayTags, isAllowedModel } from "@/lib/models";
import { readGateway, type StepTrace, type TurnMetadata } from "@/lib/run-metrics";

// Fluid Compute: this function spends most of its life waiting on the model and
// the warehouse. Active-CPU pricing means that idle wait is not billed as compute,
// and one instance serves many concurrent chats.
export const maxDuration = 60;

export async function POST(req: Request) {
  const { messages, model } = (await req.json()) as { messages: UIMessage[]; model?: string };

  // Cheap guardrails for a public demo: bound the input we pay to send.
  if (!Array.isArray(messages) || messages.length > 30) return new Response("Too many messages", { status: 400 });
  const primary = isAllowedModel(model) ? model : DEFAULT_MODEL;

  const agent = new ToolLoopAgent({
    model: primary, // plain "creator/model" string => routed through AI Gateway
    instructions: COPILOT_INSTRUCTIONS,
    tools: copilotTools,
    stopWhen: isStepCount(8), // hard cap on tool-loop iterations = hard cap on cost per turn
    maxOutputTokens: 4000, // per step; leaves room for reasoning tokens on reasoning-model fallbacks
    providerOptions: {
      gateway: { models: fallbacksFor(primary), tags: gatewayTags("copilot") },
    },
  });

  const meta: TurnMetadata = { requestedModel: primary, steps: [] };
  const started = Date.now();
  let stepStarted = started;
  let stepTools: string[] = [];

  return createAgentUIStreamResponse({
    agent,
    uiMessages: messages,
    messageMetadata: ({ part }) => {
      switch (part.type) {
        case "start-step":
          stepStarted = Date.now();
          stepTools = [];
          return undefined;
        case "tool-call":
          stepTools.push(part.toolName);
          return undefined;
        case "finish-step": {
          const gw = readGateway(part.providerMetadata);
          const { served, ...gwRest } = gw;
          const step: StepTrace = {
            model: served ?? part.response.modelId,
            inputTokens: part.usage.inputTokens ?? 0,
            outputTokens: part.usage.outputTokens ?? 0,
            ms: Date.now() - stepStarted,
            tools: stepTools,
            ...gwRest,
          };
          meta.steps.push(step);
          stepTools = [];
          return { ...meta };
        }
        case "finish": {
          const costs = meta.steps.map((s) => s.costUsd).filter((c): c is number => c !== undefined);
          return { ...meta, totalMs: Date.now() - started, totalCostUsd: costs.length ? costs.reduce((a, b) => a + b, 0) : undefined };
        }
        default:
          return undefined;
      }
    },
    onError: (e) => (e instanceof Error ? e.message : "The copilot hit an error."),
  });
}
