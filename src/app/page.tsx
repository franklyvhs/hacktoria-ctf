import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, slug, name, starts_at, ends_at, status")
    .neq("status", "draft")
    .order("starts_at", { ascending: false })
    .limit(1);
  const current = events?.[0];

  return (
    <>
      <section className="card">
        <h1>Story Driven OSINT Capture the Flag</h1>
        <p className="muted">
          Hacktoria&apos;s platform for organized CTF events. Team up in squads of up
          to five, hunt flags across the internet, and climb the live scoreboard.
        </p>
        {current && (
          <p>
            <Link href={`/events/${current.slug}`}>{current.name}</Link>{" "}
            <span className="muted">
              {current.status === "live"
                ? "is live now"
                : current.status === "finalized"
                  ? "has concluded"
                  : `starts ${new Date(current.starts_at).toLocaleString()}`}
            </span>
          </p>
        )}
      </section>
      <section className="card">
        <h2>How it works</h2>
        <ol>
          <li><strong>Register or log in</strong> when the event opens.</li>
          <li><strong>Join a team</strong> with an invite code, or register a new one. First to register becomes team admin.</li>
          <li><strong>Pick a sub-team</strong> of up to five for the event. Solo players get a sub-team of one.</li>
          <li><strong>Submit answers</strong> on the event page. Every solve counts for your sub-team, live on the scoreboard.</li>
          <li><strong>Write up your solves</strong> after the event for bonus points.</li>
        </ol>
        <p>
          <Link href="/events">Browse past events</Link>
        </p>
      </section>
    </>
  );
}
