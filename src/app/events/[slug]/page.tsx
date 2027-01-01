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
      {event.image_path && (
        <img
          className="event-image"
          src={supabase.storage.from("event-images").getPublicUrl(event.image_path).data.publicUrl}
          alt={event.name}
        />
      )}
      {event.briefing && event.status !== "draft" && (
        <>
          <h2>Briefing</h2>
          <section className="card">
            <p style={{ whiteSpace: "pre-wrap" }}>{event.briefing}</p>
          </section>
        </>
      )}
      {event.status === "draft" ? (
        <section className="card">
          <p className="muted">
            This event has not started yet. Challenges unlock when the event goes live.
          </p>
        </section>
      ) : (
        <EventLive
          event={event}
          challenges={challenges ?? []}
          userId={user?.id ?? null}
        />
      )}
    </>
  );
}
