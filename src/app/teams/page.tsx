import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import TeamsClient from "@/components/TeamsClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Teams — Hacktoria CTF",
  description: "Browse the teams competing on Hacktoria CTF.",
};

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

export default async function TeamsPage() {
  const supabase = createClient();

  const { data: teamRows } = await supabase
    .from("teams")
    .select("id, slug, name, bio, logo_path, team_members(count)")
    .order("name");

  const teams = (teamRows ?? []) as unknown as Row[];
  const logoUrl = (path: string) =>
    `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${path}`;

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        teams
      </h1>
      <p className="muted">
        Teams are permanent groups of agents. For each event, up to five
        team members form a sub-team to play. Create a team, or join one
        with an invite code.
      </p>

      <TeamsClient />

      <h2>Directory</h2>
      <div className="team-grid">
        {teams.map((t) => {
          const count =
            (Array.isArray(t.team_members) ? t.team_members[0]?.count : t.team_members?.count) ?? 0;
          return (
            <a key={t.id} href={`/teams/${t.slug}`} className="card team-card">
              {t.logo_path ? (
                <img src={logoUrl(t.logo_path)} alt={`${t.name} logo`} className="team-logo" />
              ) : (
                <span className="team-avatar">{String(t.name).slice(0, 2).toUpperCase()}</span>
              )}
              <span>
                <strong>{t.name}</strong>
                <span className="muted team-card-meta">
                  {count} member{count === 1 ? "" : "s"}
                </span>
              </span>
            </a>
          );
        })}
        {!teams.length && <p className="muted">No teams yet. Yours could be the first.</p>}
      </div>
    </>
  );
}