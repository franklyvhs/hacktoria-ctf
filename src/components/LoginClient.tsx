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
    <div className="card" style={{ maxWidth: "32rem", margin: "3rem auto" }}>
      <h1 className="kicker">// Login / Register</h1>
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
          <p className="muted" style={{ marginTop: "0.75rem" }}>
            For good operational security (OpSec), use services like Proton
            Mail to generate a unique alias for each service you register.
          </p>
          <form onSubmit={handle} style={{ marginTop: "1.5rem" }}>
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