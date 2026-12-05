"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

type StatusResult = { tone: "success" | "pending" | "error"; title: string; message: string };

function describeStatus(status: string, message: string): StatusResult {
  if (status === "Approved and active") return { tone: "success", title: "Your account is ready", message };
  if (status === "Pending email verification") return { tone: "pending", title: "Verify your email", message: "Open the verification link sent to your email. Your Coach can approve your request after verification." };
  if (status === "Pending coach approval") return { tone: "pending", title: "Waiting for Coach approval", message };
  return { tone: "error", title: status, message };
}

export default function RegistrationStatus() {
  const [result, setResult] = useState<StatusResult | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/auth/registration-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
      });
      const body = await response.json();
      if (!response.ok) setResult({ tone: "error", title: "Status check failed", message: body.error || "Check your details and try again." });
      else setResult(describeStatus(body.status, body.message));
    } catch {
      setResult({ tone: "error", title: "Could not check status", message: "Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen">
      <div className="auth-frame registration-status-frame">
        <aside className="auth-brand">
          <div className="brand"><span className="brand-mark">11</span><span>KHEL<span className="brand-light">GRID</span></span><span className="brand-tag">FIELD DESK</span></div>
          <div className="auth-brand-copy">
            <span className="auth-overline">YOUR NEXT STEP</span>
            <h1>Know where<br />you <em>stand.</em></h1>
            <p>Track your account review from email verification through Coach approval.</p>
          </div>
          <div className="auth-brand-footer">ONE ACADEMY · TWO SPORTS · EVERY SESSION COUNTS</div>
        </aside>

        <section className="auth-card registration-status-card">
          <div className="auth-card-top"><span className="auth-overline">KHELGRID ACCESS</span><span className="auth-season">ACCOUNT HELP / 01</span></div>
          <h2>Registration status</h2>
          <p className="auth-intro">Sign in with the details you registered with to check your own account.</p>
          <form className="auth-form registration-status-form" onSubmit={submit}>
            <label>USERNAME<input name="username" autoComplete="username" required maxLength={32} placeholder="Your username" /></label>
            <label>PASSWORD<input name="password" type="password" autoComplete="current-password" required maxLength={128} placeholder="Your password" /></label>
            <button className="button button-accent modal-submit" disabled={busy}>{busy ? "Checking status…" : "Check my status"}</button>
          </form>
          {result && <div className={`auth-status auth-status-${result.tone}`} role="status" aria-live="polite"><span className="auth-status-mark" aria-hidden="true">{result.tone === "success" ? "✓" : result.tone === "pending" ? "…" : "!"}</span><span><b>{result.title}</b><br />{result.message}</span></div>}
          <nav className="auth-page-links" aria-label="Account help">
            <Link href="/verify-email">Verify email</Link>
            <Link href="/forgot-password">Recover account</Link>
            <Link href="/">Back to sign in</Link>
          </nav>
          <div className="auth-foot"><span>YOUR ACCOUNT DETAILS STAY PRIVATE</span><span>01 / 01</span></div>
        </section>
      </div>
    </main>
  );
}
