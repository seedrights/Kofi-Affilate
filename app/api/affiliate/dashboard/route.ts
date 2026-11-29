import { env } from "cloudflare:workers";
import { requireAffiliate } from "../../../../lib/portal-auth";

export const dynamic = "force-dynamic";

function validMonth(value: string | null) {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  return value;
}

function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const startUtc = Date.UTC(year, monthNumber - 1, 1) - 330 * 60_000;
  const endUtc = Date.UTC(year, monthNumber, 1) - 330 * 60_000;
  return [new Date(startUtc).toISOString(), new Date(endUtc).toISOString()];
}

export async function GET(request: Request) {
  if (!env.DB) return Response.json({ error: "The portal database is not connected yet." }, { status: 503 });
  const affiliate = await requireAffiliate(request, env.DB);
  if (!affiliate) return Response.json({ error: "Please sign in to your affiliate dashboard." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const url = new URL(request.url);
  const month = validMonth(url.searchParams.get("month")) ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(new Date());
  const [start, end] = monthBounds(month);
  const [paymentsResult, clicksResult] = await Promise.all([
    env.DB.prepare(`SELECT message_id AS messageId, supporter_name AS supporterName, amount, currency,
      event_time AS eventTime, status FROM payments WHERE affiliate_id = ? AND event_time >= ? AND event_time < ?
      ORDER BY event_time DESC`)
      .bind(affiliate.id, start, end).all<{
        messageId: string; supporterName: string; amount: number; currency: string; eventTime: string; status: "confirmed" | "excluded";
      }>(),
    env.DB.prepare("SELECT COUNT(*) AS count FROM click_events WHERE affiliate_id = ?")
      .bind(affiliate.id).first<{ count: number }>(),
  ]);
  const payments = paymentsResult.results ?? [];
  const totals = new Map<string, number>();
  for (const payment of payments) {
    if (payment.status === "confirmed") totals.set(payment.currency, (totals.get(payment.currency) ?? 0) + Number(payment.amount));
  }
  const confirmedCount = payments.filter((payment) => payment.status === "confirmed").length;
  return Response.json({
    affiliate: { name: affiliate.name, referralCode: affiliate.referralCode },
    clicks: Number(clicksResult?.count ?? 0),
    payments,
    monthlyTotals: [...totals].map(([currency, amount]) => ({ currency, amount })),
    monthlyPaymentCount: confirmedCount,
  }, { headers: { "Cache-Control": "no-store" } });
}
