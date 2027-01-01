import Link from "next/link";

export default function Home() {
  return (
    <div className="home-screen">
      <section className="hero">
        <h1>Story Driven OSINT<br />Capture The Flag Events</h1>
        <p className="muted hero-sub">
          Hacktoria organizes monthly capture the flag events, overlaying a
          fictional world of espionage over the real world around us. Create
          or join your team and prove yourself on the global OSINT stage.
          Free to play, forever.
        </p>
        <div className="hero-actions">
          <Link href="/login" className="btn-large">Login</Link>
          <Link href="/login" className="btn-ghost-large">Register</Link>
        </div>
      </section>
    </div>
  );
}