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

/** ISO country code -> flag emoji ("FI" -> the Finland flag). */
function flagEmoji(code: string): string {
  if (!/^[a-zA-Z]{2}$/.test(code)) return "\ud83c\udf10";
  return String.fromCodePoint(
    ...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)
  );
}

/** ISO country code -> English country name. */
function countryName(code: string): string {
  try {
    const dn = new (Intl as any).DisplayNames(["en"], { type: "region" });
    return dn.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

export default async function AdminAnalyticsPage() {
  const supabase = createClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [viewsRes, totalRes, eventsRes, challengesRes, subsRes, solvesRes] =
    await Promise.all([
      supabase
        .from("page_views")
        .select("session_id, path, country, referrer, device, duration_seconds, started_at")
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

  // ---- visit model: a visit is one session on one day ----
  const visits = new Map<string, { views: number; duration: number; hasDuration: boolean }>();
  for (const v of views) {
    const day = String(v.started_at).slice(0, 10);
    const key = (v.session_id as string) + "|" + day;
    const cur = visits.get(key) ?? { views: 0, duration: 0, hasDuration: false };
    cur.views += 1;
    const d = v.duration_seconds as number | null;
    if (d) {
      cur.duration += d;
      cur.hasDuration = true;
    }
    visits.set(key, cur);
  }
  const uniqueVisitors = new Set(views.map((v) => v.session_id)).size;
  const visitCount = visits.size;
  const bounced = [...visits.values()].filter((v) => v.views === 1).length;
  const bounceRate = visitCount ? Math.round((bounced / visitCount) * 100) : 0;
  const viewsPerVisit = visitCount ? views.length / visitCount : 0;
  const withDuration = [...visits.values()].filter((v) => v.hasDuration);
  const avgVisitDuration = withDuration.length
    ? withDuration.reduce((a, v) => a + v.duration, 0) / withDuration.length
    : 0;

  const countries = topCount(views, "country", 8);
  const referrers = topCount(views, "referrer", 8);
  const pages = topCount(views, "path", 10);
  const devices = topCount(views, "device", 4);
  const deviceTotal = devices.reduce((a, [, n]) => a + n, 0);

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

  const stat = (label: string, value: string) => (
    <section className="card" style={{ flex: "1 1 9rem" }}>
      <p className="muted" style={{ marginBottom: "0.25rem" }}>{label}</p>
      <p style={{ margin: 0 }}><strong>{value}</strong></p>
    </section>
  );

  const panel = (title: string, rows: [string, number][] | null, emptyText: string,
    render?: (label: string, n: number) => [string, number]) => (
    <section className="card" style={{ flex: "1 1 14rem" }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <table className="scoreboard">
        <tbody>
          {rows && rows.length ? (
            rows.map(([k, n]) => {
              const [label, count] = render ? render(k, n) : [k, n];
              return (
                <tr key={k}>
                  <td>{label}</td>
                  <td>{count}</td>
                </tr>
              );
            })
          ) : (
            <tr><td className="muted">{rows === null ? "" : emptyText}</td><td></td></tr>
          )}
        </tbody>
      </table>
    </section>
  );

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
            {stat("Unique visitors", String(uniqueVisitors))}
            {stat("Visits", String(visitCount))}
            {stat("Page views", String(views.length))}
            {stat("Views per visit", viewsPerVisit.toFixed(2))}
            {stat("Bounce rate", bounceRate + "%")}
            {stat("Visit duration", fmtDuration(avgVisitDuration))}
          </div>
          <p className="muted">
            Page views all time: {totalViews}. Visit duration counts only
            visits where the leave-beacon arrived (ad blockers can suppress it).
          </p>

          <div className="form-row">
            {panel(
              "Top sources",
              referrers.length
                ? referrers.map(([r, n]): [string, number] => [r, n])
                : [["Direct / none", views.length] as [string, number]],
              "Direct visits only so far"
            )}
            {panel("Top pages", pages, "No pages yet")}
            {panel(
              "Countries",
              countries.map(([c, n]): [string, number] => [
                flagEmoji(c) + " " + countryName(c),
                n,
              ]),
              "No countries yet"
            )}
            {panel(
              "Devices",
              devices.map(([d, n]): [string, number] => [
                d.charAt(0).toUpperCase() + d.slice(1) +
                  " · " + (deviceTotal ? Math.round((n / deviceTotal) * 100) : 0) + "%",
                n,
              ]),
              "No devices yet"
            )}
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
