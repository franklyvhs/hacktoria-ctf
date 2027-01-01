"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function TeamsClient() {
  const supabase = createClient();
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"error" | "success">("error");
  const [teamSlug, setTeamSlug] = useState<string | null>(null);
  const [checkedAuth, setCheckedAuth] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  const loadTeam = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setUserId(user?.id ?? null);
    setCheckedAuth(true);
    if (!user) return;
    const { data } = await supabase
      .from("team_members")
      .select("team_id, team:teams!inner(slug)")
      .eq("user_id", user.id)
      .limit(1);
    if (data?.[0]) {
      const team = Array.isArray(data[0].team)
        ? (data[0].team as { slug: string }[])[0]
        : (data[0].team as { slug: string });
      setTeamSlug(team?.slug ?? null);
    }
  }, [supabase]);

  useEffect(() => { loadTeam(); }, [loadTeam]);

  async function registerTeam() {
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
    const { data, error } = await supabase.rpc("register_team", { p_name: name, p_slug: slug });
    if (error) { setMessageKind("error"); setMessage(error.message); return; }
    setMessageKind("success");
    setMessage("Team registered. You are the admin.");
    router.push(`/teams/${slug}`);
  }

  async function joinTeam() {
    const { error } = await supabase.rpc("join_team", { p_invite_code: code.trim() });
    if (error) { setMessageKind("error"); setMessage(error.message); return; }
    setMessageKind("success");
    setMessage("Joined! Head to an event to play.");
    loadTeam();
  }

  return (
    <>
      <h1 className="kicker">// Teams</h1>
      <p className="muted">
        Teams are permanent groups of agents. For each event, up to five
        team members form a sub-team to play. Create a team, or join one
        with an invite code.
      </p>
      {checkedAuth && !userId ? (
        <div className="card">
          <p className="muted">
            You need to be logged in first.{" "}
            <Link href="/login">Get your login link</Link>.
          </p>
        </div>
      ) : teamSlug ? (
        <div className="card">
          <p className="success">
            You are on a team.{" "}
            View and manage it on the{" "}
            <Link href={`/teams/${teamSlug}`}>team page</Link>.
          </p>
        </div>
      ) : (
        <>
          <section className="card">
            <h2>Create a team</h2>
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
          <section className="card">
            <h2>Join a team</h2>
            <p className="muted">
              Got an invite code from your team admin? Enter it here and
              you&apos;re in.
            </p>
            <div className="form-row">
              <input placeholder="Invite code" value={code} onChange={(e) => setCode(e.target.value)} />
              <button onClick={joinTeam}>Join team</button>
            </div>
          </section>
        </>
      )}
      {message && <p className={messageKind === "error" ? "error" : "success"}>{message}</p>}
    </>
  );
}