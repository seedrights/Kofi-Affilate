import { env } from "cloudflare:workers";
import { isValidReferralCode } from "../../../lib/portal-auth";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ code: string }> }) {
  if (!env.DB) return new Response("The affiliate portal is not configured yet.", { status: 503 });
  const { code: rawCode } = await context.params;
  const code = rawCode.toUpperCase();
  if (!isValidReferralCode(code)) return new Response("Referral link not found.", { status: 404 });
  const affiliate = await env.DB.prepare("SELECT id, referral_code AS referralCode FROM affiliates WHERE referral_code = ? AND active = 1 LIMIT 1")
    .bind(code).first<{ id: number; referralCode: string }>();
  if (!affiliate) return new Response("Referral link not found.", { status: 404 });
  const setting = await env.DB.prepare("SELECT value FROM portal_settings WHERE key = 'kofi_url' LIMIT 1").first<{ value: string }>();
  if (!setting?.value) return new Response("Seed Garden's Ko-fi page has not been configured yet.", { status: 503 });
  await env.DB.prepare("INSERT INTO click_events (affiliate_id, clicked_at) VALUES (?, ?)")
    .bind(affiliate.id, new Date().toISOString()).run();

  const destination = new URL(setting.value);
  if (!destination.searchParams.has("utm_source")) destination.searchParams.set("utm_source", "seed_garden_affiliate");
  if (!destination.searchParams.has("utm_medium")) destination.searchParams.set("utm_medium", "referral");
  if (!destination.searchParams.has("utm_campaign")) destination.searchParams.set("utm_campaign", affiliate.referralCode);
  return Response.redirect(destination.toString(), 302);
}
