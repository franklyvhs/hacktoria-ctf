import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Markdown from "@/components/Markdown";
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
 * Public write-ups library: everything from finalized events, blog style,
 * with event and author filters. The write-ups themselves live on their
 * own pages; RLS only exposes write-ups of finalized events anyway.
 */
export default async function WriteupsPage({
  searchParams,
}: {
  searchParams: { event?: string; author?: string };
}) {
  const supabase = createClient();

  const { data: eventRows } = await supabase
    .from("events")
    .select("id, name, slug")
    .eq("status", "finalized")
    .order("starts_at", { ascending: false });
  const events = (eventRows ?? []) as unknown as Row[];
  const eventIds = events.map((e) => e.id);

  const { data: challengeRows } = eventIds.length
    ? await supabase
        .from("challenge_public")
        .select("id, title, event_id")
        .in("event_id", eventIds)
    : { data: [] };
  const challenges = (challengeRows ?? []) as unknown as Row[];
  const challengeIds = challenges.map((c) => c.id);

  const { data: writeupRows } = challengeIds.length
    ? await supabase
        .from("write_ups")
        .select("id, sub_team_id, challenge_id, content, created_at")
        .in("challenge_id", challengeIds)
        .order("created_at", { ascending: false })
    : { data: [] };
  const writeups = (writeupRows ?? []) as unknown as Row[];

  const squadIds = Array.from(new Set(writeups.map((w) => w.sub_team_id)));
  const { data: squadRows } = squadIds.length
    ? await supabase
        .from("squads")
        .select("id, name, team:teams(name)")
        .in("id", squadIds)
    : { data: [] };
  const squads = (squadRows ?? []) as unknown as Row[];

  const eventById: Record<string, Row> = {};
  for (const e of events) eventById[e.id] = e;
  const challengeById: Record<string, Row> = {};
  for (const c of challenges) challengeById[c.id] = c;
  const squadById: Record<string, Row> = {};
  for (const s of squads) squadById[s.id] = s;

  function authorOf(squadId: string): string {
    const s = squadById[squadId];
    if (!s) return "Unknown squad";
    const team = Array.isArray(s.team) ? s.team[0] : s.team;
    return team ? `${team.name} / ${s.name}` : s.name;
  }

  const cards = writeups.map((w) => ({
    id: w.id as string,
    title: challengeById[w.challenge_id]?.title ?? "Challenge",
    eventName: eventById[challengeById[w.challenge_id]?.event_id]?.name ?? "",
    eventSlug: eventById[challengeById[w.challenge_id]?.event_id]?.slug ?? "",
    squadId: w.sub_team_id as string,
    author: authorOf(w.sub_team_id),
    created_at: w.created_at as string,
    content: (w.content as string) ?? "",
  }));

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
      (!authorFilter ||
        c.author === authorFilter ||
        (authorFilter === "*" && false))
  );

  // Author values contain "/" which is fine as a select value in a GET form.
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
            Author
            <select name="author" defaultValue={authorFilter}>
              <option value="">All authors</option>
              {authorOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <button>Filter</button>
          {(eventFilter || authorFilter) && (
            <Link className="ghost-button" href="/write-ups">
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
                <Link href={`/write-ups/${c.id}`}>{c.title}</Link>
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
