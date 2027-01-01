"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

/**
 * Team page: the team's squads. Squads organize a team in general (not per
 * event). Any member joins a squad with a button; joining a new squad
 * automatically leaves the old one. Only team admins create or rename squads.
 */
export default function Squads({ teamId, isAdmin }: { teamId: string; isAdmin: boolean }) {
  const supabase = useMemo(() => createClient(), []);
  const [squads, setSquads] = useState<Row[]>([]);
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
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

    // Member counts: optional, some RLS setups hide other members' rows.
    const counts: Record<string, number> = {};
    if (rows.length) {
      const mRes = await supabase
        .from("squad_members")
        .select("sub_team_id")
        .in("sub_team_id", rows.map((s) => s.id));
      if (!mRes.error) {
        for (const m of (mRes.data ?? []) as unknown as Row[]) {
          counts[m.sub_team_id] = (counts[m.sub_team_id] ?? 0) + 1;
        }
      }
    }
    setMemberCounts(counts);

    if (user && rows.length) {
      const myRes = await supabase
        .from("squad_members")
        .select("sub_team_id")
        .eq("user_id", user.id)
        .in("sub_team_id", rows.map((s) => s.id));
      const mine = (myRes.data ?? []) as unknown as Row[];
      setMySquadId(mine.length ? mine[0].sub_team_id : null);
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
          Squads organize your team. Join one to play events and submit answers;
          joining a new squad moves you out of your old one.
        </p>
        {squads.map((s) => {
          const isMine = s.id === mySquadId;
          return (
            <div key={s.id} className="form-row" style={{ alignItems: "center", marginBottom: "0.5rem" }}>
              <strong style={{ flex: "1 1 8rem" }}>
                {s.name}
                {isMine && <span className="muted"> (your squad)</span>}
              </strong>
              {memberCounts[s.id] !== undefined && (
                <span className="muted">{memberCounts[s.id]} member{memberCounts[s.id] === 1 ? "" : "s"}</span>
              )}
              {!isMine && (
                <button className="ghost" disabled={busy} onClick={() => join(s.id)}>
                  Join
                </button>
              )}
              {isAdmin && (
                <button className="ghost" disabled={busy} onClick={() => rename(s.id, s.name)}>
                  Rename
                </button>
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
