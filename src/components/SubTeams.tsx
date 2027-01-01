"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

/**
 * Team page: join or create a sub-team for the currently live event.
 * Mirrors the rules of the join_sub_team / create_sub_team functions:
 * members only, only while the event is live, one sub-team per member
 * per event, max 5 members per sub-team.
 */
export default function SubTeams({ teamId }: { teamId: string }) {
  const supabase = useMemo(() => createClient(), []);
  const [liveEvents, setLiveEvents] = useState<Row[]>([]);
  const [subTeams, setSubTeams] = useState<Row[]>([]);
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [mySubByEvent, setMySubByEvent] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState("");
  const [msg, setMsg] = useState("");
  const [msgOk, setMsgOk] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const evRes = await supabase
      .from("events")
      .select("id, name, status")
      .eq("status", "live")
      .order("starts_at");
    const evs = (evRes.data ?? []) as unknown as Row[];
    setLiveEvents(evs);
    if (!evs.length) {
      setSubTeams([]);
      setMySubByEvent({});
      return;
    }

    const subRes = await supabase
      .from("sub_teams")
      .select("id, name, event_id")
      .eq("team_id", teamId)
      .in("event_id", evs.map((e) => e.id))
      .order("created_at");
    const subs = (subRes.data ?? []) as unknown as Row[];
    setSubTeams(subs);

    // Member counts: optional, some RLS setups hide other members' rows.
    const counts: Record<string, number> = {};
    if (subs.length) {
      const mRes = await supabase
        .from("sub_team_members")
        .select("sub_team_id")
        .in("sub_team_id", subs.map((s) => s.id));
      if (!mRes.error) {
        for (const m of (mRes.data ?? []) as unknown as Row[]) {
          counts[m.sub_team_id] = (counts[m.sub_team_id] ?? 0) + 1;
        }
      }
    }
    setMemberCounts(counts);

    const mine: Record<string, string> = {};
    if (user && subs.length) {
      const myRes = await supabase
        .from("sub_team_members")
        .select("sub_team_id")
        .eq("user_id", user.id)
        .in("sub_team_id", subs.map((s) => s.id));
      for (const m of (myRes.data ?? []) as unknown as Row[]) {
        const sub = subs.find((s) => s.id === m.sub_team_id);
        if (sub) mine[sub.event_id] = m.sub_team_id;
      }
    }
    setMySubByEvent(mine);
  }, [supabase, teamId]);

  useEffect(() => {
    load();
  }, [load]);

  function report(ok: boolean, text: string) {
    setMsgOk(ok);
    setMsg(text);
  }

  async function join(subTeamId: string) {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("join_sub_team", { p_sub_team: subTeamId });
      if (error) {
        report(false, error.message);
        return;
      }
      report(true, "Joined the sub-team.");
      load();
    } finally {
      setBusy(false);
    }
  }

  async function create(eventId: string) {
    const name = newName.trim();
    if (!name) {
      report(false, "Give the sub-team a name first.");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("create_sub_team", {
        p_event: eventId,
        p_team: teamId,
        p_name: name,
      });
      if (error) {
        report(false, error.message);
        return;
      }
      setNewName("");
      report(true, "Sub-team created.");
      load();
    } finally {
      setBusy(false);
    }
  }

  if (!liveEvents.length) return null;

  return (
    <>
      <h2>Sub-teams</h2>
      <section className="card">
        {liveEvents.map((ev) => {
          const evSubs = subTeams.filter((s) => s.event_id === ev.id);
          const mySubId = mySubByEvent[ev.id];
          const mySub = evSubs.find((s) => s.id === mySubId);
          return (
            <div key={ev.id} className="sub-section">
              <h3>{ev.name}</h3>
              {evSubs.map((s) => {
                const isMine = s.id === mySubId;
                return (
                  <div key={s.id} className="form-row" style={{ alignItems: "center", marginBottom: "0.5rem" }}>
                    <strong style={{ flex: "1 1 8rem" }}>{s.name}</strong>
                    {memberCounts[s.id] !== undefined && (
                      <span className="muted">{memberCounts[s.id]}/5</span>
                    )}
                    {isMine ? (
                      <span className="badge">you are here</span>
                    ) : mySubId ? null : (
                      <button className="ghost" disabled={busy} onClick={() => join(s.id)}>
                        Join
                      </button>
                    )}
                  </div>
                );
              })}
              {!evSubs.length && <p className="muted">No sub-teams for this event yet.</p>}
              {mySub ? (
                <p className="muted">You are playing with {mySub.name}.</p>
              ) : (
                <div className="form-row">
                  <input
                    placeholder="New sub-team name"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <button disabled={busy} onClick={() => create(ev.id)}>
                    Create sub-team
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {msg && <p className={msgOk ? "success" : "error"}>{msg}</p>}
        <p className="muted small">
          Sub-teams can be joined or created while an event is live. One sub-team
          per member per event, max 5 members each.
        </p>
      </section>
    </>
  );
}
