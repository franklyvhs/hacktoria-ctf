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
  solves: number;
  firstBloods: number;
  events: { name: string; points: number }[];
};

export default async function GlobalScoreboard() {
  const supabase = createClient();

  const { data: solveRows } = await supabase
    .from("solves")
    .select(
      "sub_team_id, challenge_id, first_blood, sub_teams!inner(team:teams!inner(id, name, slug, logo_path), events!inner(name, starts_at))"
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

  // Aggregate per team, with a per-event point breakdown.
  const byTeam = new Map<string, TeamAgg>();
  const eventOrder = new Map<string, string>(); // event name -> starts_at
  for (const r of rows) {
    const team = (Array.isArray(r.sub_teams?.team) ? r.sub_teams.team[0] : r.sub_teams?.team) as Row | undefined;
    const event = (Array.isArray(r.sub_teams?.events) ? r.sub_teams.events[0] : r.sub_teams?.events) as Row | undefined;
    if (!team || !event) continue;
    const pts = pointsByChallenge.get(r.challenge_id) ?? 0;

    const agg =
      byTeam.get(team.id) ??
      {
        teamId: team.id,
        teamName: team.name,
        teamSlug: team.slug,
        logoPath: team.logo_path ?? null,
        points: 0,
        solves: 0,
        firstBloods: 0,
        events: [] as { name: string; points: number }[],
      };
    agg.points += pts;
    agg.solves += 1;
    if (r.first_blood) agg.firstBloods += 1;

    let ev = agg.events.find((e) => e.name === event.name);
    if (!ev) {
      ev = { name: event.name, points: 0 };
      agg.events.push(ev);
      eventOrder.set(event.name, String(event.starts_at ?? ""));
    }
    ev.points += pts;

    byTeam.set(team.id, agg);
  }

  const list = [...byTeam.values()].sort(
    (a, b) => b.points - a.points || b.firstBloods - a.firstBloods || a.teamName.localeCompare(b.teamName)
  );
  // Breakdown in chronological event order.
  for (const t of list) {
    t.events.sort((a, b) =>
      String(eventOrder.get(a.name)).localeCompare(String(eventOrder.get(b.name)))
    );
  }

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
          {list.map((t, i) => (
            <div className="score-team-row" key={t.teamId}>
              <span className="score-rank">{i + 1}</span>
              {t.logoPath ? (
                <img src={logoUrl(t.logoPath)} alt={`${t.teamName} logo`} className="team-logo" />
              ) : (
                <span className="team-avatar">{String(t.teamName).slice(0, 2).toUpperCase()}</span>
              )}
              <span className="score-team-id">
                <Link href={`/teams/${t.teamSlug}`}>{t.teamName}</Link>
                <span className="muted score-events">
                  {t.events.map((e) => (
                    <span key={e.name}>
                      {e.name} <strong>{e.points}</strong>
                    </span>
                  ))}
                </span>
              </span>
              <span className="score-team-stats">
                <span className="muted">
                  {t.solves} solve{t.solves === 1 ? "" : "s"}
                  {" \u00b7 "}
                  {t.firstBloods} first blood{t.firstBloods === 1 ? "" : "s"}
                </span>
                <span className="score-points">{t.points}</span>
              </span>
            </div>
          ))}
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