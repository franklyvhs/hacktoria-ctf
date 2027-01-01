successfully downloaded text file (SHA: 99ad87e5550e30bdcb8f8f3928621934f3d5df38)
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import EventStatus from "@/components/EventStatus";
import { formatRange } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function EventsArchive() {
  const supabase = createClient();
  const { data: events } = await supabase
    .from("events")
    .select("slug, name, starts_at, ends_at, status")
    .neq("status", "draft")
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
          <div key={e.slug} className="card">
            <h2>
              <Link href={`/events/${e.slug}`}>{e.name}</Link>
            </h2>
            <p className="muted event-meta">
              {formatRange(e.starts_at, e.ends_at)} &middot; <EventStatus status={e.status} />
            </p>
          </div>
        ))}
        {!events?.length && <p className="muted">No events yet. The first one is coming soon.</p>}
      </div>
    </>
  );
}
