"use client";

import { useState } from "react";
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
  const [message, setMessage] = useState("");

  async function handle(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) { setMessage(error.message); return; }
    setSent(true);
  }

  return (
    <div className="card" style={{ maxWidth: "26rem", margin: "3rem auto" }}>
      <p className="kicker">// Login</p>
      <h1>Log in</h1>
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
            Passwordless: enter your email and we&apos;ll send you a one-time
            login link. New and returning players use the same form.
          </p>
          <form onSubmit={handle}>
            <input
              type="email" placeholder="Email" value={email} required
              style={{ marginBottom: "1rem" }}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button type="submit">Send me a link</button>
          </form>
        </>
      )}
      {message && <p className="error">{message}</p>}
    </div>
  );
}