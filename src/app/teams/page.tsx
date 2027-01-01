import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import TeamsClient from "@/components/TeamsClient";
import TeamDirectory from "@/components/TeamDirectory";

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

  const teams = ((teamRows ?? []) as unknown as Row[]).map((t) => {
    const count =
      (Array.isArray(t.team_members) ? t.team_members[0]?.count : t.team_members?.count) ?? 0;
    return {
      id: t.id,
      slug: t.slug,
      name: t.name,
      count,
      logoUrl: t.logo_path
        ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${t.logo_path}`
        : null,
    };
  });

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        teams
      </h1>
      <p className="muted">
        Teams are permanent groups of agents. Inside a team, squads of up to
        five play and score together, so solo agents compete fairly with big
        groups, and a large team simply fields several squads. Create a
        team, or join one with an invite code.
      </p>

      <TeamsClient />

      <h2>Directory</h2>
      <TeamDirectory teams={teams} />
    </>
  );
}