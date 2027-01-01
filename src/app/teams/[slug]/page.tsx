import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TeamManage from "@/components/TeamManage";

export const dynamic = "force-dynamic";

export default async function TeamPage({ params }: { params: { slug: string } }) {
  const supabase = createClient();
  const { data: team } = await supabase
    .from("teams")
    .select("*")
    .eq("slug", params.slug)
    .single();
  if (!team) notFound();

  const { data: members } = await supabase
    .from("team_members")
    .select("role, joined_at, profile:profiles!inner(display_name)")
    .eq("team_id", team.id)
    .order("joined_at");

  // Is the viewer an admin of this team?
  const { data: { user } } = await supabase.auth.getUser();
  let viewerIsAdmin = false;
  if (user) {
    const { data: me } = await supabase
      .from("team_members")
      .select("role")
      .eq("team_id", team.id)
      .eq("user_id", user.id)
      .single();
    viewerIsAdmin = me?.role === "admin";
  }

  const logoUrl = team.logo_path
    ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/team-logos/${team.logo_path}`
    : null;

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
        {logoUrl && (
          <img src={logoUrl} alt={`${team.name} logo`} style={{ height: "3rem" }} />
        )}
        <p className="kicker">// Team</p>
      <h1>{team.name}</h1>
      </div>
      {team.bio && <p style={{ whiteSpace: "pre-wrap" }}>{team.bio}</p>}
      <section className="card">
        <h2>Members</h2>
        <ul>
          {members?.map((m) => {
            const profile = Array.isArray(m.profile)
              ? m.profile[0]
              : m.profile;
            return (
              <li key={String(m.joined_at)}>
                {(profile as { display_name: string })?.display_name ?? "Unknown"}
                {m.role === "admin" && <span className="muted"> (admin)</span>}
              </li>
            );
          })}
        </ul>
      </section>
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