"use client";

import { useState } from "react";
import { LockKeyhole } from "lucide-react";

export default function AdminLogin() {
  const [accessCode, setAccessCode] = useState("");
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
        body: JSON.stringify({ accessCode }),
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
        <p>Enter the private admin access code to manage affiliate profiles and support records.</p>
        <form className="login-form admin-login-form" onSubmit={submit}>
          <label htmlFor="admin-access-code">Admin access code</label>
          <input id="admin-access-code" type="password" autoComplete="current-password" value={accessCode} onChange={(event) => setAccessCode(event.target.value)} required />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button-primary admin-signin" disabled={loading}>
            <LockKeyhole size={16} /> {loading ? "Signing in…" : "Sign in to admin"}
          </button>
        </form>
        <a className="back-link" href="/">Back to affiliate sign-in</a>
      </section>
    </main>
  );
}
