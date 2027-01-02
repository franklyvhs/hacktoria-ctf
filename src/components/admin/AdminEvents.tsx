"use client";

import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { createClient } from "@/lib/supabase/client";
import { adminCall } from "@/lib/adminApi";
import EventStatus from "@/components/EventStatus";
import WriteupsTable, { type WriteUpRow } from "@/components/admin/WriteupsTable";
import WriteupEditor from "@/components/WriteupEditor";

type EventRow = {
  id: string;
  slug: string;
  name: string;
  status: string;
  briefing: string;
  image_path: string | null;
  starts_at: string;
  ends_at: string;
  writeup_bonus_okay: number;
  writeup_bonus_decent: number;
  writeup_bonus_perfect: number;
};

type ChallengeRow = {
  id: string;
  event_id: string;
  title: string;
  description: string;
  points: number;
  published: boolean;
};

type EventForm = {
  slug: string;
  name: string;
  briefing: string;
  starts_at: string;
  ends_at: string;
  writeup_bonus_okay: number;
  writeup_bonus_decent: number;
  writeup_bonus_perfect: number;
};

const emptyForm: EventForm = {
  slug: "",
  name: "",
  briefing: "",
  starts_at: "",
  ends_at: "",
  writeup_bonus_okay: 25,
  writeup_bonus_decent: 50,
  writeup_bonus_perfect: 100,
};
import { helsinkiDisplayFromNaive, helsinkiIsoFromNaive, helsinkiNaiveFromIso } from "@/lib/helsinki";

