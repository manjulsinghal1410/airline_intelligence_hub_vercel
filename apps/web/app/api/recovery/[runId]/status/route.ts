import { getRun } from "workflow/api";

// Run status for the UI when the event stream ends without a "done" event
// (e.g. a step exhausted its retries and the run failed).
export async function GET(_req: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  const run = getRun(runId);
  const status = await run.status;
  return Response.json({ status }, { headers: { "cache-control": "no-store" } });
}
