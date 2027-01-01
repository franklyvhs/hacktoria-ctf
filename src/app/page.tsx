import type { ReactNode } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { contentFor } from "@/lib/content";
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

  let eventLine: ReactNode = null;
  if (ongoing && ongoing.length > 0) {
    const ev = ongoing[0];
    eventLine = (
      <p className="muted hero-event">
        <span className="hero-event-live">Live now</span>{" "}
        <Link href={`/events/${ev.slug}`}>{ev.name}</Link>
      </p>
    );
  } else if (upcoming && upcoming.length > 0) {
    const ev = upcoming[0];
    eventLine = (
      <p className="muted hero-event">
        Next operation:{" "}
        <Link href={`/events/${ev.slug}`}>{ev.name}</Link>
        {" "}&middot; starts {new Date(ev.starts_at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short", hour12: false })}
      </p>
    );
  }

  return (
    <div className="home-screen">
      <section className="hero">
        <h1>Story Driven OSINT<br />Capture The Flag Events</h1>
        <p className="muted hero-sub">{subText}</p>
        {eventLine}
        <HeroActions />
      </section>
    </div>
  );
}
