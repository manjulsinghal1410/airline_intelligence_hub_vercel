import { isAdmin } from "@/lib/auth";
import { resetDb } from "@/lib/db";

export async function POST(req: Request) {
  if (!isAdmin(req)) return Response.json({ error: "forbidden" }, { status: 403 });
  await resetDb();
  return Response.json({ ok: true });
}
