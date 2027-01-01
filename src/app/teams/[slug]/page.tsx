import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import TeamManage from "@/components/TeamManage";
import ChangeName from "@/components/ChangeName";
import Squads from "@/components/Squads";

export const dynamic = "force-dynamic";

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

export default async function TeamPage({ params }: { params: { slug: string } }) {
  const supabase = createClient();

  const teamRes = await supabase
    .from("teams")
    .select("id, slug, name, bio, logo_path, invite_code")
    .eq("slug", params.slug)
    .maybeSingle();
  if (teamRes.error) {
    return (
      <>
        <h1 className="kicker">// Team</h1>
        <div className="card">
          <p className="error">
            Database query failed: {teamRes.error.message}
          </p>
          <p className="muted">
            If this mentions permissions (e.g. "permission denied for table
            teams"), the anon/authenticated database roles are missing their
            table grants; run the GRANT statements from the setup notes in
            the Supabase SQL editor.
          </p>
        </div>
      </>
    );
  }
  const team = teamRes.data as Row | null;
  if (!team) notFound();

  // Members + display names. team_members has no direct foreign key to
  // profiles (both reference auth.users), so fetch in two steps instead
  // of embedding.
  const { data: memberRows } = await supabase
    .from("team_members")
    .select("user_id, role, joined_at")
    .eq("team_id", team.id)
    .order("joined_at");
  const members = (memberRows ?? []) as unknown as Row[];
  const { data: profileRows } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", members.map((m) => m.user_id));
  const namesById = new Map<string, string>(
    ((profileRows ?? []) as unknown as Row[]).map((p) => [p.id, p.display_name])
  );

  // Is the viewer an admin of this team?
  const { data: { user } } = await supabase.auth.getUser();
  let viewerRole: string | null = null;
  if (user) {
    const { data: me } = await supabase
      .from("team_members")
      .select("role")
      .eq("team_id", team.id)
      .eq("user_id", user.id)
      .maybeSingle();
    viewerRole = (me as Row | null)?.role ?? null;
  }
  const viewerIsAdmin = viewerRole === "admin";
  const viewerIsMember = viewerRole !== null;

  const logoUrl = team.logo_path
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${team.logo_path}`
    : null;
  const initials = String(team.name).slice(0, 2).toUpperCase();

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        <Link href="/teams">teams</Link>
        <span className="sep"> / </span>
        {team.name}
      </h1>

      <section className="card team-header">
        {logoUrl ? (
          <img src={logoUrl} alt={`${team.name} logo`} className="team-logo-lg" />
        ) : (
          <span className="team-avatar-lg">{initials}</span>
        )}
        <div>
          <h2 className="team-name">{team.name}</h2>
          {team.bio ? (
            <p className="muted">{team.bio}</p>
          ) : (
            <p className="muted">No bio yet.</p>
          )}
        </div>
      </section>

      <h2>Members</h2>
        <section className="card">
        <ul className="member-list">
          {members.map((m) => (
            <li key={String(m.joined_at)}>
              {user && m.user_id === user.id ? (
                <ChangeName current={namesById.get(m.user_id) ?? "Unknown"} />
              ) : (
                namesById.get(m.user_id) ?? "Unknown"
              )}
              {m.role === "admin" && <span className="badge">admin</span>}
            </li>
          ))}
        </ul>
      </section>

      <Squads teamId={String(team.id)} isAdmin={viewerIsAdmin} isMember={viewerIsMember} />

      {viewerIsAdmin && (
        <TeamManage
          team={{
            id: team.id,
            name: team.name,
            bio: team.bio,
            logo_path: team.logo_path,
            invite_code: team.invite_code,
          }}
        />
      )}
    </>
  );
}