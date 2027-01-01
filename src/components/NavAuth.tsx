"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import DiscordIcon from "@/components/DiscordIcon";

/**
 * Top-bar auth state: Login + Discord links when logged out,
 * Team + Log out when logged in. The Team button goes straight to
 * the user's team page, or the create/join page if they have no team.
 */
export default function NavAuth() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();
  const [state, setState] = useState<"checking" | "in" | "out">("checking");
  const [teamHref, setTeamHref] = useState("/teams");

  async function resolveTeamHref(userId: string) {
    try {
      const { data } = await supabase
        .from("team_members")
        .select("team:teams!inner(slug)")
        .eq("user_id", userId)
        .limit(1);
      const row = (data ?? [])[0] as { team?: { slug?: string } | { slug?: string }[] } | undefined;
      const team = Array.isArray(row?.team) ? row?.team?.[0] : row?.team;
      setTeamHref(team?.slug ? `/teams/${team.slug}` : "/teams");
    } catch {
      setTeamHref("/teams");
    }
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setState(user ? "in" : "out");
      if (user) resolveTeamHref(user.id);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user;
      setState(user ? "in" : "out");
      if (user) resolveTeamHref(user.id);
      else setTeamHref("/teams");
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase]);

  async function logout() {
    await supabase.auth.signOut();
    setState("out");
    router.push("/");
  }

  if (state === "in") {
    return (
      <>
        <Link href={teamHref} className="nav-btn">Team</Link>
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
        <a
        className="nav-btn-ghost cta-discord"
        href="https://discord.gg/WyjtaBKGcz"
        target="_blank"
        rel="noopener noreferrer"
      >
        <DiscordIcon /> Discord
      </a>
      </>
    );
  }
  return null;
}
