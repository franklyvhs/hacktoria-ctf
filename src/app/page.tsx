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
      <section className="hero">
        <p className="hero-kicker">SERPENT FIELD OPERATIONS</p>
        <h1>Story Driven OSINT<br />Capture the Flag</h1>
        <p className="muted hero-sub">
          Hacktoria&apos;s platform for organized CTF events. Team up in squads
          of up to five, hunt flags across the internet, and climb the live
          scoreboard. Passwordless: your email is your ticket in.
        </p>
        <div className="hero-actions">
          <Link href="/login" className="btn-large">Get started — log in</Link>
          <a href="https://play.hacktoria.com" className="btn-ghost-large">
            Play the game
          </a>
        </div>
        {current && (
          <p className="hero-event">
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

      <section className="feature-grid">
        <div className="card">
          <h3>🔎 Real-world OSINT</h3>
          <p className="muted">
            Geolocation, forensics, maritime and social challenges woven into a
            story of Special Agent K and SERPENT.
          </p>
        </div>
        <div className="card">
          <h3>👥 Squads of up to five</h3>
          <p className="muted">
            Register a team, share your invite code, and split into sub-teams.
            Every solve counts live on the scoreboard.
          </p>
        </div>
        <div className="card">
          <h3>🏆 Live scoreboard &amp; write-ups</h3>
          <p className="muted">
            Watch teams pull ahead in real time, then earn bonus points with
            your write-ups after the event.
          </p>
        </div>
      </section>

      <section className="card">
        <h2>How it works</h2>
        <ol className="how-list">
          <li><strong>Request a magic link</strong> with your email — no passwords, ever.</li>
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