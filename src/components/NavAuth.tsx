"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

/**
 * Top-bar auth state: Login + Register links when logged out,
 * Team + Log out when logged in.
 */
export default function NavAuth() {
  const [supabase] = useState(() => createClient());
  const [state, setState] = useState<"checking" | "in" | "out">("checking");

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) =>
      setState(user ? "in" : "out")
    );
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) =>
      setState(session?.user ? "in" : "out")
    );
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  async function logout() {
    await supabase.auth.signOut();
    setState("out");
    window.location.href = "/";
  }

  if (state === "in") {
    return (
      <>
        <Link href="/teams" className="nav-btn">Unit</Link>
        <button className="nav-btn-ghost nav-auth-logout" onClick={logout}>
          Log out
        </button>
      </>
    );
  }
  if (state === "out") {
    return (
      <>
        <Link href="/login" className="nav-btn">Login</Link>
        <Link href="/login" className="nav-btn-ghost">Register</Link>
      </>
    );
  }
  return null;
}