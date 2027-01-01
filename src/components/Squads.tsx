"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

/**
 * Team page: the team's squads with their members, drawn like a directory
 * listing. Squads organize a team in general (not per event). Members join
 * a squad with a button; joining a new squad automatically leaves the old
 * one. Only team admins create or rename squads. Visible to everyone; the
 * join/create/rename controls only appear for team members and admins.
 */
export default function Squads({
  teamId,
  isAdmin,
  isMember,
}: {
  teamId: string;
  isAdmin: boolean;
  isMember: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [squads, setSquads] = useState<Row[]>([]);
  const [membersBySquad, setMembersBySquad] = useState<Record<string, string[]>>({});
  const [mySquadId, setMySquadId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const subRes = await supabase
      .from("squads")
      .select("id, name")
      .eq("team_id", teamId)
      .order("created_at");
    const rows = (subRes.data ?? []) as unknown as Row[];
    setSquads(rows);
    if (!rows.length) {
      setMembersBySquad({});
      setMySquadId(null);
      return;
    }

    // Squad members are public (squad_members + profiles are readable).
    const mRes = await supabase
      .from("squad_members")
      .select("sub_team_id, user_id, joined_at")
      .in("sub_team_id", rows.map((s) => s.id))
      .order("joined_at");
    const memberRows = (mRes.data ?? []) as unknown as Row[];

    const userIds = Array.from(new Set(memberRows.map((m) => m.user_id)));
    const names: Record<string, string> = {};
    if (userIds.length) {
      const pRes = await supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", userIds);
      for (const p of (pRes.data ?? []) as unknown as Row[]) names[p.id] = p.display_name;
    }

    const bySquad: Record<string, string[]> = {};
    for (const m of memberRows) {
      const list = bySquad[m.sub_team_id] ?? [];
      list.push(names[m.user_id] ?? "Unknown");
      bySquad[m.sub_team_id] = list;
    }
    setMembersBySquad(bySquad);

    if (user) {
      const mine = memberRows.find((m) => m.user_id === user.id);
      setMySquadId(mine ? mine.sub_team_id : null);
    } else {
      setMySquadId(null);
    }
  }, [supabase, teamId]);

  useEffect(() => {
    load();
  }, [load]);

  function report(ok: boolean, text: string) {
    setMsgOk(ok);
    setMsg(text);
  }

  async function join(squadId: string) {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("join_squad", { p_squad: squadId });
      if (error) {
        report(false, error.message);
        return;
      }
      report(true, "Joined the squad.");
      load();
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const name = newName.trim();
    if (!name) {
      report(false, "Give the squad a name first.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("create_squad", {
        p_team: teamId,
        p_name: name,
      });
      if (error) {
        report(false, error.message);
        return;
      }
      setNewName("");
      report(true, "Squad created.");
      load();
    } finally {
      setBusy(false);
    }
  }

  async function rename(squadId: string, current: string) {
    const name = window.prompt("New squad name", current)?.trim();
    if (!name || name === current) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc("rename_squad", {
        p_squad: squadId,
        p_name: name,
      });
      if (error) {
        report(false, error.message);
        return;
      }
      report(true, "Squad renamed.");
      load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>Squads</h2>
      <section className="card">
        <p className="muted small" style={{ marginBottom: "0.9rem" }}>
          Squads are the competitive unit: you score for the squad you are in
          when you solve, so switching squads never carries points over. Join
          one to play events and submit answers; joining a new squad moves you
          out of your old one. Max five members per squad.
        </p>
        {squads.map((s) => {
          const isMine = s.id === mySquadId;
          const members = membersBySquad[s.id] ?? [];
          return (
            <div key={s.id} style={{ marginBottom: "0.9rem" }}>
              <div className="form-row" style={{ alignItems: "center" }}>
                <strong style={{ flex: "1 1 8rem" }}>
                  {s.name}{" "}
                  <span className="muted small">
                    {members.length}/5
                  </span>
                  {isMine && <span className="muted"> (your squad)</span>}
                </strong>
                {isMember && !isMine && members.length >= 5 ? (
                  <button className="ghost" disabled title="Squad is full">
                    Full
                  </button>
                ) : isMember && !isMine ? (
                  <button className="ghost" disabled={busy} onClick={() => join(s.id)}>
                    Join
                  </button>
                ) : null}
                {isAdmin && (
                  <button className="ghost" disabled={busy} onClick={() => rename(s.id, s.name)}>
                    Rename
                  </button>
                )}
              </div>
              {members.length > 0 && (
                <ul className="squad-tree">
                  {members.map((name, i) => (
                    <li key={s.id + name + i}>
                      {i === members.length - 1 ? "\u2514\u2500 " : "\u251C\u2500 "}
                      {name}
                    </li>
                  ))}
                </ul>
              )}
              {members.length === 0 && (
                <p className="muted small">No members yet.</p>
              )}
            </div>
          );
        })}
        {!squads.length && <p className="muted">No squads yet.</p>}
        {isAdmin && (
          <div className="form-row" style={{ marginTop: "0.75rem" }}>
            <input
              placeholder="New squad name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <button disabled={busy} onClick={create}>
              Create squad
            </button>
          </div>
        )}
        {msg && <p className={msgOk ? "success" : "error"}>{msg}</p>}
      </section>
    </>
  );
}
