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
 * A single public write-up: one squad's story of one event. RLS only
 * serves write-ups of finalized events to the public, and we double-check
 * the event status before rendering.
 */
export default async function WriteupPage({ params }: { params: { id: string } }) {
  const supabase = createClient();

  const { data: w } = await supabase
    .from("write_ups")
    .select(
      "id, content, grade, bonus_points, created_at, events(id, name, slug, status), teams(name), squads(name)"
    )
    .eq("id", params.id)
    .maybeSingle();
  const writeup = w as Row | null;
  if (!writeup) notFound();

  const ev = Array.isArray(writeup.events) ? writeup.events[0] : writeup.events;
  const team = Array.isArray(writeup.teams) ? writeup.teams[0] : writeup.teams;
  const event = ev as Row | null;
  if (!event || event.status !== "finalized") notFound();
  const squad = Array.isArray(writeup.squads) ? writeup.squads[0] : writeup.squads;
  const teamName = (team?.name as string) ?? null;
  const author = (squad?.name as string) ?? teamName ?? "Unknown squad";

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        <Link href="/write-ups">write-ups</Link>
        <span className="sep"> / </span>
        {event.name}
      </h1>

      <section className="card">
        <h2>{event.name} - {author}</h2>
        <p className="muted event-meta">
          <Link href={`/events/${event.slug}`}>{event.name}</Link> &middot; {author}{" "}
          &middot; {formatDay(writeup.created_at)}
        </p>
        {writeup.grade && (
          <p>
            <span className={writeup.grade === "denied" ? "muted" : "solved-mark"}>
              {writeup.grade === "denied"
                ? "Denied: no bonus"
                : `Graded: ${String(writeup.grade)} (+${String(writeup.bonus_points)} pts)`}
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
