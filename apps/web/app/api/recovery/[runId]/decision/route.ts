import { approvalHook, approvalToken } from "@/workflows/recovery";

/**
 * Resumes the paused workflow with the controller's decision.
 * A hook token routes a payload; it does not authorise the sender, so we check
 * an approver PIN here (demo stand-in for SSO + an "ops-controller" role claim).
 */
export async function POST(req: Request, ctx: { params: Promise<{ runId: string }> }) {
  const { runId } = await ctx.params;
  const { approved, approver, comment, pin } = await req.json();
  if (pin !== (process.env.APPROVER_PIN ?? "2468")) return Response.json({ error: "Approver PIN rejected" }, { status: 403 });
  try {
    await approvalHook.resume(approvalToken(runId), { approved: !!approved, approver: String(approver ?? ""), comment });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 409 });
  }
}
