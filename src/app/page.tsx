import Link from "next/link";

export const dynamic = "force-dynamic";

export default function Home() {
  return (
    <section className="hero hero-minimal">
      <h1>Story Driven OSINT<br />Capture The Flag Events</h1>
      <p className="muted hero-sub">
        The Hacktoria CTF platform. Squads, live scoreboards and write-ups,
        wrapped in a fictional layer of espionage overlaid on the real world.
      </p>
      <div className="hero-actions">
        <Link href="/login" className="btn-large">Login</Link>
        <Link href="/teams" className="btn-ghost-large">Register</Link>
      </div>
      <p className="hero-links">
        <Link href="/story">The story</Link>
        <span aria-hidden="true">&nbsp;&middot;&nbsp;</span>
        <Link href="/how-to-play">How to play</Link>
        <span aria-hidden="true">&nbsp;&middot;&nbsp;</span>
        <Link href="/events">Events</Link>
        <span aria-hidden="true">&nbsp;&middot;&nbsp;</span>
        <Link href="/scoreboard">Global scoreboard</Link>
      </p>
    </section>
  );
}