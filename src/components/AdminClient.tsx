"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_CONTENT, type ContentKey } from "@/lib/content";

type Event = {
  id: string; slug: string; name: string; status: string;
  starts_at: string; ends_at: string; briefing: string;
  writeup_bonus_okay: number;
  writeup_bonus_decent: number;
  writeup_bonus_perfect: number;
};
type Challenge = {
  id: string; event_id: string; title: string;
  description: string; points: number; published: boolean;
};
type WriteUp = {
  id: string; sub_team_id: string; challenge_id: string;
  content: string | null; file_path: string | null;
  grade: string | null; bonus_points: number;
  event_id: string;
  sub_team_name: string;
  team_name: string | null;
};

type EventForm = {
  slug: string; name: string; briefing: string;
  starts_at: string; ends_at: string;
  writeup_bonus_okay: number; writeup_bonus_decent: number; writeup_bonus_perfect: number;
};

const emptyEventForm: EventForm = {
  slug: "", name: "", briefing: "", starts_at: "", ends_at: "",
  writeup_bonus_okay: 25, writeup_bonus_decent: 50, writeup_bonus_perfect: 100,
};

/** ISO timestamp -> value for a datetime-local input (local time). */
function toLocalInput(iso: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDate(iso: string): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function AdminClient() {
  const supabase = createClient();
  const [events, setEvents] = useState<Event[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [writeups, setWriteups] = useState<WriteUp[]>([]);
  const [message, setMessage] = useState("");
  const [messageOk, setMessageOk] = useState(true);
  const [loaded, setLoaded] = useState(false);

  // Event authoring: shared form for create and edit.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState<EventForm>(emptyEventForm);

  // Challenge authoring.
  const [challengeEventId, setChallengeEventId] = useState("");
  const [tab, setTab] = useState<"events" | "challenges" | "content" | "writeups">("events");
  const [newChallenge, setNewChallenge] = useState({ title: "", description: "", points: 100, answer: "" });
  const [editedChallenges, setEditedChallenges] = useState<Record<string, { title: string; description: string; points: number; answer: string }>>({});

  // Content pages.
  const [contentKey, setContentKey] = useState<ContentKey>("home_hero_sub");
  const [contentBody, setContentBody] = useState("");
  const [contentDirty, setContentDirty] = useState(false);

  const load = useCallback(async () => {
    const [eventsRes, challengesRes, writeupsRes, contentRes] = await Promise.all([
      supabase.from("events").select("*").order("starts_at", { ascending: false }),
      supabase.from("challenges").select("id, event_id, title, description, points, published").order("created_at"),
      supabase
        .from("write_ups")
        .select("id, sub_team_id, challenge_id, content, file_path, grade, bonus_points, sub_teams!inner(event_id, name, team:teams(name))"),
      supabase.from("site_content").select("key, content"),
    ]);
    setEvents((eventsRes.data as unknown as Event[]) ?? []);
    setChallenges((challengesRes.data as unknown as Challenge[]) ?? []);
    const rows = ((writeupsRes.data ?? []) as unknown as Record<string, any>[]);
    setWriteups(
      rows.map((r) => {
        const sub = Array.isArray(r.sub_teams) ? r.sub_teams[0] : r.sub_teams;
        const team = sub?.team && (Array.isArray(sub.team) ? sub.team[0] : sub.team);
        return {
          id: r.id as string,
          sub_team_id: r.sub_team_id as string,
          challenge_id: r.challenge_id as string,
          content: r.content as string | null,
          file_path: r.file_path as string | null,
          grade: r.grade as string | null,
          bonus_points: r.bonus_points as number,
          event_id: sub?.event_id as string,
          sub_team_name: sub?.name ?? "Unknown",
          team_name: team?.name ?? null,
        };
      })
    );
    const contentRows = ((contentRes.data ?? []) as unknown as { key: string; content: string }[]);
    const current = contentRows.find((r) => r.key === contentKey);
    setContentBody(current?.content ?? DEFAULT_CONTENT[contentKey].body);
    setContentDirty(false);
    setLoaded(true);
  }, [supabase, contentKey]);

  useEffect(() => { setLoaded(false); load(); }, [load]);

  async function call(body: Record<string, unknown>, successText = "Saved") {
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setMessageOk(!data.error);
    setMessage(data.error ?? successText);
    load();
  }

  function flash(text: string, ok = true) {
    setMessageOk(ok);
    setMessage(text);
  }

  function startCreate() {
    setEditingId(null);
    setEventForm(emptyEventForm);
  }

  function startEdit(e: Event) {
    setEditingId(e.id);
    setEventForm({
      slug: e.slug,
      name: e.name,
      briefing: e.briefing ?? "",
      starts_at: toLocalInput(e.starts_at),
      ends_at: toLocalInput(e.ends_at),
      writeup_bonus_okay: e.writeup_bonus_okay,
      writeup_bonus_decent: e.writeup_bonus_decent,
      writeup_bonus_perfect: e.writeup_bonus_perfect,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function saveEvent() {
    if (!eventForm.slug || !eventForm.name || !eventForm.starts_at || !eventForm.ends_at) {
      flash("Slug, name, start and end are all required.", false);
      return;
    }
    if (editingId) {
      call({ action: "update_event", event_id: editingId, ...eventForm }, "Event updated");
    } else {
      call({ action: "create_event", ...eventForm }, "Event created");
    }
  }

  function editChallenge(c: Challenge) {
    setEditedChallenges((prev) => ({
      ...prev,
      [c.id]: prev[c.id] ?? { title: c.title, description: c.description, points: c.points, answer: "" },
    }));
  }

  function setChallengeEdit(id: string, patch: Partial<{ title: string; description: string; points: number; answer: string }>) {
    setEditedChallenges((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  function saveChallenge(c: Challenge) {
    const edit = editedChallenges[c.id];
    if (!edit) return;
    setEditedChallenges((prev) => { const next = { ...prev }; delete next[c.id]; return next; });
    call({ action: "update_challenge", challenge_id: c.id, ...edit }, "Challenge updated");
  }

  async function downloadWriteup(w: WriteUp) {
    if (!w.file_path) return;
    const { data } = await supabase.storage.from("writeups").createSignedUrl(w.file_path, 3600);
    if (data) window.open(data.signedUrl, "_blank", "noopener");
  }

  const eventChallenges = challenges.filter((c) => c.event_id === challengeEventId);
  const challengeEvent = events.find((e) => e.id === challengeEventId);
  const ungraded = writeups.filter((w) => !w.grade).length;

  if (!loaded) return null;

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        admin
      </h1>

      {message && <p className={messageOk ? "success" : "error"}>{message}</p>}

      <nav className="admin-tabs">
        <button className={tab === "events" ? "on" : "ghost"} onClick={() => setTab("events")}>Events</button>
        <button className={tab === "challenges" ? "on" : "ghost"} onClick={() => setTab("challenges")}>Challenges</button>
        <button className={tab === "content" ? "on" : "ghost"} onClick={() => setTab("content")}>Content pages</button>
        <button className={tab === "writeups" ? "on" : "ghost"} onClick={() => setTab("writeups")}>Write-ups</button>
      </nav>

      {tab === "events" && (<>
      <h2>Events</h2>
      <select value={editingId ?? ""}
        onChange={(e) => {
          const id = e.target.value;
          if (!id) { startCreate(); return; }
          const ev = events.find((x) => x.id === id);
          if (ev) startEdit(ev);
        }}>
        <option value="">New event</option>
        {events.map((e) => <option key={e.id} value={e.id}>Edit: {e.name} ({e.status})</option>)}
      </select>

      <section className="card">
        <h3>{editingId ? `Editing: ${eventForm.name || "(unnamed)"}` : "Create a new event"}</h3>
        <div className="form-row">
          <input placeholder="Slug (url, e.g. operation-coldtrail)" value={eventForm.slug}
            onChange={(e) => setEventForm({ ...eventForm, slug: e.target.value })} />
          <input placeholder="Name (e.g. Operation Coldtrail)" value={eventForm.name}
            onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })} />
        </div>
        <textarea placeholder="Briefing (shown on the event page)" rows={6}
          value={eventForm.briefing}
          onChange={(e) => setEventForm({ ...eventForm, briefing: e.target.value })} />
        <div className="form-row">
          <label className="muted">
            Starts
            <input type="datetime-local" value={eventForm.starts_at}
              onChange={(e) => setEventForm({ ...eventForm, starts_at: e.target.value })} />
          </label>
          <label className="muted">
            Ends
            <input type="datetime-local" value={eventForm.ends_at}
              onChange={(e) => setEventForm({ ...eventForm, ends_at: e.target.value })} />
          </label>
        </div>
        <label className="muted">
          Write-up bonus points: okay
          <input type="number" style={{ width: "4.5rem" }} value={eventForm.writeup_bonus_okay}
            onChange={(e) => setEventForm({ ...eventForm, writeup_bonus_okay: Number(e.target.value) })} />
          , decent
          <input type="number" style={{ width: "4.5rem" }} value={eventForm.writeup_bonus_decent}
            onChange={(e) => setEventForm({ ...eventForm, writeup_bonus_decent: Number(e.target.value) })} />
          , perfect
          <input type="number" style={{ width: "4.5rem" }} value={eventForm.writeup_bonus_perfect}
            onChange={(e) => setEventForm({ ...eventForm, writeup_bonus_perfect: Number(e.target.value) })} />
        </label>
        <div className="form-row">
          <button onClick={saveEvent}>{editingId ? "Save changes" : "Create event"}</button>
          {editingId && <button className="ghost" onClick={startCreate}>Discard, start a new event</button>}
        </div>
      </section>

      {editingId && (() => {
        const ev = events.find((x) => x.id === editingId);
        if (!ev) return null;
        return (
          <>
            <p className="muted">
              Status: <strong>{ev.status}</strong> &middot; {formatDate(ev.starts_at)} &rarr; {formatDate(ev.ends_at)}
            </p>
            <section className="card">
              <h3>Run this event</h3>
              <div className="form-row">
                <button className="ghost" disabled={ev.status === "live"}
                  onClick={() => call({ action: "set_status", event_id: ev.id, status: "live" }, "Event is live")}>Go live</button>
                <button className="ghost" disabled={ev.status === "writeups"}
                  onClick={() => call({ action: "set_status", event_id: ev.id, status: "writeups" }, "Write-ups window open")}>Open write-ups</button>
                <button className="ghost" disabled={ev.status === "finalized"}
                  onClick={() => { if (confirm(`Finalize "${ev.name}"? Players can no longer submit.`)) call({ action: "set_status", event_id: ev.id, status: "finalized" }, "Event finalized"); }}>Finalize</button>
                <button className="ghost" onClick={() => { setChallengeEventId(ev.id); setTab("challenges"); }}>
                  Challenges ({challenges.filter((c) => c.event_id === ev.id).length})
                </button>
              </div>
              <p className="muted">Go live: players can submit answers. Open write-ups: the event is over and write-ups can be graded. Finalize: closes the event and makes its record public.</p>
            </section>
          </>
        );
      })()}
      </>)}

      {tab === "challenges" && (<>
      <h2>Challenges{challengeEvent ? `: ${challengeEvent.name}` : ""}</h2>
      <section className="card">
        <select value={challengeEventId} onChange={(e) => setChallengeEventId(e.target.value)}>
          <option value="">Select event</option>
          {events.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
        </select>

        {challengeEventId && (
          <>
            <h3 style={{ marginTop: "1.25rem" }}>Add challenge</h3>
            <input placeholder="Title" value={newChallenge.title}
              onChange={(e) => setNewChallenge({ ...newChallenge, title: e.target.value })} />
            <textarea placeholder="Description (shown to players)" rows={3} value={newChallenge.description}
              onChange={(e) => setNewChallenge({ ...newChallenge, description: e.target.value })} />
            <div className="form-row">
              <input type="number" placeholder="Points" value={newChallenge.points}
                onChange={(e) => setNewChallenge({ ...newChallenge, points: Number(e.target.value) })} />
              <input placeholder="Answer (stored as HMAC hash, never shown again)" value={newChallenge.answer}
                onChange={(e) => setNewChallenge({ ...newChallenge, answer: e.target.value })} />
              <button onClick={() => {
                if (!newChallenge.title || !newChallenge.answer) {
                  flash("Title and answer are required.", false);
                  return;
                }
                call({ action: "add_challenge", event_id: challengeEventId, ...newChallenge, published: true }, "Challenge added");
                setNewChallenge({ title: "", description: "", points: 100, answer: "" });
              }}>Add &amp; publish</button>
            </div>

            <h3 style={{ marginTop: "1.25rem" }}>Existing challenges</h3>
            {eventChallenges.map((c) => {
              const edit = editedChallenges[c.id];
              return (
                <div key={c.id} style={{ borderTop: "1px solid var(--border)", padding: "0.75rem 0" }}>
                  {edit ? (
                    <>
                      <div className="form-row">
                        <input value={edit.title}
                          onChange={(e) => setChallengeEdit(c.id, { title: e.target.value })} />
                        <input type="number" style={{ width: "6rem" }} value={edit.points}
                          onChange={(e) => setChallengeEdit(c.id, { points: Number(e.target.value) })} />
                      </div>
                      <textarea placeholder="Description" rows={3} value={edit.description}
                        onChange={(e) => setChallengeEdit(c.id, { description: e.target.value })} />
                      <div className="form-row">
                        <input placeholder="New answer (leave blank to keep the old one)" value={edit.answer}
                          onChange={(e) => setChallengeEdit(c.id, { answer: e.target.value })} />
                        <button className="ghost" onClick={() => saveChallenge(c)}>Save</button>
                        <button className="ghost" onClick={() => call({ action: "update_challenge", challenge_id: c.id, published: !c.published }, c.published ? "Challenge unpublished" : "Challenge published")}>
                          {c.published ? "Unpublish" : "Publish"}
                        </button>
                        <button className="ghost" onClick={() => setEditedChallenges((prev) => { const next = { ...prev }; delete next[c.id]; return next; })}>
                          Cancel
                        </button>
                        <button className="ghost" onClick={() => { if (confirm(`Delete challenge "${c.title}"? This cannot be undone.`)) call({ action: "delete_challenge", challenge_id: c.id }, "Challenge deleted"); }}>
                          Delete
                        </button>
                      </div>
                    </>
                  ) : (
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                      <strong style={{ flex: "1 1 10rem" }}>{c.title}</strong>
                      <span className="muted">
                        {c.points} pts &middot; {c.published ? "published" : "unpublished"}
                      </span>
                      <button className="ghost" onClick={() => editChallenge(c)}>Edit</button>
                    </div>
                  )}
                </div>
              );
            })}
            {!eventChallenges.length && <p className="muted">No challenges yet for this event.</p>}
          </>
        )}
      </section>

      </>)}

      {tab === "content" && (<>
      <h2>Content pages</h2>
      <section className="card">
        <select value={contentKey} onChange={(e) => setContentKey(e.target.value as ContentKey)}>
          {(Object.keys(DEFAULT_CONTENT) as ContentKey[]).map((k) => (
            <option key={k} value={k}>{DEFAULT_CONTENT[k].label}</option>
          ))}
        </select>
        <p className="muted">
          {DEFAULT_CONTENT[contentKey].location} &middot; markdown supported (## headings, **bold**, - lists, [links](/events))
          {contentDirty ? " &middot; unsaved changes" : ""}
        </p>
        <textarea rows={12} value={contentBody}
          onChange={(e) => { setContentBody(e.target.value); setContentDirty(true); }} />
        <div className="form-row">
          <button onClick={() => { call({ action: "save_content", key: contentKey, content: contentBody }, "Content saved"); }}>
            Save content
          </button>
          <button className="ghost" onClick={() => { setContentBody(DEFAULT_CONTENT[contentKey].body); setContentDirty(true); }}>
            Reset to default text
          </button>
        </div>
      </section>

      </>)}

      {tab === "writeups" && (<>
      <h2>Write-up review{ungraded ? ` (${ungraded} waiting)` : ""}</h2>
      <section className="card">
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
                <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "okay", bonus: bonuses.okay }, "Graded okay")}>Okay ({bonuses.okay})</button>
                <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "decent", bonus: bonuses.decent }, "Graded decent")}>Decent ({bonuses.decent})</button>
                <button className="ghost" onClick={() => call({ action: "grade_writeup", writeup_id: w.id, sub_team_id: w.sub_team_id, grade: "perfect", bonus: bonuses.perfect }, "Graded perfect")}>Perfect ({bonuses.perfect})</button>
              </div>
            </div>
          );
        })}
        {!writeups.length && <p className="muted">No write-ups yet.</p>}
      </section>
      </>)}
    </>
  );
}
