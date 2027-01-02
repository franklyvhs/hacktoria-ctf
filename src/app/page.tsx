import type { ReactNode } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { contentFor } from "@/lib/content";
import LocalTime from "@/components/LocalTime";
import HeroActions from "@/components/HeroActions";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = createClient();
  const { data: contentRows } = await supabase
    .from("site_content")
    .select("key, content")
    .in("key", ["home_hero_sub"]);
  const subText = contentFor(contentRows, "home_hero_sub");

  const now = new Date().toISOString();

  // Ongoing: a live event whose window contains this moment.
  const { data: ongoing } = await supabase
    .from("events")
    .select("slug, name, starts_at, ends_at, status")
    .eq("status", "live")
    .lte("starts_at", now)
    .gte("ends_at", now)
    .order("starts_at", { ascending: false })
    .limit(1);

  // Upcoming: the soonest scheduled event that has not started yet.
  const { data: upcoming } = await supabase
    .from("events")
    .select("slug, name, starts_at, ends_at, status")
    .in("status", ["draft", "live"])
    .gt("starts_at", now)
    .order("starts_at", { ascending: true })
    .limit(1);

  const eventLines: ReactNode[] = [];
  if (ongoing && ongoing.length > 0) {
    const ev = ongoing[0];
    eventLines.push(
      <p key="live" className="hero-event hero-event-live">
        <span className="status-dot" aria-hidden="true" />
        CTF Event Live Now: <Link href={`/events/${ev.slug}`}>{ev.name}</Link>
      </p>
    );
  }
  if (upcoming && upcoming.length > 0) {
    const ev = upcoming[0];
    eventLines.push(
      <p key="upcoming" className="hero-event hero-event-upcoming">
        <span className="status-dot" aria-hidden="true" />
        {/* Renders in the visitor's local timezone; UTC on the server. */}
        Upcoming Event, <LocalTime startsAt={ev.starts_at} />:{" "}
        <Link href={`/events/${ev.slug}`}>{ev.name}</Link>
      </p>
    );
  }

  return (
    <div className="home-screen">
      <section className="hero">
        <h1>Story Driven OSINT<br />Capture The Flag Events</h1>
        <p className="muted hero-sub">{subText}</p>
        {eventLines}
        <HeroActions />
      </section>
    </div>
  );
}
