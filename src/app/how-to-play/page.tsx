import Link from "next/link";

export const metadata = {
  title: "How to Play — Hacktoria CTF",
  description: "How Hacktoria CTF events work: teams, sub-teams, solving and write-ups.",
};

export default function HowToPlayPage() {
  return (
    <>
      <p className="kicker">// OPERATIONAL MANUAL</p>
      <h1>How to Play</h1>

      <section className="card">
        <h2>1. Get your clearance</h2>
        <p>
          Log in with your email &mdash; we send a one-time link, no
          passwords. Your email is your identity as an agent.
        </p>
      </section>

      <section className="card">
        <h2>2. Join a team</h2>
        <p>
          Teams are permanent squads of agents. Register a new team (you
          become its admin: invite code, logo, bio, other admins), or join
          an existing one with its invite code.
        </p>
      </section>

      <section className="card">
        <h2>3. Pick a sub-team</h2>
        <p>
          Each event is played by a sub-team of up to five agents from your
          team. Joining a sub-team is your registration for that event.
          Playing alone? You get a sub-team of one.
        </p>
      </section>

      <section className="card">
        <h2>4. Solve challenges</h2>
        <p>
          When an event goes live, its challenges unlock on the event page.
          Read the briefing, follow the story, and submit your answer for
          each challenge. Every solve counts live on the scoreboard &mdash;
          the first squad to solve a challenge gets a first-blood mark.
          Answers are checked the moment you submit: right is right, wrong
          costs nothing but a one-minute cooldown.
        </p>
      </section>

      <section className="card">
        <h2>5. Write up your solves</h2>
        <p>
          After an event ends, the write-up window opens. For each challenge
          you solved, submit a write-up: how you did it, step by step.
          Command grades every write-up &mdash; okay, decent or perfect
          &mdash; and the best ones earn bonus points on the scoreboard.
        </p>
      </section>

      <section className="card">
        <h2>6. The permanent record</h2>
        <p>
          When an event is finalized, its full record becomes public: the
          final scoreboard, the score history chart, and the graded
          write-ups. Your points across all events add up on the{" "}
          <Link href="/scoreboard">global scoreboard</Link>.
        </p>
      </section>

      <p>
        <Link href="/events">Browse the events</Link>
        {" "}&middot;{" "}
        <Link href="/story">The story</Link>
      </p>
    </>
  );
}