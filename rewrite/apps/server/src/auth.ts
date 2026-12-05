import { createRemoteJWKSet, jwtVerify } from "jose";

// Sign-in is Supabase Auth. The client sends its access token as a bearer token;
// we verify it against the project's public signing keys (JWKS), no secret needed.
const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
if (!supabaseUrl) throw new Error("SUPABASE_URL is not set");

const issuer = `${supabaseUrl}/auth/v1`;
const jwks = createRemoteJWKSet(new URL(process.env.SUPABASE_JWKS_URL ?? `${issuer}/.well-known/jwks.json`));

export type AuthUser = { id: string; email?: string };

export async function requireUser(req: Request): Promise<AuthUser | null> {
  const header = req.headers.get("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: "authenticated" });
    if (!payload.sub) return null;
    return { id: payload.sub, email: typeof payload.email === "string" ? payload.email : undefined };
  } catch {
    return null;
  }
}
