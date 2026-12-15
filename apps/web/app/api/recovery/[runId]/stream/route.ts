import { getRun } from "workflow/api";

// Replays the run's event stream from the start (so a refresh, or opening the run
// on another device, shows full history) as newline-delimited JSON.
export async function GET(_req: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  const run = getRun(runId);
  const readable = run.getReadable({ startIndex: 0 });
  const enc = new TextEncoder();
  const body = readable.pipeThrough(
    new TransformStream<unknown, Uint8Array>({ transform: (ev, c) => c.enqueue(enc.encode(JSON.stringify(ev) + "\n")) })
  );
  return new Response(body, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
