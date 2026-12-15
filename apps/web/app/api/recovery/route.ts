import { start } from "workflow/api";
import { disruptionRecovery } from "@/workflows/recovery";

// Starts a durable run and returns immediately. The run continues on its own
// (queue-driven), independent of this request and of the browser tab.
export async function POST(req: Request) {
  const { disruptionId, injectFault } = (await req.json()) as { disruptionId?: string; injectFault?: boolean };
  if (!disruptionId || !/^d_zz\d+$/.test(disruptionId)) return Response.json({ error: "bad disruptionId" }, { status: 400 });
  const run = await start(disruptionRecovery, [{ disruptionId, injectFault: !!injectFault }]);
  return Response.json({ runId: run.runId });
}
