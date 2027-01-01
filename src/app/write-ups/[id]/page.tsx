import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Markdown from "@/components/Markdown";
import { formatDay } from "@/lib/format";

export const dynamic = "force-dynamic";

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

/**
 * A single public write-up. RLS only serves write-ups of finalized events to
 * the public, and we double-check the event status before rendering.
 */
export default async function WriteupPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: w } = await supabase
    .from("write_ups")
    .select("id, sub_team_id, challenge_id, content, grade, bonus_points, created_at")
    .eq("id", params.id)
    .maybeSingle();
  const writeup = w as Row | null;
  if (!writeup) notFound();

  const { data: c } = await supabase
    .from("challenge_public")
    .select("id, title, event_id")
    .eq("id", writeup.challenge_id)
    .maybeSingle();
  const challenge = c as Row | null;
  if (!challenge) notFound();

  const { data: e } = await supabase
    .from("events")
    .select("id, name, slug, status")
    .eq("id", challenge.event_id)
    .maybeSingle();
  const event = e as Row | null;
  if (!event || event.status !== "finalized") notFound();

  const { data: s } = await supabase
    .from("squads")
    .select("id, name, team:teams(name)")
    .eq("id", writeup.sub_team_id)
    .maybeSingle();
  const squad = s as Row | null;
  const team = squad?.team && (Array.isArray(squad.team) ? squad.team[0] : squad.team);
  const author = squad
    ? team
      ? `${team.name} / ${squad.name}`
      : squad.name
    : "Unknown squad";

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        <Link href="/write-ups">write-ups</Link>
        <span className="sep"> / </span>
        {challenge.title}
      </h1>

      <section className="card">
        <h2>{challenge.title}</h2>
        <p className="muted event-meta">
          <Link href={`/events/${event.slug}`}>{event.name}</Link> &middot; {author}{" "}
          &middot; {formatDay(writeup.created_at)}
        </p>
        {writeup.grade && (
          <p>
            <span className="solved-mark">
              Graded: {String(writeup.grade)} (+{String(writeup.bonus_points)} pts)
            </span>
          </p>
        )}
        <div className="writeup-body">
          <Markdown text={(writeup.content as string) ?? ""} />
        </div>
      </section>

      <p>
        <Link href="/write-ups">All write-ups</Link>
      </p>
    </>
  );
}
