import { env } from "@/lib/server-env";
import { getChatGPTUser } from "../../chatgpt-auth";
import { createAccessCode, hashAccessCode, isValidReferralCode, verifyAccessCode } from "../../../lib/portal-auth";
import { clearNetlifyAdminCookie, isNetlifyAdminSession } from "../../../lib/netlify-admin-auth";
import { getAdminLoginConfig } from "../../../lib/admin-login-config";

export const dynamic = "force-dynamic";

async function adminUser(request: Request) {
  const config = await getAdminLoginConfig(env.DB, env.ADMIN_EMAIL, env.ADMIN_ACCESS_CODE);
  if (config) {
    return await isNetlifyAdminSession(request.headers, config.signingSecret)
      ? {
      userId: "netlify-admin",
      displayName: "Seed Garden Admin",
      email: config.email ?? "admin@seed-garden.local",
      fullName: "Seed Garden Admin",
      }
      : null;
  }
  const user = await getChatGPTUser();
  if (!user || !env.ADMIN_EMAIL || user.email.toLowerCase() !== env.ADMIN_EMAIL.toLowerCase()) return null;
  return user;
}

export async function GET(request: Request) {
  if (!env.DB) return Response.json({ error: "The portal database is not connected yet." }, { status: 503 });
  if (!(await adminUser(request))) return Response.json({ error: "Admin access is required." }, { status: 403 });

  const [affiliateResult, paymentResult, settingResult] = await Promise.all([
    env.DB.prepare("SELECT id, name, email, referral_code AS referralCode, active FROM affiliates ORDER BY created_at DESC")
      .all<{ id: number; name: string; email: string | null; referralCode: string; active: number }>(),
    env.DB.prepare(`SELECT p.message_id AS messageId, p.supporter_name AS supporterName, p.amount, p.currency,
      p.event_time AS eventTime, p.referral_code AS referralCode, a.name AS affiliateName, p.status,
      p.transaction_type AS transactionType FROM payments p LEFT JOIN affiliates a ON a.id = p.affiliate_id
      ORDER BY p.event_time DESC LIMIT 50`).all<{
        messageId: string; supporterName: string; amount: number; currency: string; eventTime: string;
        referralCode: string | null; affiliateName: string | null; status: "confirmed" | "unverified" | "excluded"; transactionType: string;
      }>(),
    env.DB.prepare("SELECT value FROM portal_settings WHERE key = 'kofi_url' LIMIT 1").first<{ value: string }>(),
  ]);

  const affiliates = [];
  for (const affiliate of affiliateResult.results ?? []) {
    const [clicks, payments] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS count FROM click_events WHERE affiliate_id = ?").bind(affiliate.id).first<{ count: number }>(),
      env.DB.prepare("SELECT currency, SUM(amount) AS amount, COUNT(*) AS count FROM payments WHERE affiliate_id = ? AND status = 'confirmed' GROUP BY currency")
        .bind(affiliate.id).all<{ currency: string; amount: number; count: number }>(),
    ]);
    affiliates.push({
      ...affiliate,
      active: Boolean(affiliate.active),
      clicks: Number(clicks?.count ?? 0),
      payments: (payments.results ?? []).reduce((sum, item) => sum + Number(item.count), 0),
      totals: (payments.results ?? []).map((item) => ({ currency: item.currency, amount: Number(item.amount ?? 0) })),
    });
  }

  return Response.json({ affiliates, payments: paymentResult.results ?? [], kofiUrl: settingResult?.value ?? "" }, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: Request) {
  if (!env.DB) return Response.json({ error: "The portal database is not connected yet." }, { status: 503 });
  const user = await adminUser(request);
  if (!user) return Response.json({ error: "Admin access is required." }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin !== new URL(request.url).origin) return Response.json({ error: "Cross-site admin requests are not allowed." }, { status: 403 });

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return Response.json({ error: "Invalid request." }, { status: 400 }); }
  const now = new Date().toISOString();
  const action = body.action;

  if (action === "changeAdminPassword") {
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    if (newPassword.length < 7 || newPassword.length > 100) {
      return Response.json({ error: "The new password must be between 7 and 100 characters." }, { status: 400 });
    }
    const config = await getAdminLoginConfig(env.DB, env.ADMIN_EMAIL, env.ADMIN_ACCESS_CODE);
    if (!config?.passwordHash || !(await verifyAccessCode(currentPassword, config.passwordHash))) {
      return Response.json({ error: "The current admin password is not correct." }, { status: 403 });
    }
    const newHash = await hashAccessCode(newPassword);
    await env.DB.prepare("UPDATE portal_settings SET value = ?, updated_at = ? WHERE key = 'admin_access_hash'")
      .bind(newHash, now).run();
    await audit(user.email, "admin_password_changed", null, null);
    return Response.json({ message: "Admin password updated. Sign in again." }, {
      headers: { "Set-Cookie": clearNetlifyAdminCookie(), "Cache-Control": "no-store" },
    });
  }

  if (action === "createAffiliate") {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const referralCode = typeof body.referralCode === "string" ? body.referralCode.trim().toUpperCase() : "";
    if (name.length < 2 || name.length > 80 || !isValidReferralCode(referralCode)) {
      return Response.json({ error: "Add a name and choose a referral code from S1 to S6." }, { status: 400 });
    }
    const accessCode = createAccessCode();
    const accessHash = await hashAccessCode(accessCode);
    try {
      const existing = await env.DB.prepare("SELECT id, name, active FROM affiliates WHERE referral_code = ? LIMIT 1")
        .bind(referralCode).first<{ id: number; name: string; active: number }>();
      if (existing) {
        if (existing.active || !existing.name.startsWith("Vacant —")) {
          return Response.json({ error: "That referral code is already in use. Choose another one." }, { status: 409 });
        }
        await env.DB.prepare("UPDATE affiliates SET name = ?, access_hash = ?, active = 1 WHERE id = ?")
          .bind(name, accessHash, existing.id).run();
        await audit(user.email, "affiliate_assigned", String(existing.id), { referralCode });
        return Response.json({ message: `${name} was assigned. Copy their access code now.`, accessCode });
      }
      const inserted = await env.DB.prepare("INSERT INTO affiliates (name, referral_code, access_hash, active, created_at) VALUES (?, ?, ?, 1, ?) RETURNING id")
        .bind(name, referralCode, accessHash, now).first<{ id: number }>();
      await audit(user.email, "affiliate_created", String(inserted?.id ?? ""), { referralCode });
      return Response.json({ message: `${name} was added. Copy their access code now.`, accessCode });
    } catch {
      return Response.json({ error: "That referral code is already in use. Choose another one." }, { status: 409 });
    }
  }

  if (action === "resetAccessCode") {
    const affiliateId = Number(body.affiliateId);
    if (!Number.isInteger(affiliateId) || affiliateId < 1) return Response.json({ error: "Invalid affiliate." }, { status: 400 });
    const accessCode = createAccessCode();
    const accessHash = await hashAccessCode(accessCode);
    const result = await env.DB.prepare("UPDATE affiliates SET access_hash = ? WHERE id = ?").bind(accessHash, affiliateId).run();
    if (!result.meta.changes) return Response.json({ error: "Affiliate not found." }, { status: 404 });
    await env.DB.prepare("DELETE FROM affiliate_sessions WHERE affiliate_id = ?").bind(affiliateId).run();
    await audit(user.email, "affiliate_access_reset", String(affiliateId), null);
    return Response.json({ message: "A new access code is ready. Copy it now and share it privately.", accessCode });
  }

  if (action === "setAffiliateCredentials") {
    const affiliateId = Number(body.affiliateId);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    if (!Number.isInteger(affiliateId) || affiliateId < 1 || email.length > 120 || !/^[a-z0-9._+-]+@[a-z0-9.-]+$/.test(email) || password.length < 7 || password.length > 100) {
      return Response.json({ error: "Enter a valid login ID and a password of at least 7 characters." }, { status: 400 });
    }
    const affiliate = await env.DB.prepare("SELECT id, name, referral_code AS referralCode FROM affiliates WHERE id = ? LIMIT 1")
      .bind(affiliateId).first<{ id: number; name: string; referralCode: string }>();
    if (!affiliate) return Response.json({ error: "Affiliate not found." }, { status: 404 });
    const accessHash = await hashAccessCode(password);
    try {
      await env.DB.prepare("UPDATE affiliates SET email = ?, access_hash = ? WHERE id = ?")
        .bind(email, accessHash, affiliateId).run();
    } catch {
      return Response.json({ error: "That login ID is already assigned to another affiliate." }, { status: 409 });
    }
    await env.DB.prepare("DELETE FROM affiliate_sessions WHERE affiliate_id = ?").bind(affiliateId).run();
    await audit(user.email, "affiliate_credentials_updated", String(affiliateId), { email, referralCode: affiliate.referralCode });
    return Response.json({ message: `Login ID and password updated for ${affiliate.name}.` });
  }

  if (action === "setAffiliateActive") {
    const affiliateId = Number(body.affiliateId);
    if (!Number.isInteger(affiliateId) || affiliateId < 1 || typeof body.active !== "boolean") return Response.json({ error: "Invalid affiliate update." }, { status: 400 });
    const result = await env.DB.prepare("UPDATE affiliates SET active = ? WHERE id = ?").bind(body.active ? 1 : 0, affiliateId).run();
    if (!result.meta.changes) return Response.json({ error: "Affiliate not found." }, { status: 404 });
    if (!body.active) await env.DB.prepare("DELETE FROM affiliate_sessions WHERE affiliate_id = ?").bind(affiliateId).run();
    await audit(user.email, body.active ? "affiliate_activated" : "affiliate_deactivated", String(affiliateId), null);
    return Response.json({ message: `Affiliate ${body.active ? "activated" : "paused"}.` });
  }

  if (action === "setKofiUrl") {
    const raw = typeof body.kofiUrl === "string" ? body.kofiUrl.trim() : "";
    let url: URL;
    try { url = new URL(raw); } catch { return Response.json({ error: "Enter a valid Ko-fi URL." }, { status: 400 }); }
    if (url.protocol !== "https:" || !["ko-fi.com", "www.ko-fi.com"].includes(url.hostname)) {
      return Response.json({ error: "Use the official https://ko-fi.com address for Seed Garden." }, { status: 400 });
    }
    await env.DB.prepare(`INSERT INTO portal_settings (key, value, updated_at) VALUES ('kofi_url', ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`).bind(url.toString(), now).run();
    await audit(user.email, "kofi_url_updated", null, null);
    return Response.json({ message: "Ko-fi destination saved." });
  }

  if (action === "setPaymentStatus") {
    const messageId = typeof body.messageId === "string" ? body.messageId : "";
    const status = body.status;
    const reason = typeof body.reason === "string" ? body.reason.slice(0, 80) : "admin_adjustment";
    if (!messageId || (status !== "confirmed" && status !== "excluded")) return Response.json({ error: "Invalid payment adjustment." }, { status: 400 });
    const result = await env.DB.prepare("UPDATE payments SET status = ? WHERE message_id = ?").bind(status, messageId).run();
    if (!result.meta.changes) return Response.json({ error: "Payment not found." }, { status: 404 });
    await audit(user.email, status === "excluded" ? "payment_excluded" : "payment_restored", messageId, { reason });
    return Response.json({ message: status === "excluded" ? "Payment excluded from totals." : "Payment restored to confirmed totals." });
  }

  if (action === "assignPayment") {
    const messageId = typeof body.messageId === "string" ? body.messageId : "";
    const affiliateId = Number(body.affiliateId);
    if (!messageId || !Number.isInteger(affiliateId) || affiliateId < 1) {
      return Response.json({ error: "Choose a payment and an affiliate." }, { status: 400 });
    }
    const affiliate = await env.DB.prepare("SELECT id, name, referral_code AS referralCode FROM affiliates WHERE id = ? AND active = 1 LIMIT 1")
      .bind(affiliateId).first<{ id: number; name: string; referralCode: string }>();
    if (!affiliate) return Response.json({ error: "Choose an active affiliate." }, { status: 400 });

    const result = await env.DB.prepare(`UPDATE payments SET affiliate_id = ?, referral_code = ?, status = 'confirmed'
      WHERE message_id = ? AND status = 'unverified'`).bind(affiliate.id, affiliate.referralCode, messageId).run();
    if (!result.meta.changes) return Response.json({ error: "This payment is no longer unverified, or it could not be found. Refresh the page." }, { status: 409 });
    await audit(user.email, "payment_manually_assigned", messageId, {
      affiliateId: affiliate.id,
      referralCode: affiliate.referralCode,
      reason: "admin_verified_in_kofi",
    });
    return Response.json({ message: `Payment assigned to ${affiliate.name} and added to their confirmed totals.` });
  }

  return Response.json({ error: "Unknown admin action." }, { status: 400 });
}

async function audit(actorEmail: string, action: string, subjectId: string | null, details: unknown) {
  await env.DB?.prepare("INSERT INTO portal_audit (actor_email, action, subject_id, details, created_at) VALUES (?, ?, ?, ?, ?)")
    .bind(actorEmail, action, subjectId, details ? JSON.stringify(details) : null, new Date().toISOString()).run();
}
