"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Event = {
  id: string; slug: string; name: string; status: string;
  starts_at: string; ends_at: string; briefing: string;
};
type WriteUp = {
  id: string; sub_team_id: string; challenge_id: string;
  content_url: string; grade: string | null;
};

export default function AdminClient() {
  const supabase = createClient();
  const [events, setEvents] = useState<Event[]>([]);
  const [writeups, setWriteups] = useState<WriteUp[]>([]);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    slug: "", name: "", briefing: "", starts_at: "", ends_at: "",
  });
  const [challenge, setChallenge] = useState({
    event_id: "", title: "", description: "", points: 100, answer: "",
  });

  const load = useCallback(async () => {
    const [eventsRes, writeupsRes] = await Promise.all([
      supabase.from("events").select("*").order("starts_at", { ascending: false }),
      supabase.from("write_ups").select("*"),
    ]);
    setEvents((eventsRes.data as unknown as Event[]) ?? []);
    setWriteups((writeupsRes.data as unknown as WriteUp[]) ?? []);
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

  return (
    <>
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
          <div key={e.id} style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.5rem" }}>
            <strong style={{ flex: 1 }}>{e.name}</strong>
            <span className="muted">{e.status}</span>
            <button className="ghost" onClick={() => call({ action: "set_status", event_id: e.id, status: "live" })}>Live</button>
            <button className="ghost" onClick={() => call({ action: "set_status", event_id: e.id, status: "writeups" })}>Write-ups</button>
            <button className="ghost" onClick={() => call({ action: "set_status", event_id: e.id, status: "finalized" })}>Finalize</button>
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Write-up review</h2>
        {writeups.map((w) => (
          <div key={w.id} style={{ marginBottom: "1rem" }}>
            <a href={w.content_url} target="_blank" rel="noreferrer">{w.content_url}</a>
            <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
              <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "okay", bonus: 25 })}>Okay (25)</button>
              <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "decent", bonus: 50 })}>Decent (50)</button>
              <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "perfect", bonus: 100 })}>Perfect (100)</button>
            </div>
          </div>
        ))}
        {!writeups.length && <p className="muted">No write-ups yet.</p>}
      </section>
    </>
  );
}
