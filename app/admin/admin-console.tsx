"use client";

import { useEffect, useState } from "react";
import { Copy, ExternalLink, Leaf, LogOut, RotateCw, ShieldCheck, UserPlus } from "lucide-react";

type Affiliate = {
  id: number;
  name: string;
  email: string | null;
  referralCode: string;
  active: boolean;
  clicks: number;
  payments: number;
  totals: { currency: string; amount: number }[];
};

type Payment = {
  messageId: string;
  supporterName: string;
  amount: number;
  currency: string;
  eventTime: string;
  referralCode: string | null;
  affiliateName: string | null;
  status: "confirmed" | "unverified" | "excluded";
  transactionType: string;
};

type AdminData = { affiliates: Affiliate[]; payments: Payment[]; kofiUrl: string };

function money(amount: number, code: string) {
  try { return new Intl.NumberFormat("en-IN", { style: "currency", currency: code }).format(amount); }
  catch { return `${code} ${amount.toFixed(2)}`; }
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(value)) + " IST";
}

export default function AdminConsole({ adminName }: { adminName: string }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [name, setName] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [kofiUrl, setKofiUrl] = useState("");
  const [oneTimeCode, setOneTimeCode] = useState("");
  const [paymentAssignments, setPaymentAssignments] = useState<Record<string, string>>({});
  const [credentialEdits, setCredentialEdits] = useState<Record<number, { email: string; password: string }>>({});
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const response = await fetch("/api/admin");
    if (!response.ok) { setNotice("Admin data could not be loaded. Please refresh and sign in again."); return; }
    const result = (await response.json()) as AdminData;
    setData(result);
    setKofiUrl(result.kofiUrl);
  }

  useEffect(() => { void load(); }, []);

  async function action(body: Record<string, unknown>) {
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as { error?: string; accessCode?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "The update could not be saved.");
      if (result.accessCode) setOneTimeCode(result.accessCode);
      if (body.action === "setAffiliateCredentials" && typeof body.affiliateId === "number") {
        setCredentialEdits((current) => ({
          ...current,
          [body.affiliateId as number]: { email: String(body.email ?? ""), password: "" },
        }));
      }
      setNotice(result.message ?? "Saved.");
      await load();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The update could not be saved.");
    } finally { setBusy(false); }
  }

  async function createAffiliate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await action({ action: "createAffiliate", name, referralCode });
    setName("");
    setReferralCode("");
  }

  async function saveAffiliateCredentials(event: React.FormEvent<HTMLFormElement>, affiliateId: number) {
    event.preventDefault();
    const credentials = credentialEdits[affiliateId];
    if (!credentials) return;
    await action({ action: "setAffiliateCredentials", affiliateId, ...credentials });
  }

  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.assign("/admin");
  }

  async function copyAffiliateLink(affiliate: Affiliate) {
    const link = new URL(`/${affiliate.referralCode.toLowerCase()}`, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      setNotice(`${affiliate.name} referral link copied.`);
    } catch {
      setNotice("Could not copy the referral link. Please open it and copy the address instead.");
    }
  }

  return (
    <main className="admin-shell">
      <header className="admin-topbar"><a className="brand" href="/"><span className="brand-mark"><Leaf size={18} /></span>Seed Garden</a><div className="admin-who"><ShieldCheck size={16} /> {adminName}<a href="/">Affiliate portal</a><button className="small-action" onClick={() => void signOut()} aria-label="Sign out of admin"><LogOut size={14} /></button></div></header>
      <div className="admin-heading"><div className="eyebrow"><span className="eyebrow-dot" /> PORTAL ADMINISTRATION</div><h1>Affiliate garden</h1><p>Manage referrals and review support received through Ko-fi.</p></div>
      {notice && <div className="admin-notice" role="status">{notice}</div>}
      {oneTimeCode && <div className="one-time-code"><div><strong>Copy this access code now</strong><p>It is shown only once. Share it privately with this affiliate.</p><code>{oneTimeCode}</code></div><button className="small-action" onClick={() => void navigator.clipboard.writeText(oneTimeCode)}><Copy size={14} /> Copy</button><button className="dismiss-code" aria-label="Dismiss code" onClick={() => setOneTimeCode("")}>×</button></div>}

      <div className="admin-layout">
        <section className="admin-card affiliate-admin-card"><div className="admin-card-title"><div><span className="eyebrow">YOUR ROSTER</span><h2>Affiliates</h2></div><span className="count-pill">{data?.affiliates.length ?? 0}</span></div>
          <form className="affiliate-form" onSubmit={createAffiliate}>
            <label>Affiliate name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Name shown in the portal" required /></label>
            <label>Referral code<input value={referralCode} onChange={(event) => setReferralCode(event.target.value.toUpperCase())} placeholder="S1" minLength={2} maxLength={2} pattern="S[1-6]" title="Choose a code from S1 to S6" required /></label>
            <button className="button-primary" disabled={busy}><UserPlus size={15} /> Add affiliate</button>
          </form>
          <div className="affiliate-list">{data?.affiliates.map((affiliate) => {
            const credentials = credentialEdits[affiliate.id] ?? { email: affiliate.email ?? "", password: "" };
            return <article className="affiliate-item" key={affiliate.id}><div className="affiliate-initial">{affiliate.name.slice(0, 1).toUpperCase()}</div><div className="affiliate-info"><strong>{affiliate.name}</strong><span>{affiliate.referralCode} · {affiliate.clicks} clicks · {affiliate.payments} payments</span><small>{affiliate.totals.length ? affiliate.totals.map((item) => money(item.amount, item.currency)).join(" · ") : "No confirmed support yet"}</small><form className="affiliate-credentials-form" onSubmit={(event) => void saveAffiliateCredentials(event, affiliate.id)}><input type="text" autoComplete="username" aria-label={`${affiliate.name} login ID`} value={credentials.email} onChange={(event) => setCredentialEdits((current) => ({ ...current, [affiliate.id]: { ...credentials, email: event.target.value } }))} placeholder="name@seed" required /><input type="password" autoComplete="new-password" aria-label={`${affiliate.name} new password`} value={credentials.password} onChange={(event) => setCredentialEdits((current) => ({ ...current, [affiliate.id]: { ...credentials, password: event.target.value } }))} placeholder="New password (7+ characters)" minLength={7} required /><button className="table-action" disabled={busy || !affiliate.active}>Save login</button></form></div><div className="affiliate-actions"><a className="small-action" href={`/${affiliate.referralCode.toLowerCase()}`} target="_blank" rel="noreferrer" title="Open referral link"><ExternalLink size={14} /></a><button className="small-action" disabled={busy} onClick={() => void action({ action: "resetAccessCode", affiliateId: affiliate.id })} title="Reset password and sign out this affiliate" aria-label={`Reset ${affiliate.name} password`}><RotateCw size={14} /></button><button className="small-action" disabled={!affiliate.active} onClick={() => void copyAffiliateLink(affiliate)} title={affiliate.active ? "Copy referral link" : "Activate affiliate to copy referral link"} aria-label={`Copy ${affiliate.name} referral link`}><Copy size={14} /></button><button className={`status-switch${affiliate.active ? " is-active" : ""}`} disabled={busy} onClick={() => void action({ action: "setAffiliateActive", affiliateId: affiliate.id, active: !affiliate.active })} aria-label={`${affiliate.active ? "Deactivate" : "Activate"} ${affiliate.name}`}>{affiliate.active ? "Active" : "Paused"}</button></div></article>;
          })}</div>
          {!data?.affiliates.length && <div className="admin-empty">Add your first affiliate to create their private calendar and referral link.</div>}
        </section>

        <section className="admin-card settings-card"><div className="eyebrow">SUPPORT DESTINATION</div><h2>Ko-fi page</h2><p>Every affiliate link records a visit, then redirects supporters to this official page.</p><form className="kofi-form" onSubmit={(event) => { event.preventDefault(); void action({ action: "setKofiUrl", kofiUrl }); }}><label>Official Ko-fi URL<input type="url" value={kofiUrl} onChange={(event) => setKofiUrl(event.target.value)} placeholder="https://ko-fi.com/yourpage" required /></label><button className="button-primary" disabled={busy}>Save Ko-fi link</button></form><div className="settings-note"><strong>Payment webhook</strong><span>Ko-fi will send completed payments to <code>/api/webhooks/kofi</code>. Add the verification token in the Site’s secure runtime settings before connecting it.</span></div></section>
      </div>

      <section className="admin-card payments-admin-card"><div className="admin-card-title"><div><span className="eyebrow">PAYMENT REVIEW</span><h2>Recent Ko-fi events</h2></div><span className="muted-count">{data?.payments.length ?? 0} shown</span></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Supporter</th><th>Date & time</th><th>Referral</th><th>Amount</th><th>Status</th><th>Admin action</th></tr></thead><tbody>{data?.payments.map((payment) => <tr key={payment.messageId}><td><strong>{payment.supporterName}</strong><small>{payment.transactionType}</small></td><td>{dateTime(payment.eventTime)}</td><td>{payment.affiliateName ?? payment.referralCode ?? "—"}</td><td>{money(payment.amount, payment.currency)}</td><td><span className={`payment-status status-${payment.status}`}>{payment.status === "confirmed" ? "Confirmed" : payment.status === "excluded" ? "Excluded" : "Unverified"}</span></td><td>{payment.status === "unverified" ? <div className="payment-assign"><select aria-label={`Assign ${payment.supporterName} payment to an affiliate`} value={paymentAssignments[payment.messageId] ?? ""} onChange={(event) => setPaymentAssignments((current) => ({ ...current, [payment.messageId]: event.target.value }))}><option value="">Choose affiliate</option>{data.affiliates.filter((affiliate) => affiliate.active).map((affiliate) => <option value={affiliate.id} key={affiliate.id}>{affiliate.name} ({affiliate.referralCode})</option>)}</select><button className="table-action" disabled={busy || !paymentAssignments[payment.messageId]} onClick={() => void action({ action: "assignPayment", messageId: payment.messageId, affiliateId: paymentAssignments[payment.messageId] })}>Assign</button><small>Verify the payment in Ko-fi first.</small></div> : <button className="table-action" disabled={busy} onClick={() => void action({ action: "setPaymentStatus", messageId: payment.messageId, status: payment.status === "excluded" ? "confirmed" : "excluded", reason: payment.status === "excluded" ? "restored" : "refund_or_dispute" })}>{payment.status === "excluded" ? "Restore" : "Exclude"}</button>}</td></tr>)}</tbody></table></div>{!data?.payments.length && <div className="admin-empty">Ko-fi payments will appear here when the webhook is connected.</div>}</section>
      <footer className="site-footer"><span>SEED GARDEN</span><span>Private supporter names and emails are never shown to affiliates.</span><a href="/">Portal</a></footer>
    </main>
  );
}
