import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Scoreboard — Hacktoria CTF",
  description: "Every team, every event, every point. The permanent operational record.",
};

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

type TeamAgg = {
  teamId: string;
  teamName: string;
  teamSlug: string;
  logoPath: string | null;
  points: number;
};

export default async function GlobalScoreboard() {
  const supabase = createClient();

  const { data: solveRows } = await supabase
    .from("solves")
    .select(
      "challenge_id, sub_teams!inner(team:teams!inner(id, name, slug, logo_path))"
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

  // Aggregate per team across all events.
  const byTeam = new Map<string, TeamAgg>();
  for (const r of rows) {
    const team = (Array.isArray(r.sub_teams?.team) ? r.sub_teams.team[0] : r.sub_teams?.team) as Row | undefined;
    if (!team) continue;
    const agg = byTeam.get(team.id) ?? {
      teamId: team.id,
      teamName: team.name,
      teamSlug: team.slug,
      logoPath: team.logo_path ?? null,
      points: 0,
    };
    agg.points += pointsByChallenge.get(r.challenge_id) ?? 0;
    byTeam.set(team.id, agg);
  }

  const list = [...byTeam.values()].sort(
    (a, b) => b.points - a.points || a.teamName.localeCompare(b.teamName)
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
                <th>Team</th>
                <th className="cell-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {list.map((t, i) => (
                <tr key={t.teamId}>
                  <td className="muted score-pos">{i + 1}</td>
                  <td>
                    <span className="score-team-id">
                      {t.logoPath ? (
                        <img src={logoUrl(t.logoPath)} alt={`${t.teamName} logo`} className="team-logo" />
                      ) : (
                        <span className="team-avatar">{String(t.teamName).slice(0, 2).toUpperCase()}</span>
                      )}
                      <Link href={`/teams/${t.teamSlug}`}>{t.teamName}</Link>
                    </span>
                  </td>
                  <td className="score-points">{t.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card">
          <p className="muted">
            Nothing on the record yet. The first teams will appear here as
            soon as an event goes live.
          </p>
        </div>
      )}
    </>
  );
}
