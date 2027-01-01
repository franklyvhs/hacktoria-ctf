import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Global Scoreboard — Hacktoria CTF",
  description: "Every squad, every event, every point. The permanent operational record.",
};

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

type Agg = {
  subTeamId: string;
  subTeamName: string;
  teamName: string;
  teamSlug: string;
  logoPath: string | null;
  eventName: string;
  eventSlug: string;
  points: number;
  solves: number;
  firstBloods: number;
};

export default async function GlobalScoreboard() {
  const supabase = createClient();

  const { data: solveRows } = await supabase
    .from("solves")
    .select(
      "sub_team_id, challenge_id, first_blood, sub_teams!inner(id, name, team:teams!inner(name, slug, logo_path), events!inner(name, slug, status))"
    );
  const rows = (solveRows ?? []) as unknown as Row[];

  const challengeIds = [...new Set(rows.map((r) => r.challenge_id))];
  const pointsByChallenge = new Map<string, number>();
  if (challengeIds.length) {
    const { data: chRows } = await supabase
      .from("challenge_public")
      .select("id, points")
      .in("id", challengeIds);
    for (const c of (chRows ?? []) as unknown as Row[]) {
      pointsByChallenge.set(c.id, c.points);
    }
  }

  const bySubTeam = new Map<string, Agg>();
  for (const r of rows) {
    const sub = Array.isArray(r.sub_teams) ? r.sub_teams[0] : r.sub_teams;
    const team = Array.isArray(sub.team) ? sub.team[0] : sub.team;
    const ev = Array.isArray(sub.events) ? sub.events[0] : sub.events;
    let a = bySubTeam.get(r.sub_team_id);
    if (!a) {
      a = {
        subTeamId: r.sub_team_id,
        subTeamName: sub.name,
        teamName: team.name,
        teamSlug: team.slug,
        logoPath: team.logo_path ?? null,
        eventName: ev.name,
        eventSlug: ev.slug,
        points: 0,
        solves: 0,
        firstBloods: 0,
      };
      bySubTeam.set(r.sub_team_id, a);
    }
    a.points += pointsByChallenge.get(r.challenge_id) ?? 0;
    a.solves += 1;
    if (r.first_blood) a.firstBloods += 1;
  }

  const list = [...bySubTeam.values()].sort(
    (a, b) => b.points - a.points || b.solves - a.solves
  );

  return (
    <>
      <p className="kicker">// PERMANENT OPERATIONAL RECORD</p>
      <h1>Global Scoreboard</h1>
      <p className="muted">
        Every squad&apos;s points across all events on the platform.
      </p>

      {list.length ? (
        <div className="card" style={{ overflowX: "auto" }}>
          <table className="scoreboard">
            <thead>
              <tr>
                <th>#</th>
                <th>Sub-team</th>
                <th>Team</th>
                <th>Event</th>
                <th>Solves</th>
                <th>First blood</th>
                <th>Points</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a, i) => (
                <tr key={a.subTeamId}>
                  <td className="muted">{i + 1}</td>
                  <td>{a.subTeamName}</td>
                  <td>
                    <Link href={`/teams/${a.teamSlug}`}>{a.teamName}</Link>
                  </td>
                  <td>
                    <Link href={`/events/${a.eventSlug}`}>{a.eventName}</Link>
                  </td>
                  <td>{a.solves}</td>
                  <td className={a.firstBloods ? "first-blood" : "muted"}>
                    {a.firstBloods || "—"}
                  </td>
                  <td className="solved-mark">{a.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card">
          <p className="muted">
            Nothing on the record yet. The first squads will appear here as
            soon as an event goes live.{" "}
            <Link href="/events">Browse the events</Link>.
          </p>
        </div>
      )}
    </>
  );
}