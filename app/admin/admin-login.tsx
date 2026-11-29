"use client";

import { useState } from "react";
import { LockKeyhole } from "lucide-react";
import Link from "next/link";

export default function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not sign in.");
      window.location.reload();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign in.");
      setLoading(false);
    }
  }

  return (
    <main className="admin-gate">
      <section>
        <div className="eyebrow">SEED GARDEN · ADMIN</div>
        <h1>Administrator sign-in</h1>
        <p>Use the administrator email configured for this portal, if set, and your private admin access code.</p>
        <form className="login-form admin-login-form" onSubmit={submit}>
          <label htmlFor="admin-email">Admin email or login ID</label>
          <input id="admin-email" type="text" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} />
          <label htmlFor="admin-password">Admin access code</label>
          <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={7} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button-primary admin-signin" disabled={loading}>
            <LockKeyhole size={16} /> {loading ? "Signing in…" : "Sign in to admin"}
          </button>
        </form>
        <Link className="back-link" href="/">Back to affiliate sign-in</Link>
      </section>
    </main>
  );
}
