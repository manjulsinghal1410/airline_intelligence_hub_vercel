import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Mimics Databricks OAuth machine-to-machine (M2M) auth for a service principal:
 *   POST /oidc/v1/token  grant_type=client_credentials  scope=all-apis
 * The Vercel app holds a client id/secret (Vercel env vars, encrypted), exchanges
 * them for a short-lived bearer token, and sends that token on every Statement API
 * call. No long-lived PAT crosses the boundary.
 */
const SECRET = process.env.MOCK_SIGNING_SECRET ?? "dev-signing-secret";
export const CLIENT_ID = process.env.MOCK_SP_CLIENT_ID ?? "vercel-hub-sp";
const CLIENT_SECRET = process.env.MOCK_SP_CLIENT_SECRET ?? "dev-sp-secret";
export const TOKEN_TTL_S = 3600;

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (payload: string) => createHmac("sha256", SECRET).update(payload).digest("base64url");

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a), bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function checkClientCredentials(id: string | null, secret: string | null) {
  return !!id && !!secret && safeEqual(id, CLIENT_ID) && safeEqual(secret, CLIENT_SECRET);
}

export function issueToken(sub: string) {
  const payload = b64(JSON.stringify({ sub, scope: "all-apis", exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_S }));
  return `${payload}.${sign(payload)}`;
}

export function verifyBearer(header: string | null): { sub: string } | null {
  if (!header?.startsWith("Bearer ")) return null;
  const [payload, sig] = header.slice(7).split(".");
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null;
  const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
  if (claims.exp < Date.now() / 1000) return null;
  return { sub: claims.sub };
}

export function isAdmin(req: Request) {
  const t = req.headers.get("x-admin-token");
  return !!t && safeEqual(t, process.env.MOCK_ADMIN_TOKEN ?? "dev-admin-token");
}
