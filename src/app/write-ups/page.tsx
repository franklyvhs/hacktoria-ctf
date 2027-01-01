import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatDay } from "@/lib/format";

export const dynamic = "force-dynamic";

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

export const metadata = {
  title: "Write-ups — Hacktoria CTF",
  description: "Player write-ups from Hacktoria CTF events.",
};

/**
 * Public write-ups library: one write-up per squad per finalized event,
 * blog style, with event and team filters. The write-ups themselves
 * live on their own pages; RLS only exposes write-ups of finalized
 * events anyway.
 */
export default async function WriteupsPage({
  searchParams,
}: {
  searchParams: { event?: string; author?: string };
}) {
  const supabase = createClient();

  const { data: writeupRows } = await supabase
    .from("write_ups")
    .select(
      "id, content, created_at, grade, events!inner(id, name, slug, status), teams(name), squads(name)"
    )
    .eq("events.status", "finalized")
    .order("created_at", { ascending: false });
  // Denied write-ups stay in the admin record but not in the public library.
  const writeups = ((writeupRows ?? []) as unknown as Row[]).filter(
    (w) => w.grade !== "denied"
  );

  const { data: eventRows } = await supabase
    .from("events")
    .select("id, name, slug")
    .eq("status", "finalized")
    .order("starts_at", { ascending: false });
  const events = (eventRows ?? []) as unknown as Row[];

  const cards = writeups.map((w) => {
    const ev = Array.isArray(w.events) ? w.events[0] : w.events;
    const team = Array.isArray(w.teams) ? w.teams[0] : w.teams;
    const squad = Array.isArray(w.squads) ? w.squads[0] : w.squads;
    const teamName = (team?.name as string) ?? null;
    return {
      id: w.id as string,
      eventName: (ev?.name as string) ?? "",
      eventSlug: (ev?.slug as string) ?? "",
      author: (squad?.name as string) ?? teamName ?? "Unknown squad",
      authorTeam: teamName,
      created_at: w.created_at as string,
      content: (w.content as string) ?? "",
    };
  });

  // Distinct filter options.
  const authorOptions = Array.from(new Set(cards.map((c) => c.author))).sort();
  const eventOptions = events
    .filter((e) => cards.some((c) => c.eventSlug === e.slug))
    .map((e) => ({ name: e.name as string, slug: e.slug as string }));

  const eventFilter = searchParams.event ?? "";
  const authorFilter = searchParams.author ?? "";
  const filtered = cards.filter(
    (c) =>
      (!eventFilter || c.eventSlug === eventFilter) &&
      (!authorFilter || c.author === authorFilter)
  );

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        write-ups
      </h1>

      {cards.length > 0 && (
        <form className="writeup-filters" method="get">
          <label className="muted">
            Event
            <select name="event" defaultValue={eventFilter}>
              <option value="">All events</option>
              {eventOptions.map((e) => (
                <option key={e.slug} value={e.slug}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label className="muted">
            Squad
            <select name="author" defaultValue={authorFilter}>
              <option value="">All squads</option>
              {authorOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <button>Filter</button>
          {(eventFilter || authorFilter) && (
            <Link href="/write-ups" className="muted">
              Clear
            </Link>
          )}
        </form>
      )}

      <div className="events-list">
        {filtered.map((c) => {
          const excerpt = c.content
            .replace(/[#*_`>~]/g, "")
            .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
            .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
            .replace(/\s+/g, " ")
            .trim();
          const short =
            excerpt.length > 200
              ? excerpt.slice(0, 200).replace(/\s+\S*$/, "") + "..."
              : excerpt;
          return (
            <div key={c.id} className="card">
              <h2>
                <Link href={`/write-ups/${c.id}`}>
                  {c.eventName ? c.eventName + " - " + c.author : "Write-up"}
                </Link>
              </h2>
              <p className="muted event-meta">
                {c.eventName} &middot; {c.author} &middot; {formatDay(c.created_at)}
              </p>
              {short && <p>{short}</p>}
            </div>
          );
        })}
        {!filtered.length && (
          <p className="muted">
            No write-ups{eventFilter || authorFilter ? " for that filter" : ""} yet.{" "}
            <Link href="/events">Browse the events</Link> and be the first to solve something.
          </p>
        )}
      </div>
    </>
  );
}
