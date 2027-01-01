successfully downloaded text file (SHA: 53337c56acf7290d3e193f399a6e1821c83478cf)
import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import EventLive from "@/components/EventLive";
import EventStatus from "@/components/EventStatus";
import { formatRange } from "@/lib/format";
import EventFlow from "@/components/EventFlow";

export default async function EventPage({ params }: { params: { slug: string } }) {
  const supabase = createClient();
  const { data: event } = await supabase
    .from("events")
    .select("*")
    .eq("slug", params.slug)
    .neq("status", "draft")
    .single();
  if (!event) notFound();

  const { data: challenges } = await supabase
    .from("challenge_public")
    .select("id, title, description, points, published")
    .eq("event_id", event.id)
    .eq("published", true)
    .order("created_at");

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        <Link href="/events">events</Link>
        <span className="sep"> / </span>
        {event.name}
      </h1>
      <p className="muted event-meta">
        {formatRange(event.starts_at, event.ends_at)} &middot; <EventStatus status={event.status} />
      </p>
      <EventFlow status={event.status} />
      {event.briefing && (
        <section className="card">
          <h2>Briefing</h2>
          <p style={{ whiteSpace: "pre-wrap" }}>{event.briefing}</p>
        </section>
      )}
      <EventLive
        event={event}
        challenges={challenges ?? []}
        userId={user?.id ?? null}
      />
    </>
  );
}
