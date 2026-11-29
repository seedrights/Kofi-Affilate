import { env } from "@/lib/server-env";

export const dynamic = "force-dynamic";

type KofiEvent = {
  verification_token?: string;
  message_id?: string;
  kofi_transaction_id?: string;
  timestamp?: string;
  type?: string;
  is_public?: boolean | string;
  from_name?: string;
  message?: string;
  amount?: string | number;
  currency?: string;
};

export async function POST(request: Request) {
  if (!env.DB || !env.KOFI_VERIFICATION_TOKEN) {
    return Response.json({ error: "Webhook is not configured." }, { status: 503 });
  }

  let payload: KofiEvent;
  try {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await request.formData();
      const data = form.get("data");
      if (typeof data !== "string") throw new Error("Missing Ko-fi data field");
      payload = JSON.parse(data) as KofiEvent;
    } else {
      const data = await request.json() as unknown;
      payload = data && typeof data === "object" && "data" in data && typeof (data as { data?: unknown }).data === "string"
        ? JSON.parse((data as { data: string }).data) as KofiEvent
        : data as KofiEvent;
    }
  } catch {
    return Response.json({ error: "Invalid Ko-fi event." }, { status: 400 });
  }

  if (payload.verification_token !== env.KOFI_VERIFICATION_TOKEN) {
    return Response.json({ error: "Webhook verification failed." }, { status: 401 });
  }
  // Ko-fi's single-tip test uses "Donation" and kofi_transaction_id. Older
  // webhook examples use "Tip" and message_id, so accept both formats.
  if (payload.type !== "Donation" && payload.type !== "Tip" && payload.type !== "Subscription") {
    return Response.json({ ok: true, ignored: true });
  }
  const transactionId = payload.message_id || payload.kofi_transaction_id;
  if (!transactionId) return Response.json({ error: "Ko-fi event has no transaction ID." }, { status: 400 });

  const amount = Number(payload.amount);
  const currency = typeof payload.currency === "string" ? payload.currency.toUpperCase() : "";
  if (!Number.isFinite(amount) || amount < 0 || !/^[A-Z]{3}$/.test(currency)) {
    return Response.json({ error: "Ko-fi event has invalid amount or currency." }, { status: 400 });
  }

  const message = typeof payload.message === "string" ? payload.message.toUpperCase() : "";
  const possibleCodes = [...new Set(message.match(/\bS[1-6]\b/g) ?? [])];
  let matchedAffiliate: { id: number; referralCode: string } | null = null;
  if (possibleCodes.length) {
    const placeholders = possibleCodes.map(() => "?").join(",");
    const matches = await env.DB.prepare(`SELECT id, referral_code AS referralCode FROM affiliates WHERE active = 1 AND referral_code IN (${placeholders})`)
      .bind(...possibleCodes).all<{ id: number; referralCode: string }>();
    if (matches.results?.length === 1) matchedAffiliate = matches.results[0];
  }

  const reportedTime = payload.timestamp ? new Date(payload.timestamp) : new Date();
  const eventTime = Number.isNaN(reportedTime.getTime()) ? new Date().toISOString() : reportedTime.toISOString();
  const publiclyNamed = payload.is_public === true || payload.is_public === "true";
  const supporterName = publiclyNamed && payload.from_name?.trim() ? payload.from_name.trim().slice(0, 120) : "Private supporter";
  // Ko-fi uses this fixed transaction ID in its sample event. Keep the test
  // visible for verification without counting it as supporter revenue.
  const isKofiTest = payload.kofi_transaction_id === "00000000-1111-2222-3333-444444444444";
  const status = isKofiTest ? "excluded" : matchedAffiliate ? "confirmed" : "unverified";

  await env.DB.prepare(`INSERT OR IGNORE INTO payments
    (message_id, affiliate_id, referral_code, supporter_name, amount, currency, event_time, status, transaction_type, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(transactionId.slice(0, 180), matchedAffiliate?.id ?? null, matchedAffiliate?.referralCode ?? null,
      supporterName, amount, currency, eventTime, status, payload.type === "Donation" ? "Tip" : payload.type, new Date().toISOString()).run();
  return Response.json({ ok: true });
}
