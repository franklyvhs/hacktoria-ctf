"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import ScoreHistory from "@/components/ScoreHistory";
import Markdown from "@/components/Markdown";
import WriteupEditor from "@/components/WriteupEditor";

type Event = {
  id: string;
  slug: string;
  name: string;
  status: "draft" | "live" | "writeups" | "finalized";
  starts_at: string;
  ends_at: string;
  writeup_bonus_perfect?: number;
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

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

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
  const [solves, setSolves] = useState<Solve[]>([]);
  const [subTeams, setSubTeams] = useState<SubTeam[]>([]);
  const [teamNames, setTeamNames] = useState<Record<string, string>>({});
  const [mySubTeamId, setMySubTeamId] = useState<string | null>(null);
  const [myTeamId, setMyTeamId] = useState<string | null>(null);
  const [myTeamAdmin, setMyTeamAdmin] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [newSubTeamName, setNewSubTeamName] = useState("");
  const [writeups, setWriteups] = useState<Row[]>([]);
  const [myWriteup, setMyWriteup] = useState<Row | null>(null);
  const [writeupDraft, setWriteupDraft] = useState("");
  const [writeupMsg, setWriteupMsg] = useState("");
  const [writeupBusy, setWriteupBusy] = useState(false);
  const [adjBySquad, setAdjBySquad] = useState<Record<string, number>>({});

  const load = useCallback(async () => {
    const solvesRes = await supabase
      .from("solves")
      .select("*")
      .in("challenge_id", challenges.map((c) => c.id));
    setSolves((solvesRes.data as unknown as Solve[]) ?? []);

    // My team + admin flag.
    let myTeamIdLocal: string | null = null;
    let myTeamAdmin = false;
    if (userId) {
      const teamRes = await supabase
        .from("team_members")
        .select("team_id, role")
        .eq("user_id", userId)
        .limit(1);
      const teamRows = (teamRes.data ?? []) as unknown as Row[];
      myTeamIdLocal = teamRows.length ? teamRows[0].team_id : null;
      myTeamAdmin = teamRows.length ? teamRows[0].role === "admin" : false;
    }
    setMyTeamId(myTeamIdLocal);
    setMyTeamAdmin(myTeamAdmin);

    // Squads are team-level: show the ones that already solved something here
    // (scoreboard) plus my own team's squads (join picker).
    const solvedIds = Array.from(
      new Set(((solvesRes.data ?? []) as unknown as Solve[]).map((s) => s.sub_team_id))
    );
    const mySquadIds = myTeamIdLocal
      ? (((
          await supabase.from("squads").select("id").eq("team_id", myTeamIdLocal)
        ).data ?? []) as unknown as Row[]).map((s) => s.id)
      : [];
    const allIds = Array.from(new Set([...solvedIds, ...mySquadIds]));
    const subsRes = allIds.length
      ? await supabase.from("squads").select("id, name, team_id").in("id", allIds)
      : { data: [] as Row[] | null };
    const subs = ((subsRes.data ?? []) as unknown as Row[]);
    setSubTeams(
      subs.map((s) => ({ id: s.id, name: s.name, team_id: s.team_id }))
    );
    // Write-ups for this event: RLS shows squad members their own squad's
    // write-up during the window, and everyone everything once finalized.
    const wRows: Row[] = [];
    if (event.status === "writeups" || event.status === "finalized") {
      const wRes = await supabase.from("write_ups").select("*").eq("event_id", event.id);
      wRows.push(...((wRes.data ?? []) as unknown as Row[]));
    }
    setWriteups(wRows);

    // Staff adjustments (write-up bonuses) for this event, per squad.
    // RLS: squads see their own once graded; everyone once finalized.
    if (allIds.length) {
      const adjRes = await supabase
        .from("score_adjustments")
        .select("sub_team_id, points, write_ups!inner(event_id)")
        .in("sub_team_id", allIds)
        .eq("write_ups.event_id", event.id);
      const adj: Record<string, number> = {};
      for (const a of ((adjRes.data ?? []) as unknown as Row[])) {
        if (a.sub_team_id == null) continue;
        adj[String(a.sub_team_id)] = (adj[String(a.sub_team_id)] ?? 0) + (Number(a.points) || 0);
      }
      setAdjBySquad(adj);
    }

    const teamIds = Array.from(
      new Set([...subs.map((s) => s.team_id), ...wRows.map((w) => String(w.team_id))])
    );
    const names: Record<string, string> = {};
    if (teamIds.length) {
      const teamsRes = await supabase.from("teams").select("id, name").in("id", teamIds);
      for (const t of (teamsRes.data ?? []) as unknown as Row[]) names[t.id] = t.name;
    }
    setTeamNames(names);

    if (userId) {
      const myRes = await supabase
        .from("squad_members")
        .select("sub_team_id")
        .eq("user_id", userId);
      const mine = (myRes.data ?? []) as unknown as Row[];
      const mySquad = mine.length ? String(mine[0].sub_team_id) : null;
      setMySubTeamId(mySquad);
      setMyWriteup(
        mySquad ? (wRows.find((w) => String(w.sub_team_id) === mySquad) ?? null) : null
      );
    } else {
      setMySubTeamId(null);
    }
  }, [supabase, challenges, event.id, userId]);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(`event-${event.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "solves",
          filter: `challenge_id=in.(${challenges.map((c) => c.id).join(",")})`,
        },
        (payload: { new: Row }) => {
          if (payload.new) setSolves((prev) => [...prev, payload.new as Solve]);
        }
      )
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "squad_members" }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [supabase, event.id, challenges, load]);

  const subTeamName = useCallback(
    (id: string) => {
      const s = subTeams.find((t) => t.id === id);
      if (!s) return "Unknown";
      const team = teamNames[s.team_id];
      return team ? `${team} / ${s.name}` : s.name;
    },
    [subTeams, teamNames]
  );

  const totalPoints =
    challenges.reduce((a, c) => a + c.points, 0) +
    (event.writeup_bonus_perfect ?? 0);
  const progress = useMemo(() => {
    const map = new Map<string, { points: number; solves: number }>();
    for (const s of solves) {
      const ch = challenges.find((c) => c.id === s.challenge_id);
      const cur = map.get(s.sub_team_id) ?? { points: 0, solves: 0 };
      cur.points += ch?.points ?? 0;
      cur.solves += 1;
      map.set(s.sub_team_id, cur);
    }
    for (const [id, pts] of Object.entries(adjBySquad)) {
      const cur = map.get(id) ?? { points: 0, solves: 0 };
      cur.points += pts;
      map.set(id, cur);
    }
    const entries: [string, { points: number; solves: number }][] = [];
    map.forEach((value, key) => entries.push([key, value]));
    entries.sort((a, b) => b[1].points - a[1].points);
    return entries;
  }, [solves, challenges, adjBySquad]);

  const mySolves = useMemo(
    () =>
      new Set(
        solves.filter((s) => s.sub_team_id === mySubTeamId).map((s) => s.challenge_id)
      ),
    [solves, mySubTeamId]
  );

  async function submit(challengeId: string) {
    setBusy(challengeId);
    try {
      const res = await fetch("/api/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, answer: answers[challengeId] ?? "" }),
      });
      const data = await res.json();
      if (data.needsSubTeam) { setPickerFor(challengeId); return; }
      if (data.error) { setFeedback((f) => ({ ...f, [challengeId]: data.error })); return; }
      setFeedback((f) => ({
        ...f,
        [challengeId]:
          data.result === "CORRECT" ? "Correct! Nice work." :
          data.result === "ALREADY_SOLVED" ? "Already solved by your squad." :
          "Wrong answer, keep digging.",
      }));
      if (data.result === "CORRECT") load();
    } finally {
      setBusy(null);
    }
  }

  async function pickSubTeam(squadId: string | null, name?: string) {
    const { error } = squadId
      ? await supabase.rpc("join_squad", { p_squad: squadId })
      : await supabase.rpc("create_squad", {
          p_team: await getMyTeamId(),
          p_name: name || "Squad",
        });
    if (error) { setFeedback((f) => ({ ...f, [pickerFor!]: error.message })); return; }
    const forChallenge = pickerFor;
    setPickerFor(null);
    await load();
    if (forChallenge) submit(forChallenge);
  }

  async function getMyTeamId(): Promise<string> {
    const res = await supabase
      .from("team_members")
      .select("team_id")
      .eq("user_id", userId)
      .limit(1);
    const rows = (res.data ?? []) as unknown as Row[];
    if (!rows.length) throw new Error("Join a team first");
    return rows[0].team_id;
  }

  // Submit the squad's write-up for this event (any squad member, only
  // during the write-ups window; locked at first submission).
  async function submitWriteup() {
    if (!myTeamId || !mySubTeamId) return;
    const content = writeupDraft;
    if (!content.trim()) {
      setWriteupMsg("Write something before submitting.");
      return;
    }
    setWriteupBusy(true);
    try {
      const { error } = await supabase.from("write_ups").upsert(
        {
          event_id: event.id,
          team_id: myTeamId,
          sub_team_id: mySubTeamId,
          content,
          file_path: (myWriteup?.file_path as string | null) ?? null,
        },
        { onConflict: "event_id,sub_team_id" }
      );
      if (error) {
        setWriteupMsg(error.message);
        return;
      }
      setWriteupMsg("Write-up saved.");
      load();
    } finally {
      setWriteupBusy(false);
    }
  }

  async function downloadWriteup(w: Row) {
    if (!w.file_path) return;
    const { data, error } = await supabase.storage
      .from("writeups")
      .createSignedUrl(w.file_path, 3600);
    if (error || !data) return;
    window.open(data.signedUrl, "_blank", "noopener");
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

      <ScoreHistory
        solves={solves}
        challenges={challenges}
        startsAt={event.starts_at}
        endsAt={event.ends_at}
        subTeamName={subTeamName}
        mySubTeamId={mySubTeamId}
      />

      <h2>Challenges</h2>
      {challenges.map((c) => {
        const solvedByUs = mySolves.has(c.id);
        return (
          <section key={c.id} className="card">
            <h3>
              {c.title}{" "}
              <span className="muted" style={{ opacity: 0.7 }}>
                {"// "}
                {c.points} pts
              </span>{" "}
              {solvedByUs && <span className="solved-mark">&#10003; solved by your squad</span>}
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

      {event.status === "writeups" && (
        <>
          <h2>Write-up</h2>
          <p className="muted">
            Submit a write-up for bonus points. Amount of points depends on
            quality of write-up. Will be hand checked by staff.
          </p>
          {!userId ? (
            <p className="muted">
              <a href="/login">Log in</a> to write your team's write-up.
            </p>
          ) : !myTeamId ? (
            <p className="muted">Join a team to submit a write-up.</p>
          ) : !mySubTeamId ? (
            <p className="muted">Join a squad to submit your squad's write-up.</p>
          ) : mySolves.size < challenges.length ? (
            <p className="muted">
              Write-up unlocks when your squad solves every challenge (
              {mySolves.size}/{challenges.length}).
            </p>
          ) : myWriteup ? (
            <section className="card">
              <h3>
                Squad write-up{" "}
                <span className="solved-mark">&#10003; submitted</span>
              </h3>
              <p className="muted">
                Your write-up is in and locked. Hacktoria staff will review it
                and award bonus points before the event is finalized.
              </p>
              <Markdown text={String(myWriteup.content ?? "")} />
              {myWriteup.file_path &&
                (userId ? (
                  <button className="ghost" onClick={() => downloadWriteup(myWriteup)}>
                    Download attachment
                  </button>
                ) : null)}
            </section>
          ) : (
            <section className="card">
              <h3>Squad write-up</h3>
              <WriteupEditor
                value={writeupDraft}
                onChange={setWriteupDraft}
                eventId={event.id}
                teamId={myTeamId}
              />
              <div style={{ marginTop: "0.75rem" }}>
                <button disabled={writeupBusy} onClick={submitWriteup}>
                  Submit write-up
                </button>
              </div>
              {writeupMsg && <p className="muted">{writeupMsg}</p>}
            </section>
          )}
        </>
      )}

      {event.status === "finalized" && writeups.some((w) => w.grade !== "denied") && (
        <>
          <h2>Write-ups</h2>
          {writeups
            .filter((w) => w.grade !== "denied")
            .map((w) => {
            return (
              <section key={w.id} className="card">
                <h3>
                  {subTeamName(String(w.sub_team_id))}{" "}
                  <span className="muted small">
                    ({teamNames[String(w.team_id)] ?? "Team"})
                  </span>
                </h3>
                {w.grade && (
                  <p>
                    <span className={w.grade === "denied" ? "muted" : "solved-mark"}>
                      {w.grade === "denied"
                        ? "Denied: no bonus"
                        : `Graded: ${String(w.grade)} (+${String(w.bonus_points)} pts)`}
                    </span>
                  </p>
                )}
                {w.content && <Markdown text={String(w.content)} />}
                {w.file_path &&
                  (userId ? (
                    <button className="ghost" onClick={() => downloadWriteup(w)}>
                      Download attachment
                    </button>
                  ) : (
                    <p className="muted">
                      <a href="/login">Log in</a> to download the attachment.
                    </p>
                  ))}
              </section>
            );
          })}
        </>
      )}

      {pickerFor && (
        <div
          onClick={(e) => e.target === e.currentTarget && setPickerFor(null)}
          style={{
            position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
            display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50,
          }}
        >
          <div className="card" style={{ width: "26rem" }}>
            <h3>Join a squad first before submitting an answer.</h3>
            {myTeamId === null ? (
              <p className="muted">Join a team first, then pick a squad here.</p>
            ) : (
              <>
                {subTeams
                  .filter((s) => s.team_id === myTeamId)
                  .map((s) => (
                    <button key={s.id} className="ghost" style={{ display: "block", margin: "0.5rem 0", width: "100%" }}
                      onClick={() => pickSubTeam(s.id)}>
                      {s.name}
                    </button>
                  ))}
                {!subTeams.some((s) => s.team_id === myTeamId) && (
                  <p className="muted">Your team has no squads yet.</p>
                )}
              </>
            )}
            {myTeamAdmin && (
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "1rem" }}>
                <input placeholder="New squad name" value={newSubTeamName}
                  onChange={(e) => setNewSubTeamName(e.target.value)} />
                <button onClick={() => pickSubTeam(null, newSubTeamName)}>Create</button>
              </div>
            )}
          </div>
        </div>
      )}
      {!eventOpen && event.status !== "finalized" && (
        <p className="muted">Event is closed for submissions.</p>
      )}
    </>
  );
}