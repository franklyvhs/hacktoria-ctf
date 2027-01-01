"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

/**
 * Homepage CTAs: Login/Register for visitors, nothing once signed in
 * (the top bar then carries Team / Log out).
 */
export default function HeroActions() {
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

  if (state !== "out") return null;
  return (
    <div className="hero-actions">
      <Link href="/login" className="btn-large">Login</Link>
      <Link href="/login" className="btn-ghost-large">Register</Link>
    </div>
  );
}