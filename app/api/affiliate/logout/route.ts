import { env } from "cloudflare:workers";
import { clearSessionCookie, getSessionToken, hashSessionToken } from "../../../../lib/portal-auth";

export async function POST(request: Request) {
  const token = getSessionToken(request);
  if (token && env.DB) {
    const tokenHash = await hashSessionToken(token);
    await env.DB.prepare("DELETE FROM affiliate_sessions WHERE token_hash = ?").bind(tokenHash).run();
  }
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(), "Cache-Control": "no-store" } });
}
