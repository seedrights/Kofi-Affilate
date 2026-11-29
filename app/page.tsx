"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Copy, LockKeyhole, LogOut, Sprout } from "lucide-react";

type Payment = {
  messageId: string;
  supporterName: string;
  amount: number;
  currency: string;
  eventTime: string;
  status: "confirmed" | "excluded";
};

type Dashboard = {
  affiliate: { name: string; referralCode: string };
  clicks: number;
  payments: Payment[];
  monthlyTotals: { currency: string; amount: number }[];
  monthlyPaymentCount: number;
};

const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

function getParts(date: Date, timeZone = "Asia/Kolkata") {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, Number(part.value)]));
}

function currentMonth() {
  const { year, month } = getParts(new Date());
  return new Date(Date.UTC(year, month - 1, 1));
}

function dateKey(date: Date) {
  const { year, month, day } = getParts(date);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function paymentDay(payment: Payment) {
  return dateKey(new Date(payment.eventTime));
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

function monthQuery(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function currency(value: number, code: string) {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: code, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${code} ${value.toFixed(2)}`;
  }
}

function timeLabel(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }).format(new Date(value));
}

function dayHeading(key: string) {
  const [year, month, day] = key.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

export default function Home() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [month, setMonth] = useState(currentMonth);
  const [selectedDay, setSelectedDay] = useState(() => dateKey(new Date()));
  const [loading, setLoading] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [affiliateCode, setAffiliateCode] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [copied, setCopied] = useState(false);

  const refreshDashboard = useCallback(async (selectedMonth: Date) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/affiliate/dashboard?month=${monthQuery(selectedMonth)}`);
      if (!response.ok) {
        setDashboard(null);
        return;
      }
      const data = (await response.json()) as Dashboard;
      setDashboard(data);
    } catch {
      setDashboard(null);
      setLoginError("We could not connect to the portal. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDashboard(month);
  }, [month, refreshDashboard]);

  const paymentDays = useMemo(() => {
    const map = new Map<string, Payment[]>();
    for (const payment of dashboard?.payments ?? []) {
      if (payment.status !== "confirmed") continue;
      const key = paymentDay(payment);
      map.set(key, [...(map.get(key) ?? []), payment]);
    }
    return map;
  }, [dashboard]);

  const selectedPayments = paymentDays.get(selectedDay) ?? [];
  const calendarCells = useMemo(() => {
    const year = month.getUTCFullYear();
    const monthIndex = month.getUTCMonth();
    const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
    const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const cells: (number | null)[] = Array(firstWeekday).fill(null);
    for (let day = 1; day <= days; day += 1) cells.push(day);
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [month]);

  async function login(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError("");
    setLoading(true);
    try {
      const response = await fetch("/api/affiliate/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralCode: affiliateCode, accessCode }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not sign in.");
      setMonth(currentMonth());
      setSelectedDay(dateKey(new Date()));
      await refreshDashboard(currentMonth());
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setLoading(false);
    }
  }

  async function logout() {
    await fetch("/api/affiliate/logout", { method: "POST" });
    setDashboard(null);
    setAffiliateCode("");
    setAccessCode("");
  }

  async function copyReferralLink() {
    await navigator.clipboard.writeText(`${window.location.origin}${dashboardLink}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  }

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + delta, 1));
    setMonth(next);
    setSelectedDay(`${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}-01`);
  }

  const dashboardLink = dashboard ? `/r/${dashboard.affiliate.referralCode}` : "";

  if (!dashboard) {
    return (
      <main className="portal-shell login-shell">
        <header className="topbar"><a className="brand" href="/"><span className="brand-mark"><Sprout size={19} /></span>Seed Garden</a><span className="topbar-note">Affiliate portal</span></header>
        <section className="welcome-card">
          <div className="eyebrow"><span className="eyebrow-dot" /> GROWING TOGETHER</div>
          <h1>Your support,<br /><em>beautifully tracked.</em></h1>
          <p className="welcome-copy">Sign in to see your referral activity and the support you’ve helped bring to Seed Garden.</p>
          <form className="login-form" onSubmit={login}>
            <label htmlFor="affiliate-code">Affiliate code</label>
            <input id="affiliate-code" autoComplete="username" value={affiliateCode} onChange={(event) => setAffiliateCode(event.target.value.toUpperCase())} placeholder="For example, S1" minLength={2} maxLength={2} pattern="S[1-6]" required />
            <label htmlFor="access-code">Your access code</label>
            <input id="access-code" type="password" autoComplete="current-password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} placeholder="Enter your private access code" required />
            {loginError && <p className="form-error" role="alert">{loginError}</p>}
            <button className="button-primary login-button" disabled={loading}>{loading ? "Signing in…" : <><LockKeyhole size={16} /> Sign in to your dashboard</>}</button>
          </form>
          <p className="login-footnote">Your dashboard is private to you. Need help? Contact Seed Garden.</p>
        </section>
        <footer className="site-footer"><span>SEED GARDEN</span><span>Every genuine act of support helps us grow.</span><a href="/admin">Admin</a></footer>
      </main>
    );
  }

  const currentTotals = dashboard.monthlyTotals;
  const supportLabel = currentTotals.length
    ? currentTotals.map((total) => currency(total.amount, total.currency)).join(" · ")
    : "—";

  return (
    <main className="portal-shell dashboard-shell">
      <header className="topbar"><a className="brand" href="/"><span className="brand-mark"><Sprout size={19} /></span>Seed Garden</a><div className="account-actions"><span className="account-name">{dashboard.affiliate.name}</span><button className="icon-button logout-button" onClick={logout} aria-label="Sign out"><LogOut size={16} /></button></div></header>
      <div className="dashboard-heading"><div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR AFFILIATE DASHBOARD</div><h1>Hello, {dashboard.affiliate.name.split(" ")[0]}<span className="heading-period">.</span></h1><p>Here’s the support you’ve helped bring to our community.</p></div><div className="sharing-tools"><button className="share-link" onClick={() => void copyReferralLink()}><span className="share-icon">{copied ? <Check size={17} /> : <Copy size={17} />}</span>{copied ? "Link copied" : "Copy referral link"}</button><div className="code-reminder">Your code <strong>{dashboard.affiliate.referralCode}</strong> · ask supporters to include it in their Ko-fi message.</div></div></div>

      <section className="metrics-grid" aria-label="Monthly performance">
        <article className="metric-card metric-primary"><span className="metric-label">Support raised · {monthLabel(month)}</span><strong>{supportLabel}</strong><span className="metric-note">Verified support in this month</span></article>
        <article className="metric-card"><span className="metric-label">Supporters</span><strong>{dashboard.monthlyPaymentCount}</strong><span className="metric-note">Completed, attributed payments</span></article>
        <article className="metric-card"><span className="metric-label">Link visits</span><strong>{dashboard.clicks}</strong><span className="metric-note">All recorded visits to your link</span></article>
      </section>

      <section className="calendar-panel" aria-label="Affiliate support calendar">
        <div className="calendar-header"><button className="icon-button month-nav" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ArrowLeft size={17} /></button><div><div className="eyebrow calendar-eyebrow">SUPPORT ACTIVITY</div><h2>{monthLabel(month)}</h2></div><button className="icon-button month-nav" onClick={() => shiftMonth(1)} aria-label="Next month"><ArrowRight size={17} /></button></div>
        <div className="calendar-grid" role="grid" aria-label={monthLabel(month)}>
          {weekdays.map((day) => <div className="weekday" role="columnheader" key={day}>{day}</div>)}
          {calendarCells.map((day, index) => {
            if (!day) return <div className="calendar-empty" key={`empty-${index}`} aria-hidden="true" />;
            const dayKey = `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
            const count = paymentDays.get(dayKey)?.length ?? 0;
            return <button className={`calendar-day${selectedDay === dayKey ? " selected" : ""}${count ? " has-payments" : ""}`} key={dayKey} onClick={() => setSelectedDay(dayKey)} role="gridcell" aria-label={`${dayKey}${count ? `, ${count} payments` : ""}`} aria-pressed={selectedDay === dayKey}><span>{day}</span>{count > 0 && <i className="payment-dot" aria-hidden="true" />}</button>;
          })}
        </div>
        <div className="activity-section">
          <div className="activity-heading"><div><span className="eyebrow">SELECTED DAY</span><h3>{dayHeading(selectedDay)}</h3></div><span className="day-count">{selectedPayments.length} {selectedPayments.length === 1 ? "payment" : "payments"}</span></div>
          {loading ? <div className="empty-state">Loading calendar…</div> : selectedPayments.length ? <div className="payment-list">{selectedPayments.map((payment) => <article className="payment-row" key={payment.messageId}><div className="payment-person"><strong>{payment.supporterName || "Private supporter"}</strong><span>{timeLabel(payment.eventTime)} IST</span></div><div className="payment-amount"><span>CONFIRMED</span><strong>{currency(payment.amount, payment.currency)}</strong></div></article>)}</div> : <div className="empty-state"><span className="empty-sprout"><Sprout size={20} /></span><p>No attributed support on this day.</p><span>Every share helps Seed Garden grow.</span></div>}
        </div>
      </section>
      <p className="dashboard-disclaimer">Only completed payments with your referral code are included. Clicks are shown separately and never count as support.</p>
      <footer className="site-footer"><span>SEED GARDEN</span><span>Thank you for helping our community grow.</span><a href="/admin">Admin</a></footer>
    </main>
  );
}
