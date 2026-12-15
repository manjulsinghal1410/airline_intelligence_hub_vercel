import { checkClientCredentials, issueToken, TOKEN_TTL_S } from "@/lib/auth";

// Databricks OAuth M2M token endpoint shape. Accepts client credentials either in
// HTTP Basic auth (what the Databricks SDKs send) or in the form body.
export async function POST(req: Request) {
  const form = new URLSearchParams(await req.text());
  let id = form.get("client_id"), secret = form.get("client_secret");
  const basic = req.headers.get("authorization");
  if (basic?.startsWith("Basic ")) {
    [id, secret] = Buffer.from(basic.slice(6), "base64").toString().split(":");
  }
  if (form.get("grant_type") !== "client_credentials" || !checkClientCredentials(id, secret)) {
    return Response.json({ error: "invalid_client" }, { status: 401 });
  }
  return Response.json({ access_token: issueToken(id!), token_type: "Bearer", expires_in: TOKEN_TTL_S, scope: "all-apis" });
}
