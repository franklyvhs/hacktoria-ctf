"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import DiscordIcon from "@/components/DiscordIcon";

/**
 * Homepage CTAs: Login for visitors plus the Discord CTA (always shown;
 * the top bar carries Team / Log out once signed in).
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

  if (state === "checking") return null;
  return (
    <div className="hero-actions">
      {state === "out" && <Link href="/login" className="btn-large">Login</Link>}
      <a
        className="btn-ghost-large cta-discord"
        href="https://discord.gg/WyjtaBKGcz"
        target="_blank"
        rel="noopener noreferrer"
      >
        <DiscordIcon /> Discord
      </a>
    </div>
  );
}