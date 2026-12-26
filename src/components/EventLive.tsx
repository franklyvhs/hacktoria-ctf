"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";

type Event = {
  id: string;
  slug: string;
  name: string;
  status: "live" | "writeups" | "finalized";
  starts_at: string;
  ends_at: string;
};
type Challenge = {
  id: string;
  title: string;
  description: string;
  points: number;
};
type Solve = {
  id: string;
  sub_team_id: string;
  challenge_id: string;
  first_blood: boolean;
  created_at: string;
};
type SubTeam = { id: string; name: string; team_id: string };
type Team = { id: string; name: string };

export default function EventLive({
  event,
  challenges,
  userId,
}: {
  event: Event;
  challenges: Challenge[];
  userId: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [solves, setSolves] = useState<Solve[]>([]);
  const [subTeams, setSubTeams] = useState<SubTeam[]>([]);
  const [teams, setTeams] = useState<Record<string, Team>>({});
  const [mySubTeamId, setMySubTeamId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [newSubTeamName, setNewSubTeamName] = useState("");

  const load = useCallback(async () => {
    const [solvesRes, subsRes, membersRes] = await Promise.all([
      supabase.from("solves").select("*").in("challenge_id", challenges.map((c) => c.id)),
      supabase
        .from("sub_teams")
        .select("id, name, team_id, team:teams!inner(id, name)")
        .eq("event_id", event.id),
      userId
        ? supabase
            .from("sub_team_members")
            .select("sub_team_id, sub_teams!inner(event_id)")
            .eq("user_id", userId)
            .eq("sub_teams.event_id", event.id)
        : Promise.resolve({ data: [] as { sub_team_id: string }[] }),
    ]);
    setSolves(solvesRes.data ?? []);
    const subs = (subsRes.data ?? []) as unknown as (SubTeam & { team: Team })[];
    setSubTeams(subs.map(({ id, name, team_id }) => ({ id, name, team_id })));
    const teamMap: Record<string, Team> = {};
    for (const s of subs) if (s.team) teamMap[s.team_id] = s.team;
    setTeams(teamMap);
    if (membersRes.data?.length) setMySubTeamId(membersRes.data[0].sub_team_id);
  }, [supabase, challenges, event.id, userId]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`event-${event.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "solves", filter: `challenge_id=in.(${challenges.map((c) => c.id).join(",")})` },
        (payload: RealtimePostgresChangesPayload<Solve>) => {
          if (payload.new) setSolves((prev) => [...prev, payload.new as Solve]);
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "sub_team_members" },
        () => load()
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, event.id, challenges, load]);

  const subTeamById = useMemo(
    () => Object.fromEntries(subTeams.map((s) => [s.id, s])),
    [subTeams]
  );
  const subTeamName = (id: string) => {
    const s = subTeamById[id];
    if (!s) return "Unknown";
    const team = teams[s.team_id];
    return team ? `${team.name} / ${s.name}` : s.name;
  };

  // Per sub-team progress
  const totalPoints = challenges.reduce((a, c) => a + c.points, 0);
  const progress = useMemo(() => {
    const map = new Map<string, { points: number; solves: number }>();
    for (const s of solves) {
      const ch = challenges.find((c) => c.id === s.challenge_id);
      const cur = map.get(s.sub_team_id) ?? { points: 0, solves: 0 };
      cur.points += ch?.points ?? 0;
      cur.solves += 1;
      map.set(s.sub_team_id, cur);
    }
    return [...map.entries()].sort((a, b) => b[1].points - a[1].points);
  }, [solves, challenges]);

  const mySolves = useMemo(
    () => new Set(solves.filter((s) => s.sub_team_id === mySubTeamId).map((s) => s.challenge_id)),
    [solves, mySubTeamId]
  );

  async function submit(challengeId: string) {
    setBusy(challengeId);
    const res = await fetch("/api/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, answer: answers[challengeId] ?? "" }),
    });
    const data = await res.json();
    setBusy(null);
    if (data.needsSubTeam) { setPickerFor(challengeId); return; }
    if (data.error) { setFeedback((f) => ({ ...f, [challengeId]: data.error })); return; }
    setFeedback((f) => ({
      ...f,
      [challengeId]:
        data.result === "CORRECT" ? "Correct! Nice work." :
        data.result === "ALREADY_SOLVED" ? "Already solved by your sub-team." :
        "Wrong answer, keep digging.",
    }));
    if (data.result === "CORRECT") load();
  }

  async function pickSubTeam(subTeamId: string | null, name?: string) {
    const { error } = subTeamId
      ? await supabase.rpc("join_sub_team", { p_sub_team: subTeamId })
      : await supabase.rpc("create_sub_team", {
          p_event: event.id,
          p_team: (await supabase
            .from("team_members")
            .select("team_id")
            .eq("user_id", userId)
            .limit(1)
            .then((r) => r.data?.[0]?.team_id))!,
          p_name: name || "Alpha",
        });
    if (error) { setFeedback((f) => ({ ...f, [pickerFor!]: error.message })); return; }
    setPickerFor(null);
    await load();
    if (pickerFor) submit(pickerFor);
  }

  const eventOpen = event.status === "live";

  return (
    <>
      <h2>Scoreboard</h2>
      <section className="card">
        {progress.map(([id, p]) => {
          const isMine = id === mySubTeamId;
          return (
            <div key={id}>
              <strong style={{ color: isMine ? "var(--accent)" : undefined }}>
                {subTeamName(id)}
              </strong>{" "}
              <span className="muted">
                {p.solves}/{challenges.length} challenges &middot; {p.points}/{totalPoints} pts
              </span>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: totalPoints ? `${(p.points / totalPoints) * 100}%` : "0%" }}
                />
              </div>
            </div>
          );
        })}
        {!progress.length && <p className="muted">No solves yet. Be the first.</p>}
      </section>

      <h2>Challenges</h2>
      {challenges.map((c) => {
        const solvedByUs = mySolves.has(c.id);
        return (
          <section key={c.id} className="card">
            <h3>
              {c.title} <span className="muted">{c.points} pts</span>{" "}
              {solvedByUs && <span className="solved-mark">&#10003; solved by your sub-team</span>}
            </h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{c.description}</p>
            {eventOpen && (
              userId ? (
                <>
                  <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem" }}>
                    <input
                      placeholder="Your answer"
                      value={answers[c.id] ?? ""}
                      disabled={solvedByUs}
                      onChange={(e) => setAnswers((a) => ({ ...a, [c.id]: e.target.value }))}
                    />
                    <button disabled={solvedByUs || busy === c.id} onClick={() => submit(c.id)}>
                      Submit
                    </button>
                  </div>
                  {feedback[c.id] && (
                    <p className={solvedByUs ? "success" : "error"}>{feedback[c.id]}</p>
                  )}
                </>
              ) : (
                <p className="muted">
                  <a href="/login">Log in or register</a> to submit answers.
                </p>
              )
            )}
            {!eventOpen && event.status === "finalized" && (
              <p className="muted">Event has ended. Write-ups are below.</p>
            )}
          </section>
        );
      })}

      {/* Sub-team picker modal */}
      {pickerFor && (
        <div
          onClick={(e) => e.target === e.currentTarget && setPickerFor(null)}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
            display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50,
          }}
        >
          <div className="card" style={{ width: "26rem" }}>
            <h3>Which sub-team are you playing with?</h3>
            {subTeams.map((s) => (
              <button key={s.id} className="ghost" style={{ display: "block", margin: "0.5rem 0", width: "100%" }}
                onClick={() => pickSubTeam(s.id)}>
                {subTeamName(s.id)}
              </button>
            ))}
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
              <input placeholder="New sub-team name" value={newSubTeamName}
                onChange={(e) => setNewSubTeamName(e.target.value)} />
              <button onClick={() => pickSubTeam(null, newSubTeamName)}>Create</button>
            </div>
          </div>
        </div>
      )}
      {!eventOpen && event.status !== "finalized" && (
        <p className="muted">Event is closed for submissions.</p>
      )}
      <button className="ghost" onClick={() => router.refresh()}>Refresh</button>
    </>
  );
}
