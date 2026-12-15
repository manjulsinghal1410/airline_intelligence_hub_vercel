import { verifyBearer } from "@/lib/auth";
import { executeStatement, type StatementRequest } from "@/lib/statements";

export async function POST(req: Request) {
  const principal = verifyBearer(req.headers.get("authorization"));
  if (!principal) {
    return Response.json({ error_code: "UNAUTHENTICATED", message: "Invalid or expired bearer token." }, { status: 401 });
  }
  const body = (await req.json()) as StatementRequest;
  const { status, body: out } = await executeStatement(body, req.headers.get("x-mock-fail-once"));
  console.log(JSON.stringify({ evt: "statement", sub: principal.sub, status, sql: body.statement.slice(0, 120) }));
  return Response.json(out, { status });
}
