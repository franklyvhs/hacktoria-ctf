import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import EventStatus from "@/components/EventStatus";
import { formatRange } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function EventsArchive() {
  const supabase = createClient();
  const { data: events } = await supabase
    .from("events")
    .select("slug, name, starts_at, ends_at, status, image_path")
    .order("starts_at", { ascending: false });

  return (
    <>
      <h1 className="kicker">
        // <Link href="/">hacktoria</Link>
        <span className="sep"> / </span>
        events
      </h1>
      <div className="events-list">
        {events?.map((e) => (
          <div key={e.slug} className="card event-row">
            {e.image_path && (
              <img
                className="event-thumb"
                src={supabase.storage
                  .from("event-images")
                  .getPublicUrl(e.image_path.replace(/\.webp$/, "-thumb.webp"))
                  .data.publicUrl}
                alt={e.name}
                loading="lazy"
              />
            )}
            <div className="event-row-text">
              <h2>
                <Link href={`/events/${e.slug}`}>{e.name}</Link>
              </h2>
              <p className="muted event-meta">
                {formatRange(e.starts_at, e.ends_at)} &middot; <EventStatus status={e.status} />
              </p>
            </div>
          </div>
        ))}
        {!events?.length && <p className="muted">No events yet. The first one is coming soon.</p>}
      </div>
    </>
  );
}
