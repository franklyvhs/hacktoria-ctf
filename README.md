# hacktoria-ctf

Hacktoria's platform for story driven OSINT CTF events: teams, sub-teams, live
scoreboards, answer submission, write-ups, and a public archive of past events.

Runs at **ctf.hacktoria.com**.

## Stack

- [Next.js](https://nextjs.org) 14 (App Router) + TypeScript
- [Supabase](https://supabase.com): Postgres, Auth, Realtime, Storage
- HMAC-SHA256 answer hashing (secret lives in server env only)

## Getting started

1. `npm install`
2. Create a Supabase project, then apply the migration:
   `supabase/migrations/0001_init.sql` (via the SQL editor or `supabase db push`)
3. Make yourself super admin in Supabase:
   `alter database postgres set app.super_admins = 'your-email';`
   (matched against `profiles.display_name`, which defaults to the email prefix)
4. Copy `.env.example` to `.env.local` and fill in the values
5. `npm run dev`

## How it works

- **Teams** have unlimited members, joined via invite code. First registrant
  becomes admin; admins invite/remove members and promote other admins. A team
  always keeps at least one admin (the last one cannot leave).
- **Sub-teams** of max 5 are the unit that plays an event. Members join
  sub-teams themselves; joining one is implicitly the event registration.
  No switching once an event starts.
- **Answers** are checked server-side only. The stored value is an HMAC-SHA256
  digest of the normalized answer; the client never sees answers or hashes.
- **Scoreboard** is live (Supabase Realtime on `solves`), with progress bars on
  the event page.
- **Event lifecycle**: draft &rarr; live &rarr; write-ups (1 day) &rarr; finalized.
  Finalized events become permanent archive pages with scoreboard, score
  history and public write-ups.
- **Write-ups** are graded Okay / Decent / Perfect, each adding bonus points.

## Security notes

- All mutations run in Postgres `security definer` functions with `auth.uid()`
  checks; RLS blocks direct table access.
- Challenge attachments live in a private bucket behind signed URLs.
- The repo is public: never commit secrets (`.env.local` is gitignored).
