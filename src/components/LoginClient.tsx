"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

/**
 * Passwordless login: the player enters an email, we send a magic link,
 * and Supabase redirects back to /auth/callback after the click.
 * No passwords are ever handled, stored, or reset by this platform.
 */
export default function LoginClient() {
  const supabase = createClient();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function handle(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return; // double-tap guard: one link per click
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) { setMessage(error.message); setBusy(false); return; }
    setSent(true);
  }

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        login / register
      </h1>
      <div className="card">
        {sent ? (
          <>
            <p className="success">Check your inbox ({email}) and click the link we sent you.</p>
            <p className="muted">
              The link is valid for one hour and can only be used once.
              Nothing arrived? Check your spam folder, or
              <button
                className="ghost"
                style={{ marginLeft: "0.35rem" }}
                onClick={() => setSent(false)}
              >
                try again
              </button>
            </p>
          </>
        ) : (
          <>
            <p className="muted">
              Request a login link. First time logging in will automatically
              register your account. Your email is your account, don&apos;t use
              temporary email services.
            </p>
            <p className="muted">
              For good operational security (OpSec), use services like Proton
              Mail to generate a unique alias for each service you register.
            </p>
            <form onSubmit={handle}>
              <div className="form-row">
                <input
                  type="email"
                  placeholder="Email"
                  value={email}
                  required
                  onChange={(e) => setEmail(e.target.value)}
                />
                <button type="submit" disabled={busy}>
                  {busy ? "Sending..." : "Send me a link"}
                </button>
              </div>
            </form>
          </>
        )}
        {message && <p className="error">{message}</p>}
      </div>
    </>
  );
}