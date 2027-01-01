"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { adminCall } from "@/lib/adminApi";
import WriteupsTable, { type WriteUpRow } from "@/components/admin/WriteupsTable";

type EventRow = {
  id: string;
  name: string;
  writeup_bonus_okay: number;
  writeup_bonus_decent: number;
  writeup_bonus_perfect: number;
};

type ChallengeRow = { id: string; title: string };

export default function AdminWriteups() {
  const [supabase] = useState(() => createClient());
  const [events, setEvents] = useState<EventRow[]>([]);
  const [challenges, setChallenges] = useState<ChallengeRow[]>([]);
  const [writeups, setWriteups] = useState<WriteUpRow[]>([]);
  const [eventFilter, setEventFilter] = useState("");
  const [teamFilter, setTeamFilter] = useState("");
  const [sortKey, setSortKey] = useState<"team" | "event">("team");
  const [message, setMessage] = useState("");
  const [messageOk, setMessageOk] = useState(true);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const [eventsRes, challengesRes, writeupsRes] = await Promise.all([
      supabase
        .from("events")
        .select(
          "id, name, writeup_bonus_okay, writeup_bonus_decent, writeup_bonus_perfect"
        )
        .order("starts_at", { ascending: false }),
      supabase.from("challenges").select("id, title"),
      supabase
        .from("write_ups")
        .select(
          "id, sub_team_id, challenge_id, content, file_path, grade, bonus_points, squads!inner(name, team:teams(name)), challenges!inner(event_id)"
        ),
    ]);
    setEvents((eventsRes.data as EventRow[]) ?? []);
    setChallenges((challengesRes.data as ChallengeRow[]) ?? []);
    const rows = (writeupsRes.data ?? []) as Record<string, any>[];
    setWriteups(
      rows.map((r) => {
        const sub = Array.isArray(r.squads) ? r.squads[0] : r.squads;
        const ch = Array.isArray(r.challenges) ? r.challenges[0] : r.challenges;
        const team = sub?.team && (Array.isArray(sub.team) ? sub.team[0] : sub.team);
        return {
          id: r.id as string,
          sub_team_id: r.sub_team_id as string,
          challenge_id: r.challenge_id as string,
          content: r.content as string | null,
          file_path: r.file_path as string | null,
          grade: r.grade as string | null,
          bonus_points: r.bonus_points as number,
          event_id: (ch?.event_id as string) ?? "",
          sub_team_name: sub?.name ?? "Unknown",
          team_name: (team?.name as string) ?? null,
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
      sub_team_id: w.sub_team_id,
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

  const eventNames: Record<string, string> = {};
  for (const e of events) eventNames[e.id] = e.name;
  const challengeTitles: Record<string, string> = {};
  for (const c of challenges) challengeTitles[c.id] = c.title;
  const bonusMap: Record<string, { okay: number; decent: number; perfect: number }> = {};
  for (const e of events) {
    bonusMap[e.id] = {
      okay: e.writeup_bonus_okay,
      decent: e.writeup_bonus_decent,
      perfect: e.writeup_bonus_perfect,
    };
  }

  const teams: string[] = [];
  for (const w of writeups) {
    if (w.team_name && !teams.includes(w.team_name)) teams.push(w.team_name);
  }
  teams.sort();

  const filtered = writeups
    .filter(
      (w) =>
        (!eventFilter || w.event_id === eventFilter) &&
        (!teamFilter || w.team_name === teamFilter)
    )
    .sort((a, b) => {
      if (sortKey === "team") {
        return (
          (a.team_name ?? a.sub_team_name).localeCompare(b.team_name ?? b.sub_team_name) ||
          a.sub_team_name.localeCompare(b.sub_team_name)
        );
      }
      return (
        (eventNames[a.event_id] ?? "").localeCompare(eventNames[b.event_id] ?? "") ||
        (a.team_name ?? a.sub_team_name).localeCompare(b.team_name ?? b.sub_team_name)
      );
    });

  if (!loaded) return null;

  return (
    <>
      <h2>Write-ups</h2>
      {message && <p className={messageOk ? "success" : "error"}>{message}</p>}
      <section className="card">
        <div className="form-row">
          <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)}>
            <option value="">All events</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <select value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)}>
            <option value="">All teams</option>
            {teams.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select value={sortKey} onChange={(e) => setSortKey(e.target.value as "team" | "event")}>
            <option value="team">Sort by team</option>
            <option value="event">Sort by event</option>
          </select>
        </div>
        <WriteupsTable
          writeups={filtered}
          challengeTitles={challengeTitles}
          eventNames={eventNames}
          bonuses={bonusMap}
          showEvent
          onGrade={gradeWriteup}
          onDownload={downloadWriteup}
        />
      </section>
    </>
  );
}
