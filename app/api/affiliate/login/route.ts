import { env } from "cloudflare:workers";
import { createSessionToken, hashSessionToken, isValidReferralCode, sessionCookie, sessionExpiresAt, verifyAccessCode } from "../../../../lib/portal-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!env.DB) return Response.json({ error: "The portal database is not connected yet." }, { status: 503 });
  let body: { referralCode?: unknown; accessCode?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Enter your affiliate code and access code." }, { status: 400 }); }
  const referralCode = typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase() : "";
  const accessCode = typeof body.accessCode === "string" ? body.accessCode : "";
  if (!isValidReferralCode(referralCode) || accessCode.length < 8 || accessCode.length > 100) {
    return Response.json({ error: "The affiliate code or access code is not correct." }, { status: 401 });
  }

  const bucket = Math.floor(Date.now() / (15 * 60 * 1000));
  const attempts = await env.DB.prepare("SELECT attempts FROM affiliate_login_attempts WHERE referral_code = ? AND bucket = ?")
    .bind(referralCode, bucket).first<{ attempts: number }>();
  if ((attempts?.attempts ?? 0) >= 10) return Response.json({ error: "Too many attempts. Please wait 15 minutes before trying again." }, { status: 429 });
  await env.DB.prepare(`INSERT INTO affiliate_login_attempts (referral_code, bucket, attempts) VALUES (?, ?, 1)
    ON CONFLICT(referral_code, bucket) DO UPDATE SET attempts = attempts + 1`).bind(referralCode, bucket).run();

  const affiliate = await env.DB.prepare("SELECT id, access_hash AS accessHash FROM affiliates WHERE referral_code = ? AND active = 1 LIMIT 1")
    .bind(referralCode).first<{ id: number; accessHash: string }>();
  if (!affiliate || !(await verifyAccessCode(accessCode, affiliate.accessHash))) {
    return Response.json({ error: "The affiliate code or access code is not correct." }, { status: 401 });
  }

  const token = createSessionToken();
  const tokenHash = await hashSessionToken(token);
  const createdAt = new Date().toISOString();
  await env.DB.prepare("INSERT INTO affiliate_sessions (token_hash, affiliate_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(tokenHash, affiliate.id, sessionExpiresAt(), createdAt).run();
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(token), "Cache-Control": "no-store" } });
}
