import { env } from "cloudflare:workers";
import { createSessionToken, hashSessionToken, isValidReferralCode, sessionCookie, sessionExpiresAt, verifyAccessCode } from "../../../../lib/portal-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!env.DB) return Response.json({ error: "The portal database is not connected yet." }, { status: 503 });
  let body: { loginId?: unknown; password?: unknown; referralCode?: unknown; accessCode?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Enter your login ID and password." }, { status: 400 }); }
  const loginId = typeof body.loginId === "string" ? body.loginId.trim().toLowerCase() :
    typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase() : "";
  const password = typeof body.password === "string" ? body.password : typeof body.accessCode === "string" ? body.accessCode : "";
  if (loginId.length < 2 || loginId.length > 120 || password.length < 8 || password.length > 100) {
    return Response.json({ error: "The login ID or password is not correct." }, { status: 401 });
  }

  let affiliate: { id: number; referralCode: string; accessHash: string } | null;
  try {
    affiliate = loginId.includes("@")
      ? await env.DB.prepare("SELECT id, referral_code AS referralCode, access_hash AS accessHash FROM affiliates WHERE LOWER(email) = ? AND active = 1 LIMIT 1")
        .bind(loginId).first<{ id: number; referralCode: string; accessHash: string }>()
      : isValidReferralCode(loginId)
        ? await env.DB.prepare("SELECT id, referral_code AS referralCode, access_hash AS accessHash FROM affiliates WHERE referral_code = ? AND active = 1 LIMIT 1")
          .bind(loginId).first<{ id: number; referralCode: string; accessHash: string }>()
        : null;
  } catch (error) {
    console.error("Affiliate account lookup failed", error);
    return Response.json({ error: "Sign-in is temporarily unavailable. Please try again shortly.", code: "account_lookup" }, { status: 503 });
  }
  if (!affiliate) return Response.json({ error: "The login ID or password is not correct." }, { status: 401 });

  const bucket = Math.floor(Date.now() / (15 * 60 * 1000));
  let attempts: { attempts: number } | null;
  try {
    attempts = await env.DB.prepare("SELECT attempts FROM affiliate_login_attempts WHERE referral_code = ? AND bucket = ?")
      .bind(affiliate.referralCode, bucket).first<{ attempts: number }>();
  } catch (error) {
    console.error("Affiliate login attempt lookup failed", error);
    return Response.json({ error: "Sign-in is temporarily unavailable.", code: "attempt_read", sqlState: (error as { code?: string })?.code ?? null }, { status: 503 });
  }
  if ((attempts?.attempts ?? 0) >= 10) return Response.json({ error: "Too many attempts. Please wait 15 minutes before trying again." }, { status: 429 });
  try {
    await env.DB.prepare(`INSERT INTO affiliate_login_attempts (referral_code, bucket, attempts) VALUES (?, ?, 1)
      ON CONFLICT(referral_code, bucket) DO UPDATE SET attempts = attempts + 1`).bind(affiliate.referralCode, bucket).run();
  } catch (error) {
    console.error("Affiliate login attempt recording failed", error);
    return Response.json({ error: "Sign-in is temporarily unavailable.", code: "attempt_write", sqlState: (error as { code?: string })?.code ?? null }, { status: 503 });
  }

  let passwordMatches = false;
  try { passwordMatches = await verifyAccessCode(password, affiliate.accessHash); }
  catch (error) {
    console.error("Affiliate password verification failed", error);
    return Response.json({ error: "Sign-in is temporarily unavailable. Please try again shortly.", code: "password_check" }, { status: 503 });
  }
  if (!passwordMatches) {
    return Response.json({ error: "The login ID or password is not correct." }, { status: 401 });
  }

  const token = createSessionToken();
  const tokenHash = await hashSessionToken(token);
  const createdAt = new Date().toISOString();
  try {
    await env.DB.prepare("INSERT INTO affiliate_sessions (token_hash, affiliate_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
      .bind(tokenHash, affiliate.id, sessionExpiresAt(), createdAt).run();
  } catch (error) {
    console.error("Affiliate session creation failed", error);
    return Response.json({ error: "Sign-in is temporarily unavailable. Please try again shortly.", code: "session_create" }, { status: 503 });
  }
  return Response.json({ ok: true }, { headers: { "Set-Cookie": sessionCookie(token), "Cache-Control": "no-store" } });
}
