/**
 * Editable site content (lightweight CMS).
 *
 * The copy for the content pages lives in the `site_content` table
 * (key -> markdown text) so it can be edited from /admin without a deploy.
 * The values below are the built-in fallbacks: they are what a page shows
 * when no row exists yet for a key, and what the admin editor pre-fills
 * so there is always a sane starting point.
 */

export type ContentKey = "home_hero_sub" | "story" | "how_to_play";

export type ContentEntry = {
  /** Human-readable label shown in the admin editor. */
  label: string;
  /** Where this content is shown. */
  location: string;
  /** Default markdown shown when the database has no row for this key. */
  body: string;
};

export const DEFAULT_CONTENT: Record<ContentKey, ContentEntry> = {
  home_hero_sub: {
    label: "Homepage intro text",
    location: "Homepage, directly under the title",
    body: "Hacktoria organizes monthly capture the flag events, overlaying a fictional world of espionage over the real world around us. Create or join your team and prove yourself on the global OSINT stage. Free to play, forever.",
  },
  story: {
    label: "Story page",
    location: "/story",
    body: `## SERPENT

The most elusive clandestine espionage agency in the world. No headquarters you can find on a map, no names on record, no flag on the wall. What SERPENT has instead is reach: a fictional layer of espionage overlaid on the real world, operating in the open, hidden in plain sight.

SERPENT does not break into buildings. It breaks into the truth. Its weapons are the ones everyone carries: open sources. Satellite imagery, shipping lanes, social networks, leaked databases, old newspapers and forgotten government archives. Its analysts piece together what really happened from what everyone can see, but nobody looks at.

## Special Agent K (that's you)

You are an elite Open Source Intelligence analyst working for SERPENT. Every event on this platform is an operation briefing addressed to you: a story that has gone wrong somewhere in the real world, and a trail of digital evidence left behind.

Your job is to follow the trail. Geolocate the photo. Identify the vessel. Trace the payment. Name the person behind the alias. Every solved challenge is a piece of the story clicking into place, and every point you score is recorded in the agency's permanent operational record: the global scoreboard.

## The operations

Events are organized operations with a fixed window: when an operation goes live, sub-teams of up to five agents compete to solve its challenges first. When the window closes, the write-up phase begins, agents document how they cracked each challenge, and the best write-ups earn bonus points. Once an operation is finalized, its record becomes public for everyone to study.

Everything you play is fiction. The techniques you use to play it are real.`,
  },
  how_to_play: {
    label: "How to play page",
    location: "/how-to-play",
    body: `## 1. Get your clearance

Log in with your email, we send a one-time link, no passwords. Your email is your identity as an agent.

## 2. Join a team

Teams are permanent groups of agents. Register a new team (you become its admin: invite code, logo, bio, other admins), or join an existing one with its invite code.

## 3. Pick a sub-team

Each event is played by a sub-team of up to five members from your team. Joining a sub-team is your registration for that event. Playing alone? You get a sub-team of one.

## 4. Solve challenges

When an event goes live, its challenges unlock on the event page. Read the briefing, follow the story, and submit your answer for each challenge. Every solve counts live on the scoreboard, the first squad to solve a challenge gets a first-blood mark. Answers are checked the moment you submit: right is right, wrong costs nothing but a one-minute cooldown.

## 5. Write up your solves

After an event ends, the write-up window opens. For each challenge you solved, submit a write-up: how you did it, step by step. Command grades every write-up, okay, decent or perfect, and the best ones earn bonus points on the scoreboard.

## 6. The permanent record

When an event is finalized, its full record becomes public: the final scoreboard, the score history chart, and the graded write-ups. Your points across all events add up on the [global scoreboard](/scoreboard).`,
  },
};

export function contentFor(rows: { key: string; content: string }[] | null, key: ContentKey): string {
  const row = rows?.find((r) => r.key === key);
  const text = row?.content?.trim();
  return text && row ? row.content : DEFAULT_CONTENT[key].body;
}