export default function AdminEvents() {
  const [supabase] = useState(() => createClient());
  const [events, setEvents] = useState<EventRow[]>([]);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [writeups, setWriteups] = useState<WriteUpRow[]>([]);
  const [message, setMessage] = useState("");
  const [messageOk, setMessageOk] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [imagePath, setImagePath] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [eventForm, setEventForm] = useState<EventForm>(emptyForm);
  const [newChallenge, setNewChallenge] = useState({
    title: "",
    description: "",
    points: 100,
    answer: "",
  });
  const [editedChallenges, setEditedChallenges] = useState<
    Record<string, { title: string; description: string; points: number; answer: string }>
  >({});

  const load = useCallback(async () => {
    const [eventsRes, challengesRes, writeupsRes] = await Promise.all([
      supabase.from("events").select("*").order("starts_at", { ascending: false }),
      supabase
        .from("challenges")
        .select("id, event_id, title, description, points, published")
        .order("created_at"),
      supabase
        .from("write_ups")
        .select("id, team_id, event_id, content, file_path, grade, bonus_points, teams(name), squads(name)"),
    ]);
    setEvents((eventsRes.data as EventRow[]) ?? []);
    setChallenges((challengesRes.data as ChallengeRow[]) ?? []);
    const rows = (writeupsRes.data ?? []) as Record<string, any>[];
    setWriteups(
      rows.map((r) => {
        const team = Array.isArray(r.teams) ? r.teams[0] : r.teams;
        const squad = Array.isArray(r.squads) ? r.squads[0] : r.squads;
        return {
          id: r.id as string,
          team_id: r.team_id as string,
          event_id: r.event_id as string,
          content: r.content as string | null,
          file_path: r.file_path as string | null,
          grade: r.grade as string | null,
          bonus_points: r.bonus_points as number,
          team_name: (team?.name as string) ?? null,
          squad_id: (r.sub_team_id as string) ?? null,
          squad_name: (squad?.name as string) ?? null,
        };
      })
    );
    setLoaded(true);
  }, [supabase]);

  useEffect(() => {
    load();
  }, [load]);

  function flash(text: string, ok = true) {
    setMessageOk(ok);
    setMessage(text);
  }

  async function gradeWriteup(w: WriteUpRow, grade: string, bonus: number, label: string) {
    const res = await adminCall({
      action: "grade_writeup",
      writeup_id: w.id,
      grade,
      bonus,
    });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    flash(label + ": " + bonus + " bonus points assigned");
    load();
  }

  async function downloadWriteup(w: WriteUpRow) {
    if (!w.file_path) return;
    const { data } = await supabase.storage.from("writeups").createSignedUrl(w.file_path, 3600);
    if (data) window.open(data.signedUrl, "_blank", "noopener");
  }

  function imagePublicUrl(path: string): string {
    return supabase.storage.from("event-images").getPublicUrl(path).data.publicUrl;
  }

  async function uploadImage(e: ChangeEvent<HTMLInputElement>) {
    if (!editingId) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.set("event_id", editingId);
    fd.set("file", file);
    const res = await fetch("/api/event-image-upload", { method: "POST", body: fd });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) {
      flash(json.error ?? "Upload failed", false);
      return;
    }
    setImagePath(json.path ?? null);
    flash("Featured image saved");
    load();
  }

  async function removeImage() {
    if (!editingId) return;
    const res = await adminCall({ action: "remove_event_image", event_id: editingId });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    setImagePath(null);
    flash("Featured image removed");
    load();
  }

  function startCreate() {
    setEditingId(null);
    setEventForm(emptyForm);
    setImagePath(null);
  }

  function startEdit(e: EventRow) {
    setEditingId(e.id);
    setImagePath(e.image_path ?? null);
    setEventForm({
      slug: e.slug,
      name: e.name,
      briefing: e.briefing ?? "",
      starts_at: helsinkiNaiveFromIso(e.starts_at),
      ends_at: helsinkiNaiveFromIso(e.ends_at),
      writeup_bonus_okay: e.writeup_bonus_okay,
      writeup_bonus_decent: e.writeup_bonus_decent,
      writeup_bonus_perfect: e.writeup_bonus_perfect,
    });
  }

  async function saveEvent() {
    if (!eventForm.slug || !eventForm.name || !eventForm.starts_at || !eventForm.ends_at) {
      flash("Slug, name, start and end are all required.", false);
      return;
    }
    const startsIso = helsinkiIsoFromNaive(eventForm.starts_at);
    if (!startsIso) {
      flash("Start: pick a valid date and time.", false);
      return;
    }
    const endsIso = helsinkiIsoFromNaive(eventForm.ends_at);
    if (!endsIso) {
      flash("End: pick a valid date and time.", false);
      return;
    }
    const payload = { ...eventForm, starts_at: startsIso, ends_at: endsIso };
    if (editingId) {
      const res = await adminCall({ action: "update_event", event_id: editingId, ...payload });
      if (res.error) {
        flash(res.error, false);
        return;
      }
      flash("Event updated");
      load();
    } else {
      const res = await adminCall({ action: "create_event", ...payload });
      if (res.error) {
        flash(res.error, false);
        return;
      }
      flash("Event created");
      const id = typeof res.id === "string" ? res.id : null;
      await load();
      if (id) setEditingId(id);
    }
  }

  async function setStatus(id: string, status: string, successText: string) {
    const res = await adminCall({ action: "set_status", event_id: id, status });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    flash(successText);
    load();
  }

  function editChallenge(c: ChallengeRow) {
    setEditedChallenges((prev) => ({
      ...prev,
      [c.id]: prev[c.id] ?? {
        title: c.title,
        description: c.description,
        points: c.points,
        answer: "",
      },
    }));
  }

  function setChallengeEdit(
    id: string,
    patch: Partial<{ title: string; description: string; points: number; answer: string }>
  ) {
    setEditedChallenges((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  async function saveChallenge(c: ChallengeRow) {
    const edit = editedChallenges[c.id];
    if (!edit) return;
    setEditedChallenges((prev) => {
      const next = { ...prev };
      delete next[c.id];
      return next;
    });
    const res = await adminCall({ action: "update_challenge", challenge_id: c.id, ...edit });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    flash("Challenge updated");
    load();
  }

  async function togglePublish(c: ChallengeRow) {
    const res = await adminCall({
      action: "update_challenge",
      challenge_id: c.id,
      published: !c.published,
    });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    flash(c.published ? "Challenge unpublished" : "Challenge published");
    load();
  }

  async function deleteChallenge(c: ChallengeRow) {
    if (!confirm('Delete challenge "' + c.title + '"? This cannot be undone.')) return;
    const res = await adminCall({ action: "delete_challenge", challenge_id: c.id });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    flash("Challenge deleted");
    load();
  }

  async function addChallenge() {
    if (!editingId) return;
    if (!newChallenge.title || !newChallenge.answer) {
      flash("Title and answer are required.", false);
      return;
    }
    const res = await adminCall({
      action: "add_challenge",
      event_id: editingId,
      ...newChallenge,
      published: true,
    });
    if (res.error) {
      flash(res.error, false);
      return;
    }
    flash("Challenge added");
    setNewChallenge({ title: "", description: "", points: 100, answer: "" });
    load();
  }

  const ev = editingId ? events.find((x) => x.id === editingId) ?? null : null;
  const evChallenges = editingId ? challenges.filter((c) => c.event_id === editingId) : [];
  const evWriteups = editingId ? writeups.filter((w) => w.event_id === editingId) : [];

  const bonusMap: Record<string, { okay: number; decent: number; perfect: number }> = {};
  for (const e of events) {
    bonusMap[e.id] = {
      okay: e.writeup_bonus_okay,
      decent: e.writeup_bonus_decent,
      perfect: e.writeup_bonus_perfect,
    };
  }

  if (!loaded) return null;

  return (
    <>
      <h2>Events</h2>
      {message && <p className={messageOk ? "success" : "error"}>{message}</p>}

      <select
        value={editingId ?? ""}
        onChange={(e) => {
          const id = e.target.value;
          if (!id) {
            startCreate();
            return;
          }
          const found = events.find((x) => x.id === id);
          if (found) startEdit(found);
        }}
      >
        <option value="">New event</option>
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            Edit: {e.name} ({e.status})
          </option>
        ))}
      </select>

      <section className="card">
        <h3>{editingId ? "Editing: " + (eventForm.name || "(unnamed)") : "Create a new event"}</h3>
        <div className="form-row">
          <input
            placeholder="Slug (url, e.g. operation-coldtrail)"
            value={eventForm.slug}
            onChange={(e) => setEventForm({ ...eventForm, slug: e.target.value })}
          />
          <input
            placeholder="Name (e.g. Operation Coldtrail)"
            value={eventForm.name}
            onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
          />
        </div>
        <WriteupEditor
          value={eventForm.briefing}
          onChange={(v) => setEventForm({ ...eventForm, briefing: v })}
          rows={6}
          uploadEndpoint="/api/admin-image-upload"
          imageMode="url"
          placeholder="Briefing (shown on the event page). Markdown: ## headings, **bold**, lists, [links](https://) and images."
        />
        <div className="form-row">
          <label className="muted">
            Starts
            <input
              type="datetime-local"
              value={eventForm.starts_at}
              onChange={(e) => setEventForm({ ...eventForm, starts_at: e.target.value })}
            />
            {eventForm.starts_at && (
              <span className="muted">
                {helsinkiDisplayFromNaive(eventForm.starts_at)} Helsinki
              </span>
            )}
          </label>
          <label className="muted">
            Ends
            <input
              type="datetime-local"
              value={eventForm.ends_at}
              onChange={(e) => setEventForm({ ...eventForm, ends_at: e.target.value })}
            />
            {eventForm.ends_at && (
              <span className="muted">
                {helsinkiDisplayFromNaive(eventForm.ends_at)} Helsinki
              </span>
            )}
          </label>
        </div>
        {editingId && (
          <div className="form-row event-image-row">
            <label className="muted">
              Featured image
              <input type="file" accept="image/*" onChange={uploadImage} />
            </label>
            {imagePath && (
              <div className="event-image-edit">
                <img src={imagePublicUrl(imagePath)} alt="Current featured image" />
                <button className="ghost" onClick={removeImage}>
                  Remove
                </button>
              </div>
            )}
          </div>
        )}
        <div className="form-row bonus-row">
          <span className="muted">Write-up bonus points:</span>
          <label className="muted">
            okay
            <input
              type="number"
              value={eventForm.writeup_bonus_okay}
              onChange={(e) =>
                setEventForm({ ...eventForm, writeup_bonus_okay: Number(e.target.value) })
              }
            />
          </label>
          <label className="muted">
            decent
            <input
              type="number"
              value={eventForm.writeup_bonus_decent}
              onChange={(e) =>
                setEventForm({ ...eventForm, writeup_bonus_decent: Number(e.target.value) })
              }
            />
          </label>
          <label className="muted">
            perfect
            <input
              type="number"
              value={eventForm.writeup_bonus_perfect}
              onChange={(e) =>
                setEventForm({ ...eventForm, writeup_bonus_perfect: Number(e.target.value) })
              }
            />
          </label>
        </div>
        <div className="form-row save-actions">
          <button onClick={saveEvent}>{editingId ? "Save changes" : "Create event"}</button>
          {editingId && (
            <button className="ghost" onClick={startCreate}>
              Discard, start a new event
            </button>
          )}
        </div>
      </section>

      {ev && (
        <>
          <p className="muted event-meta">
            <EventStatus status={ev.status} />
            {" \u00b7 "}
            {new Date(ev.starts_at).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
              hour12: false,
            })}
            {" \u2192 "}
            {new Date(ev.ends_at).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
              hour12: false,
            })}
          </p>

          <section className="card">
            <h3>Run this event</h3>
            <div className="status-progress">
              <span
                className={"prog-step step-draft" + (ev.status === "draft" ? " is-now" : "")}
              >
                upcoming
              </span>
              <span className="prog-arrow">{"\u2192"}</span>
              <button
                className="prog-live"
                disabled={ev.status === "live"}
                onClick={() => setStatus(ev.id, "live", "Event is live")}
              >
                Go live
              </button>
              <span className="prog-arrow">{"\u2192"}</span>
              <button
                className="prog-writeups"
                disabled={ev.status === "writeups"}
                onClick={() => setStatus(ev.id, "writeups", "Write-ups window open")}
              >
                Open write-ups
              </button>
              <span className="prog-arrow">{"\u2192"}</span>
              <button
                className="prog-finalize"
                disabled={ev.status === "finalized"}
                onClick={() => {
                  if (confirm('Finalize "' + ev.name + '"? Players can no longer submit.')) {
                    setStatus(ev.id, "finalized", "Event finalized");
                  }
                }}
              >
                Finalize
              </button>
            </div>
            <p className="muted">
              Go live: players can submit answers. Open write-ups: the event is over and write-ups
              can be graded. Finalize: closes the event and makes its record public.
            </p>
          </section>

          <h2>Challenges</h2>
          <section className="card">
            <h3>Add challenge</h3>
            <input
              placeholder="Title"
              value={newChallenge.title}
              onChange={(e) => setNewChallenge({ ...newChallenge, title: e.target.value })}
            />
            <textarea
              placeholder="Description (shown to players)"
              rows={3}
              value={newChallenge.description}
              onChange={(e) => setNewChallenge({ ...newChallenge, description: e.target.value })}
            />
            <div className="form-row">
              <input
                type="number"
                placeholder="Points"
                value={newChallenge.points}
                onChange={(e) => setNewChallenge({ ...newChallenge, points: Number(e.target.value) })}
              />
              <input
                placeholder="Answer (stored as HMAC hash, never shown again)"
                value={newChallenge.answer}
                onChange={(e) => setNewChallenge({ ...newChallenge, answer: e.target.value })}
              />
              <button onClick={addChallenge}>Add &amp; publish</button>
            </div>

            <h3>Existing challenges</h3>
            {evChallenges.map((c) => {
              const edit = editedChallenges[c.id];
              return (
                <div key={c.id} style={{ borderTop: "1px solid var(--border)", padding: "0.75rem 0" }}>
                  {edit ? (
                    <>
                      <div className="form-row">
                        <input
                          value={edit.title}
                          onChange={(e) => setChallengeEdit(c.id, { title: e.target.value })}
                        />
                        <input
                          type="number"
                          style={{ width: "6rem" }}
                          value={edit.points}
                          onChange={(e) => setChallengeEdit(c.id, { points: Number(e.target.value) })}
                        />
                      </div>
                      <textarea
                        placeholder="Description"
                        rows={3}
                        value={edit.description}
                        onChange={(e) => setChallengeEdit(c.id, { description: e.target.value })}
                      />
                      <div className="form-row">
                        <input
                          placeholder="New answer (leave blank to keep the old one)"
                          value={edit.answer}
                          onChange={(e) => setChallengeEdit(c.id, { answer: e.target.value })}
                        />
                        <button className="ghost" onClick={() => saveChallenge(c)}>
                          Save
                        </button>
                        <button
                          className="ghost"
                          onClick={() =>
                            setEditedChallenges((prev) => {
                              const next = { ...prev };
                              delete next[c.id];
                              return next;
                            })
                          }
                        >
                          Cancel
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="form-row" style={{ alignItems: "center" }}>
                      <strong style={{ flex: "1 1 10rem" }}>{c.title}</strong>
                      <span className="muted">
                        {c.points} pts &middot; {c.published ? "published" : "unpublished"}
                      </span>
                      <button className="ghost" onClick={() => editChallenge(c)}>
                        Edit
                      </button>
                      <button className="ghost" onClick={() => togglePublish(c)}>
                        {c.published ? "Unpublish" : "Publish"}
                      </button>
                      <button className="ghost" onClick={() => deleteChallenge(c)}>
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {!evChallenges.length && <p className="muted">No challenges for this event yet.</p>}
          </section>

          <h2>Write-ups</h2>
          <section className="card">
            <WriteupsTable
              writeups={evWriteups}
              bonuses={bonusMap}
              onGrade={gradeWriteup}
              onDownload={downloadWriteup}
            />
          </section>
        </>
      )}
    </>
  );
}
