import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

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

  return (
    <>
      <h1>{team.name}</h1>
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
    </>
  );
}
