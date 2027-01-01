import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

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
      {events?.map((e) => (
        <div key={e.slug} className="card">
          <h2>
            <Link href={`/events/${e.slug}`}>{e.name}</Link>
          </h2>
          <p className="muted">
            {new Date(e.starts_at).toLocaleDateString()} &middot; {e.status}
          </p>
        </div>
      ))}
      {!events?.length && <p className="muted">No events yet. The first one is coming soon.</p>}
    </>
  );
}
