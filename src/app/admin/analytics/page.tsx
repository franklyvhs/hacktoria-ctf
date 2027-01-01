import { createClient } from "@/lib/supabase/server";
import EventStatus from "@/components/EventStatus";
import { formatDay } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Analytics — Hacktoria CTF",
};

// Results from supabase-js without generated DB types are loosely typed;
// keep them as records to stay strict-mode friendly.
type Row = Record<string, any>;

function topCount(rows: Row[], key: string, limit: number): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = r[key];
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

function fmtDuration(seconds: number): string {
  if (!seconds) return "-";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? m + "m " + s + "s" : s + "s";
}

export default async function AdminAnalyticsPage() {
  const supabase = createClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [viewsRes, totalRes, eventsRes, challengesRes, subsRes, solvesRes] =
    await Promise.all([
      supabase
        .from("page_views")
        .select("session_id, path, country, referrer, device, duration_seconds")
        .gte("started_at", since),
      supabase.from("page_views").select("id", { count: "exact", head: true }),
      supabase
        .from("events")
        .select("id, name, slug, status, starts_at")
        .order("starts_at", { ascending: false }),
      supabase.from("challenges").select("id, event_id, title, points"),
      supabase.from("submissions").select("challenge_id, correct"),
      supabase.from("solves").select("challenge_id"),
    ]);

  const views = (viewsRes.data ?? []) as unknown as Row[];
  const totalViews = totalRes.count ?? 0;
  const events = (eventsRes.data ?? []) as unknown as Row[];
  const challenges = (challengesRes.data ?? []) as unknown as Row[];
  const submissions = (subsRes.data ?? []) as unknown as Row[];
  const solves = (solvesRes.data ?? []) as unknown as Row[];

  const sessions = new Set(views.map((v) => v.session_id));
  const durations = views
    .filter((v) => v.duration_seconds)
    .map((v) => v.duration_seconds as number);
  const avgDuration = durations.length
    ? durations.reduce((a, b) => a + b, 0) / durations.length
    : 0;

  const countries = topCount(views, "country", 8);
  const referrers = topCount(views, "referrer", 8);
  const pages = topCount(views, "path", 10);
  const devices = topCount(views, "device", 4);

  // ---- game statistics ----
  const attemptsByChallenge = new Map<string, number>();
  const wrongByChallenge = new Map<string, number>();
  for (const s of submissions) {
    const id = s.challenge_id as string;
    attemptsByChallenge.set(id, (attemptsByChallenge.get(id) ?? 0) + 1);
    if (!s.correct) wrongByChallenge.set(id, (wrongByChallenge.get(id) ?? 0) + 1);
  }
  const solvesByChallenge = new Map<string, number>();
  for (const s of solves) {
    const id = s.challenge_id as string;
    solvesByChallenge.set(id, (solvesByChallenge.get(id) ?? 0) + 1);
  }
  const viewsByPath = new Map<string, number>();
  for (const v of views)
    viewsByPath.set(v.path, (viewsByPath.get(v.path) ?? 0) + 1);

  return (
    <>
      <h2>Analytics</h2>

      <h3>Last 30 days</h3>
      {views.length === 0 ? (
        <section className="card">
          <p className="muted">
            No page views recorded yet. The beacon runs on every public
            page; staff traffic is excluded automatically.
          </p>
        </section>
      ) : (
        <>
          <div className="form-row">
            <section className="card" style={{ flex: 1 }}>
              <p className="muted">Page views</p>
              <p><strong>{views.length}</strong></p>
            </section>
            <section className="card" style={{ flex: 1 }}>
              <p className="muted">Unique visitors</p>
              <p><strong>{sessions.size}</strong></p>
            </section>
            <section className="card" style={{ flex: 1 }}>
              <p className="muted">Avg. time on page</p>
              <p><strong>{fmtDuration(avgDuration)}</strong></p>
            </section>
            <section className="card" style={{ flex: 1 }}>
              <p className="muted">Page views, all time</p>
              <p><strong>{totalViews}</strong></p>
            </section>
          </div>

          <p className="muted">
            Devices:{" "}
            {devices.length
              ? devices.map(([d, n]) => d + " " + n).join(" · ")
              : "-"}
          </p>

          <div className="form-row">
            <section className="card" style={{ flex: 1 }}>
              <h3 style={{ marginTop: 0 }}>Top countries</h3>
              <table className="scoreboard">
                <tbody>
                  {countries.map(([c, n]) => (
                    <tr key={c}><td>{c}</td><td>{n}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section className="card" style={{ flex: 1 }}>
              <h3 style={{ marginTop: 0 }}>Where visitors came from</h3>
              <table className="scoreboard">
                <tbody>
                  {referrers.length ? (
                    referrers.map(([r, n]) => (
                      <tr key={r}><td>{r}</td><td>{n}</td></tr>
                    ))
                  ) : (
                    <tr><td className="muted">Direct visits only so far</td><td></td></tr>
                  )}
                </tbody>
              </table>
            </section>
            <section className="card" style={{ flex: 1 }}>
              <h3 style={{ marginTop: 0 }}>Most visited pages</h3>
              <table className="scoreboard">
                <tbody>
                  {pages.map(([p, n]) => (
                    <tr key={p}><td>{p}</td><td>{n}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        </>
      )}

      <h3>Events</h3>
      <p className="muted">
        Event page views cover the last 30 days. Attempts and solves are all
        time. A low solve rate with many wrong attempts usually means the
        challenge description needs work.
      </p>
      {events.map((e) => {
        const evChallenges = challenges.filter((c) => c.event_id === e.id);
        const evAttempts = evChallenges.reduce(
          (n, c) => n + (attemptsByChallenge.get(c.id) ?? 0),
          0
        );
        const evSolves = evChallenges.reduce(
          (n, c) => n + (solvesByChallenge.get(c.id) ?? 0),
          0
        );
        const evViews = viewsByPath.get("/events/" + e.slug) ?? 0;
        return (
          <section className="card" key={e.id} style={{ marginBottom: "1.25rem" }}>
            <h3 style={{ marginTop: 0 }}>
              {e.name} <EventStatus status={e.status} />
            </h3>
            <p className="muted">
              {formatDay(e.starts_at)} &middot; {evViews} event page views
              (30 days) &middot; {evAttempts} attempts &middot; {evSolves} solves
            </p>
            {evChallenges.length > 0 ? (
              <table className="scoreboard">
                <thead>
                  <tr>
                    <th>Challenge</th>
                    <th>Points</th>
                    <th>Attempts</th>
                    <th>Wrong</th>
                    <th>Solves</th>
                    <th>Solve rate</th>
                  </tr>
                </thead>
                <tbody>
                  {evChallenges.map((c) => {
                    const a = attemptsByChallenge.get(c.id) ?? 0;
                    const w = wrongByChallenge.get(c.id) ?? 0;
                    const sv = solvesByChallenge.get(c.id) ?? 0;
                    const rate = a > 0 ? Math.round((sv / a) * 100) : null;
                    return (
                      <tr key={c.id}>
                        <td>{c.title}</td>
                        <td>{c.points}</td>
                        <td>{a}</td>
                        <td>{w}</td>
                        <td>{sv}</td>
                        <td>{rate === null ? "-" : rate + "%"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="muted">No challenges yet.</p>
            )}
          </section>
        );
      })}
    </>
  );
}
