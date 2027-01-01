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
  const [writeupDraft, setWriteupDraft] = useState<Record<string, string>>({});
  const [writeupFile, setWriteupFile] = useState<Record<string, File | undefined>>({});
  const [writeupMsg, setWriteupMsg] = useState<Record<string, string>>({});
  const [writeupBusy, setWriteupBusy] = useState<string | null>(null);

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
    const teamIds = Array.from(new Set(subs.map((s) => s.team_id)));
    const names: Record<string, string> = {};
    if (teamIds.length) {
      const teamsRes = await supabase.from("teams").select("id, name").in("id", teamIds);
      for (const t of (teamsRes.data ?? []) as unknown as Row[]) names[t.id] = t.name;
    }
    setTeamNames(names);

    // Write-ups: own (or all, once finalized) for this event.
    const subIds = subs.map((s) => s.id);
    if (subIds.length && (event.status === "writeups" || event.status === "finalized")) {
      const wRes = await supabase.from("write_ups").select("*").in("sub_team_id", subIds);
      setWriteups((wRes.data ?? []) as unknown as Row[]);
    } else {
      setWriteups([]);
    }

    if (userId) {
      const myRes = await supabase
        .from("squad_members")
        .select("sub_team_id")
        .eq("user_id", userId);
      const mine = (myRes.data ?? []) as unknown as Row[];
      setMySubTeamId(mine.length ? mine[0].sub_team_id : null);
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
    const entries: [string, { points: number; solves: number }][] = [];
    map.forEach((value, key) => entries.push([key, value]));
    entries.sort((a, b) => b[1].points - a[1].points);
    return entries;
  }, [solves, challenges]);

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

  // Submit or update a write-up for one challenge (only during the write-ups window).
  async function submitWriteup(challengeId: string) {
    if (!mySubTeamId) return;
    const content = writeupDraft[challengeId] ?? "";
    const file = writeupFile[challengeId];
    if (!content.trim() && !file) {
      setWriteupMsg((m) => ({ ...m, [challengeId]: "Write something or attach a file." }));
      return;
    }
    setWriteupBusy(challengeId);
    try {
      let filePath: string | null = null;
      if (file) {
        filePath = `${event.id}/${mySubTeamId}/${challengeId}/${file.name.replace(/[^\w.\-() ]+/g, "_")}`;
        const { error: upErr } = await supabase.storage
          .from("writeups")
          .upload(filePath, file, { upsert: true });
        if (upErr) {
          setWriteupMsg((m) => ({ ...m, [challengeId]: upErr.message }));
          return;
        }
      }
      const existing = writeups.find(
        (w) => w.challenge_id === challengeId && w.sub_team_id === mySubTeamId
      );
      const { error } = await supabase.from("write_ups").upsert(
        {
          sub_team_id: mySubTeamId,
          challenge_id: challengeId,
          content,
          file_path: filePath ?? (existing?.file_path as string | null) ?? null,
        },
        { onConflict: "sub_team_id,challenge_id" }
      );
      if (error) {
        setWriteupMsg((m) => ({ ...m, [challengeId]: error.message }));
        return;
      }
      setWriteupMsg((m) => ({ ...m, [challengeId]: "Write-up saved." }));
      setWriteupFile((f) => ({ ...f, [challengeId]: undefined }));
      load();
    } finally {
      setWriteupBusy(null);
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
              {c.title} <span className="muted">{c.points} pts</span>{" "}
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
          <h2>Write-ups</h2>
          <p className="muted">
            Submit a write-up for each challenge your squad solved. Bonus points
            are awarded by Hacktoria staff after review.
          </p>
          {mySubTeamId ? (
            challenges
              .filter((c) => mySolves.has(c.id))
              .map((c) => {
                const existing = writeups.find(
                  (w) => w.challenge_id === c.id && w.sub_team_id === mySubTeamId
                );
                return (
                  <section key={c.id} className="card">
                    <h3>
                      {c.title}{" "}
                      {existing && (
                        <span className="solved-mark">&#10003; submitted</span>
                      )}
                    </h3>
                    <WriteupEditor
                      value={writeupDraft[c.id] ?? (existing?.content as string) ?? ""}
                      onChange={(v) => setWriteupDraft((d) => ({ ...d, [c.id]: v }))}
                      uploadPath={`${event.id}/${mySubTeamId}/${c.id}`}
                    />
                    <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", alignItems: "center" }}>
                      <input
                        type="file"
                        onChange={(e) =>
                          setWriteupFile((f) => ({ ...f, [c.id]: e.target.files?.[0] }))
                        }
                      />
                      <button
                        disabled={writeupBusy === c.id}
                        onClick={() => submitWriteup(c.id)}
                      >
                        {existing ? "Update write-up" : "Submit write-up"}
                      </button>
                    </div>
                    {writeupMsg[c.id] && <p className="muted">{writeupMsg[c.id]}</p>}
                    {existing?.file_path && (
                      <p className="muted">
                        Attachment on file: {String(existing.file_path).split("/").pop()}
                      </p>
                    )}
                  </section>
                );
              })
          ) : (
            <p className="muted">Only squads that played this event can submit write-ups.</p>
          )}
        </>
      )}

      {event.status === "finalized" && writeups.length > 0 && (
        <>
          <h2>Write-ups</h2>
          {writeups.map((w) => {
            const challenge = challenges.find((c) => c.id === w.challenge_id);
            return (
              <section key={w.id} className="card">
                <h3>
                  {challenge?.title ?? "Challenge"}{" "}
                  <span className="muted">
                    by {subTeamName(String(w.sub_team_id))}
                  </span>
                </h3>
                {w.grade && (
                  <p>
                    <span className="solved-mark">
                      Graded: {String(w.grade)} (+{String(w.bonus_points)} pts)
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