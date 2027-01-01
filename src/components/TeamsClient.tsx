"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Phase = "checking" | "anon" | "teamless" | "onTeam";

/**
 * Create/join panels for the teams page. Rendered only for logged-in
 * players who are not on a team. Logged-out visitors see just the
 * directory (the nav's Login/Register buttons handle sign-in), and
 * players on a team see just the directory with their card highlighted.
 * Nothing renders until both the auth and membership checks resolve,
 * so panels never flash in and out.
 */
export default function TeamsClient() {
  const supabase = createClient();
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"error" | "success">("error");
  const [phase, setPhase] = useState<Phase>("checking");

  // Resolve the full auth + membership state in one pass.
  const loadTeam = useCallback(async (): Promise<string | null> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setPhase("anon"); return null; }
    const { data } = await supabase
      .from("team_members")
      .select("team_id, team:teams!inner(slug)")
      .eq("user_id", user.id)
      .limit(1);
    const row = (data ?? [])[0] as { team?: { slug?: string } | { slug?: string }[] } | undefined;
    const team = Array.isArray(row?.team) ? row?.team?.[0] : row?.team;
    if (team?.slug) { setPhase("onTeam"); return team.slug; }
    setPhase("teamless");
    return null;
  }, [supabase]);

  useEffect(() => { loadTeam(); }, [loadTeam]);

  async function registerTeam() {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const { error } = await supabase.rpc("register_team", { p_name: name, p_slug: slug });
    if (error) { setMessageKind("error"); setMessage(error.message); return; }
    setPhase("onTeam");
    router.push(`/teams/${slug}`);
  }

  async function joinTeam() {
    const { error } = await supabase.rpc("join_team", { p_invite_code: code.trim() });
    if (error) { setMessageKind("error"); setMessage(error.message); return; }
    const slug = await loadTeam();
    router.push(`/teams/${slug ?? ""}`);
  }

  if (phase !== "teamless") return null;

  return (
    <>
      <h2>Create a team</h2>
      <section className="card">
        <p className="muted">
          Starting something new? Register a team and become its admin:
          you get the invite code, logo and bio controls. Give your team
          a name people will remember.
        </p>
        <div className="form-row">
          <input placeholder="Team name" value={name} onChange={(e) => setName(e.target.value)} />
          <button onClick={registerTeam}>Create team</button>
        </div>
      </section>
      <h2>Join a team</h2>
      <section className="card">
        <p className="muted">
          Got an invite code from your team admin? Enter it here and you&apos;re in.
        </p>
        <div className="form-row">
          <input placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} />
          <button onClick={joinTeam}>Join team</button>
        </div>
      </section>
      {message && <p className={messageKind === "error" ? "error" : "success"}>{message}</p>}
    </>
  );
}
