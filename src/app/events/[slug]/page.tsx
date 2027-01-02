import { notFound } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import EventLive from "@/components/EventLive";
import EventStatus from "@/components/EventStatus";
import EventFlow from "@/components/EventFlow";
import LocalTime from "@/components/LocalTime";
import Markdown from "@/components/Markdown";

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

  // Super admins can preview upcoming (draft) events in full, to test-run
  // challenges before the event goes live. Everyone else gets the teaser.
  let isSuperAdmin = false;
  if (user) {
    const { data: adminFlag } = await supabase.rpc("is_super_admin", {
      p_user: user.id,
    });
    isSuperAdmin = !!adminFlag;
  }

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
        {/* Renders in the visitor's local timezone; UTC on the server. */}
        <LocalTime startsAt={event.starts_at} endsAt={event.ends_at} /> &middot;{" "}
        <EventStatus status={event.status} />
      </p>
      <EventFlow status={event.status} />
      {event.image_path && (
        <img
          className="event-image"
          src={supabase.storage.from("event-images").getPublicUrl(event.image_path).data.publicUrl}
          alt={event.name}
        />
      )}
      {event.briefing && (event.status !== "draft" || isSuperAdmin) && (
        <>
          <h2>Briefing</h2>
          {/* Markdown renders its own .card per heading-group; no outer card,
              otherwise briefings show a box inside a box. */}
          <Markdown text={event.briefing} />
        </>
      )}
      {event.status === "draft" && !isSuperAdmin ? (
        <section className="card">
          <p className="muted">
            This event has not started yet. Challenges unlock when the event goes live.
          </p>
        </section>
      ) : (
        event.status === "draft" && (
          <section className="card" style={{ borderColor: "#ffd54d" }}>
            <p className="muted">
              Draft preview: only super admins can see this event. Answers can
              be submitted to test the challenges before going live.
            </p>
          </section>
        )
      )}
      {event.status !== "draft" || isSuperAdmin ? (
        <EventLive
          event={event}
          challenges={challenges ?? []}
          userId={user?.id ?? null}
        />
      ) : null}
    </>
  );
}
