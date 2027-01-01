import Link from "next/link";

export const metadata = {
  title: "The Story — Hacktoria CTF",
  description: "SERPENT, the most elusive clandestine espionage agency, and Special Agent K: you.",
};

export default function StoryPage() {
  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        story
      </h1>

      <h2>SERPENT</h2>
        <section className="card">
        <p>
          The most elusive clandestine espionage agency in the world. No
          headquarters you can find on a map, no names on record, no flag on
          the wall. What SERPENT has instead is reach: a fictional layer of
          espionage overlaid on the real world, operating in the open,
          hidden in plain sight.
        </p>
        <p>
          SERPENT does not break into buildings. It breaks into the truth.
          Its weapons are the ones everyone carries: open sources. Satellite
          imagery, shipping lanes, social networks, leaked databases, old
          newspapers and forgotten government archives. Its analysts piece
          together what really happened from what everyone can see &mdash;
          but nobody looks at.
        </p>
      </section>

      <h2>Special Agent K &mdash; that&apos;s you</h2>
        <section className="card">
        <p>
          You are an elite Open Source Intelligence analyst working for
          SERPENT. Every event on this platform is an operation briefing
          addressed to you: a story that has gone wrong somewhere in the
          real world, and a trail of digital evidence left behind.
        </p>
        <p>
          Your job is to follow the trail. Geolocate the photo. Identify the
          vessel. Trace the payment. Name the person behind the alias. Every
          solved challenge is a piece of the story clicking into place, and
          every point you score is recorded in the agency&apos;s permanent
          operational record: the global scoreboard.
        </p>
      </section>

      <h2>The operations</h2>
        <section className="card">
        <p>
          Events are organized operations with a fixed window: when an
          operation goes live, sub-teams of up to five agents compete to solve
          its challenges first. When the window closes, the write-up phase
          begins &mdash; agents document how they cracked each challenge,
          and the best write-ups earn bonus points. Once an operation is
          finalized, its record becomes public for everyone to study.
        </p>
        <p className="muted">
          Everything you play is fiction. The techniques you use to play it
          are real.
        </p>
      </section>

      <p>
        <Link href="/how-to-play">How to play</Link>
        {" "}&middot;{" "}
        <Link href="/events">Browse the operations</Link>
      </p>
    </>
  );
}