import Link from "next/link";

export default function Home() {
  return (
    <div className="home-screen">
      <section className="hero">
        <h1>Story Driven OSINT<br />Capture The Flag Events</h1>
        <p className="muted hero-sub">
          The Hacktoria CTF platform. Squads, live scoreboards and write-ups,
          wrapped in a fictional layer of espionage overlaid on the real world.
        </p>
        <div className="hero-actions">
          <Link href="/login" className="btn-large">Login</Link>
          <Link href="/teams" className="btn-ghost-large">Register</Link>
        </div>
      </section>
    </div>
  );
}