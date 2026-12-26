"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginClient() {
  const supabase = createClient();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [message, setMessage] = useState("");

  async function handle(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    const { error } =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    if (error) { setMessage(error.message); return; }
    router.push("/events");
  }

  return (
    <div className="card" style={{ maxWidth: "26rem", margin: "3rem auto" }}>
      <h1>{mode === "login" ? "Log in" : "Create an account"}</h1>
      <form onSubmit={handle}>
        <input
          type="email" placeholder="Email" value={email} required
          style={{ marginBottom: "0.75rem" }}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password" placeholder="Password" value={password} required minLength={8}
          style={{ marginBottom: "1rem" }}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button type="submit">{mode === "login" ? "Log in" : "Register"}</button>
      </form>
      <p className="muted" style={{ marginTop: "1rem" }}>
        <button className="ghost" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "Need an account? Register" : "Have an account? Log in"}
        </button>
      </p>
      {message && <p className="error">{message}</p>}
    </div>
  );
}
