import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Scoreboard — Hacktoria CTF",
  description: "Every squad, every event, every point. The permanent operational record.",
};

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

type SquadAgg = {
  squadId: string;
  squadName: string;
  teamId: string;
  teamName: string;
  teamSlug: string;
  logoPath: string | null;
  points: number;
};

/**
 * Squads are the competitive unit: each solve counts for the squad the
 * player was in when they solved it. Teams are the umbrella behind them.
 */
export default async function GlobalScoreboard() {
  const supabase = createClient();

  const { data: solveRows } = await supabase
    .from("solves")
    .select(
      "challenge_id, squads!inner(id, name, team:teams!inner(id, name, slug, logo_path))"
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

  // Aggregate per squad across all events.
  const bySquad = new Map<string, SquadAgg>();
  for (const r of rows) {
    const squad = r.squads as Row | undefined;
    const team = squad
      ? ((Array.isArray(squad.team) ? squad.team[0] : squad.team) as Row | undefined)
      : undefined;
    if (!squad || !team) continue;
    const agg = bySquad.get(squad.id) ?? {
      squadId: String(squad.id),
      squadName: String(squad.name),
      teamId: String(team.id),
      teamName: String(team.name),
      teamSlug: String(team.slug),
      logoPath: team.logo_path ?? null,
      points: 0,
    };
    agg.points += pointsByChallenge.get(r.challenge_id) ?? 0;
    bySquad.set(squad.id, agg);
  }

  // Staff adjustments (write-up bonuses etc.) are credited to squads.
  // RLS shows them publicly only once the graded event is finalized.
  const squadIds = [...bySquad.keys()];
  if (squadIds.length) {
    const { data: adjRows } = await supabase
      .from("score_adjustments")
      .select("sub_team_id, points")
      .not("sub_team_id", "is", null)
      .in("sub_team_id", squadIds);
    for (const a of (adjRows ?? []) as unknown as Row[]) {
      const agg = bySquad.get(String(a.sub_team_id));
      if (agg) agg.points += Number(a.points) || 0;
    }
  }

  const list = [...bySquad.values()].sort(
    (a, b) => b.points - a.points || a.squadName.localeCompare(b.squadName)
  );

  const logoUrl = (path: string) =>
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${path}`;

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        scoreboard
      </h1>

      {list.length ? (
        <div className="card">
          <table className="scoreboard">
            <thead>
              <tr>
                <th className="score-pos">Position</th>
                <th>Squad</th>
                <th className="cell-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s, i) => (
                <tr key={s.squadId}>
                  <td className="muted score-pos">{i + 1}</td>
                  <td>
                    <span className="score-team-id">
                      {s.logoPath ? (
                        <img
                          src={logoUrl(s.logoPath)}
                          alt={`${s.teamName} logo`}
                          className="team-logo"
                        />
                      ) : (
                        <span className="team-avatar">
                          {String(s.squadName).slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <span>
                        <strong>{s.squadName}</strong>{" "}
                        <span className="muted small">
                          (<Link href={`/teams/${s.teamSlug}`}>{s.teamName}</Link>)
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="score-points">{s.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card">
          <p className="muted">
            Nothing on the record yet. The first squads will appear here as
            soon as an event goes live.
          </p>
        </div>
      )}
    </>
  );
}
