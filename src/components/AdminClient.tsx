"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Event = {
  id: string; slug: string; name: string; status: string;
  starts_at: string; ends_at: string; briefing: string;
  writeup_bonus_okay: number;
  writeup_bonus_decent: number;
  writeup_bonus_perfect: number;
};
type WriteUp = {
  id: string; sub_team_id: string; challenge_id: string;
  content: string | null; file_path: string | null;
  grade: string | null; bonus_points: number;
  event_id: string;
  sub_team_name: string;
  team_name: string | null;
};

export default function AdminClient() {
  const supabase = createClient();
  const [events, setEvents] = useState<Event[]>([]);
  const [writeups, setWriteups] = useState<WriteUp[]>([]);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    slug: "", name: "", briefing: "", starts_at: "", ends_at: "",
    writeup_bonus_okay: 25, writeup_bonus_decent: 50, writeup_bonus_perfect: 100,
  });
  const [challenge, setChallenge] = useState({
    event_id: "", title: "", description: "", points: 100, answer: "",
  });

  const load = useCallback(async () => {
    const [eventsRes, writeupsRes] = await Promise.all([
      supabase.from("events").select("*").order("starts_at", { ascending: false }),
      supabase
        .from("write_ups")
        .select("id, sub_team_id, challenge_id, content, file_path, grade, bonus_points, sub_teams!inner(event_id, name, team:teams(name))"),
    ]);
    setEvents((eventsRes.data as unknown as Event[]) ?? []);
    const rows = ((writeupsRes.data ?? []) as unknown as Record<string, any>[]);
    setWriteups(
      rows.map((r) => {
        const sub = Array.isArray(r.sub_teams) ? r.sub_teams[0] : r.sub_teams;
        const team = sub?.team && (Array.isArray(sub.team) ? sub.team[0] : sub.team);
        return {
          id: r.id,
          sub_team_id: r.sub_team_id,
          challenge_id: r.challenge_id,
          content: r.content,
          file_path: r.file_path,
          grade: r.grade,
          bonus_points: r.bonus_points,
          event_id: sub?.event_id,
          sub_team_name: sub?.name ?? "Unknown",
          team_name: team?.name ?? null,
        };
      })
    );
  }, [supabase]);

  useEffect(() => { load(); }, [load]);

  async function call(body: Record<string, unknown>) {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setMessage(data.error ?? "Done");
    load();
  }

  async function downloadWriteup(w: WriteUp) {
    if (!w.file_path) return;
    const { data } = await supabase.storage.from("writeups").createSignedUrl(w.file_path, 3600);
    if (data) window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <>
      <p className="kicker">// Admin</p>
      <h1>Admin</h1>
      {message && <p className="muted">{message}</p>}

      <section className="card">
        <h2>Create event</h2>
        <input placeholder="Slug (url)" value={form.slug}
          onChange={(e) => setForm({ ...form, slug: e.target.value })} />
        <input placeholder="Name" value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <textarea placeholder="Briefing" rows={4} value={form.briefing}
          onChange={(e) => setForm({ ...form, briefing: e.target.value })} />
        <input type="datetime-local" value={form.starts_at}
          onChange={(e) => setForm({ ...form, starts_at: e.target.value })} />
        <input type="datetime-local" value={form.ends_at}
          onChange={(e) => setForm({ ...form, ends_at: e.target.value })} />
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <label className="muted">Write-up bonuses:
            <input type="number" style={{ width: "4rem" }} value={form.writeup_bonus_okay}
              onChange={(e) => setForm({ ...form, writeup_bonus_okay: Number(e.target.value) })} /> okay
            <input type="number" style={{ width: "4rem" }} value={form.writeup_bonus_decent}
              onChange={(e) => setForm({ ...form, writeup_bonus_decent: Number(e.target.value) })} /> decent
            <input type="number" style={{ width: "4rem" }} value={form.writeup_bonus_perfect}
              onChange={(e) => setForm({ ...form, writeup_bonus_perfect: Number(e.target.value) })} /> perfect
          </label>
        </div>
        <button onClick={() => call({ action: "create_event", ...form })}>Create</button>
      </section>

      <section className="card">
        <h2>Add challenge</h2>
        <select value={challenge.event_id}
          onChange={(e) => setChallenge({ ...challenge, event_id: e.target.value })}>
          <option value="">Select event</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>
        <input placeholder="Title" value={challenge.title}
          onChange={(e) => setChallenge({ ...challenge, title: e.target.value })} />
        <textarea placeholder="Description" rows={3} value={challenge.description}
          onChange={(e) => setChallenge({ ...challenge, description: e.target.value })} />
        <input type="number" placeholder="Points" value={challenge.points}
          onChange={(e) => setChallenge({ ...challenge, points: Number(e.target.value) })} />
        <input placeholder="Answer (stored as HMAC hash)" value={challenge.answer}
          onChange={(e) => setChallenge({ ...challenge, answer: e.target.value })} />
        <button onClick={() => call({ action: "add_challenge", ...challenge, published: true })}>
          Add & publish
        </button>
      </section>

      <section className="card">
        <h2>Events</h2>
        {events.map((e) => (
          <div key={e.id} style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap" }}>
            <strong style={{ flex: 1 }}>{e.name}</strong>
            <span className="muted">
              {e.status} &middot; bonuses{" "}
              <input type="number" style={{ width: "3.5rem" }} value={e.writeup_bonus_okay}
                onChange={(ev) => setEvents(events.map(x => x.id === e.id ? { ...x, writeup_bonus_okay: Number(ev.target.value) } : x))} />{" / "}
              <input type="number" style={{ width: "3.5rem" }} value={e.writeup_bonus_decent}
                onChange={(ev) => setEvents(events.map(x => x.id === e.id ? { ...x, writeup_bonus_decent: Number(ev.target.value) } : x))} />{" / "}
              <input type="number" style={{ width: "3.5rem" }} value={e.writeup_bonus_perfect}
                onChange={(ev) => setEvents(events.map(x => x.id === e.id ? { ...x, writeup_bonus_perfect: Number(ev.target.value) } : x))} />
              <button className="ghost" onClick={() => call({
                action: "update_event", event_id: e.id,
                writeup_bonus_okay: e.writeup_bonus_okay,
                writeup_bonus_decent: e.writeup_bonus_decent,
                writeup_bonus_perfect: e.writeup_bonus_perfect,
              })}>Save</button>
            </span>
            <button className="ghost" onClick={() => call({ action: "set_status", event_id: e.id, status: "live" })}>Live</button>
            <button className="ghost" onClick={() => call({ action: "set_status", event_id: e.id, status: "writeups" })}>Write-ups</button>
            <button className="ghost" onClick={() => call({ action: "set_status", event_id: e.id, status: "finalized" })}>Finalize</button>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Write-up review</h2>
        {writeups.map((w) => {
          const ev = events.find((e) => e.id === w.event_id);
          const bonuses = {
            okay: ev?.writeup_bonus_okay ?? 25,
            decent: ev?.writeup_bonus_decent ?? 50,
            perfect: ev?.writeup_bonus_perfect ?? 100,
          };
          return (
            <div key={w.id} style={{ marginBottom: "1.5rem" }}>
              <strong>
                {w.team_name ? `${w.team_name} / ` : ""}{w.sub_team_name}
              </strong>{" "}
              <span className="muted">challenge {w.challenge_id.slice(0, 8)}&hellip;</span>
              {w.grade && (
                <span className="muted"> &middot; graded: {w.grade} (+{w.bonus_points})</span>
              )}
              {w.content && (
                <p style={{ whiteSpace: "pre-wrap", maxHeight: "8rem", overflow: "auto" }}>
                  {w.content}
                </p>
              )}
              {w.file_path && (
                <button className="ghost" onClick={() => downloadWriteup(w)}>
                  Attachment
                </button>
              )}
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
                <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "okay", bonus: bonuses.okay })}>Okay ({bonuses.okay})</button>
                <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "decent", bonus: bonuses.decent })}>Decent ({bonuses.decent})</button>
                <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "perfect", bonus: bonuses.perfect })}>Perfect ({bonuses.perfect})</button>
              </div>
            </div>
          );
        })}
        {!writeups.length && <p className="muted">No write-ups yet.</p>}
      </section>
    </>
  );
}