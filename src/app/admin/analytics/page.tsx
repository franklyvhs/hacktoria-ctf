import Link from "next/link";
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

const PERIODS: [string, string][] = [
  ["7", "7 days"],
  ["30", "30 days"],
  ["90", "90 days"],
  ["ytd", "Year to date"],
];

function periodDays(period: string): number {
  if (period === "ytd") {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1);
    return Math.max(1, Math.round((now.getTime() - start.getTime()) / 86400000) + 1);
  }
  return Number(period) || 30;
}

function periodLabel(period: string): string {
  return period === "ytd" ? "Year to date" : "Last " + period + " days";
}

function topCount(rows: Row[], key: string, limit: number): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const v = r[key];
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

/**
 * Like topCount, but counts unique visitors (daily session ids) per value
 * instead of raw page views, so one person reading ten pages counts once.
 */
function topCountVisitors(rows: Row[], key: string, limit: number): [string, number][] {
  const sessions = new Map<string, Set<string>>();
  for (const r of rows) {
    const v = r[key];
    if (!v) continue;
    const set = sessions.get(String(v)) ?? new Set<string>();
    set.add(String(r.session_id));
    sessions.set(String(v), set);
  }
  return [...sessions.entries()]
    .map(([k, s]) => [k, s.size] as [string, number])
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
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

const dayKey = (d: Date) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: { period?: string };
}) {
  const period = PERIODS.some(([p]) => p === searchParams.period)
    ? (searchParams.period as string)
    : "30";
  const days = periodDays(period);

  const supabase = createClient();
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const since = new Date(startOfToday.getTime() - (days - 1) * 86400000);
  const sinceIso = since.toISOString();

  const [viewsRes, totalRes, eventsRes, challengesRes, subsRes, solvesRes] =
    await Promise.all([
      supabase
        .from("page_views")
        .select("session_id, path, country, referrer, device, duration_seconds, started_at")
        .gte("started_at", sinceIso),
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

  // ---- per-day buckets for the graph ----
  const byDay = new Map<string, { sessions: Set<string>; views: number }>();
  for (let i = 0; i < days; i++) {
    const d = new Date(since.getTime() + i * 86400000);
    byDay.set(dayKey(d), { sessions: new Set(), views: 0 });
  }
  for (const v of views) {
    const key = String(v.started_at).slice(0, 10);
    const bucket = byDay.get(key);
    if (!bucket) continue;
    bucket.views += 1;
    bucket.sessions.add(v.session_id as string);
  }
  const series = [...byDay.entries()].map(([day, b]) => {
    // Per-day visit stats for the chart tooltip (same metrics as the cards).
    const perSession = new Map<string, { views: number; duration: number }>();
    for (const v of views) {
      if (String(v.started_at).slice(0, 10) !== day) continue;
      const sid = v.session_id as string;
      const cur = perSession.get(sid) ?? { views: 0, duration: 0 };
      cur.views += 1;
      cur.duration += (v.duration_seconds as number) ?? 0;
      perSession.set(sid, cur);
    }
    const sess = [...perSession.values()];
    const dayVisitors = sess.length;
    const dayViews = sess.reduce((a, s) => a + s.views, 0);
    const dayBounce = dayVisitors
      ? Math.round((sess.filter((s) => s.views === 1).length / dayVisitors) * 100)
      : 0;
    const timed = sess.filter((s) => s.duration > 0);
    const dayDuration = timed.length
      ? timed.reduce((a, s) => a + s.duration, 0) / timed.length
      : 0;
    return {
      day,
      visitors: dayVisitors,
      views: dayViews,
      viewsPerVisit: dayVisitors ? dayViews / dayVisitors : 0,
      bounceRate: dayBounce,
      duration: dayDuration,
    };
  });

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

  const countries = topCountVisitors(views, "country", 8);
  const referrers = topCountVisitors(views, "referrer", 8);
  const pages = topCount(views, "path", 10);
  const devices = topCountVisitors(views, "device", 4);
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

  // ---- graph geometry ----
  const W = 720;
  const H = 230;
  const PAD_L = 36;
  const PAD_R = 10;
  const PAD_T = 12;
  const PAD_B = 26;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const maxVisitors = Math.max(1, ...series.map((s) => s.visitors));
  const niceMax = Math.max(2, Math.ceil(maxVisitors / 2) * 2);
  const stepX = series.length > 1 ? plotW / (series.length - 1) : 0;
  const yFor = (v: number) => PAD_T + (1 - v / niceMax) * plotH;
  const points = series.map((s, i) => [PAD_L + i * stepX, yFor(s.visitors)] as [number, number]);
  const linePoints = points.map(([x, y]) => x.toFixed(1) + "," + y.toFixed(1)).join(" ");
  const baseY = yFor(0);
  const areaPoints =
    PAD_L + "," + baseY + " " + linePoints + " " + (PAD_L + (series.length - 1) * stepX).toFixed(1) + "," + baseY;
  const labelFor = (day: string) => day.slice(8) + "." + day.slice(5, 7);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({
    v: Math.round(f * niceMax),
    y: yFor(f * niceMax),
  }));
  const xLabelStep = Math.max(1, Math.ceil(series.length / 8));

  const stat = (label: string, value: string) => (
    <section className="card" style={{ flex: "1 1 9rem" }}>
      <p className="muted" style={{ marginBottom: "0.25rem" }}>{label}</p>
      <p style={{ margin: 0 }}><strong>{value}</strong></p>
    </section>
  );

  const panel = (title: string, rows: [string, number][], emptyText: string) => (
    <section className="card" style={{ flex: "1 1 14rem" }}>
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <table className="scoreboard">
        <tbody>
          {rows.length ? (
            rows.map(([k, n]) => (
              <tr key={k}>
                <td>{k}</td>
                <td>{n}</td>
              </tr>
            ))
          ) : (
            <tr><td className="muted">{emptyText}</td><td></td></tr>
          )}
        </tbody>
      </table>
    </section>
  );

  return (
    <>
      <h2>Analytics</h2>

      <div className="period-select">
        {PERIODS.map(([p, label]) => (
          <Link
            key={p}
            href={"/admin/analytics?period=" + p}
            className={p === period ? "on" : ""}
          >
            {label}
          </Link>
        ))}
      </div>

      {views.length === 0 ? (
        <section className="card">
          <p className="muted">
            No page views recorded in this period. The beacon runs on every
            public page; staff traffic is excluded automatically.
          </p>
        </section>
      ) : (
        <>
          <h3>Visitors per day · {periodLabel(period)}</h3>
          <svg className="analytics-graph" viewBox={"0 0 " + W + " " + H} role="img" aria-label="Unique visitors per day">
            {ticks.map((tk, i) => (
              <g key={"t" + i}>
                <line x1={PAD_L} x2={W - PAD_R} y1={tk.y} y2={tk.y} className="gridline" />
                <text x={4} y={tk.y + 4}>{tk.v}</text>
              </g>
            ))}
            <polygon points={areaPoints} />
            <polyline points={linePoints} />
            {series.map((s, i) =>
              i % xLabelStep === 0 || i === series.length - 1 ? (
                <text key={"x" + i} x={points[i][0]} y={H - 6} textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}>
                  {labelFor(s.day)}
                </text>
              ) : null
            )}
            {series.map((s, i) => (
              <g key={"h" + i}>
                {s.visitors > 0 && <circle cx={points[i][0]} cy={points[i][1]} r={3} />}
                <circle cx={points[i][0]} cy={points[i][1]} r={12} className="hover-target">
                  <title>
                    {labelFor(s.day) + "." + s.day.slice(0, 4) + "\n" +
                      "Visitors: " + s.visitors + "\n" +
                      "Page views: " + s.views + "\n" +
                      "Views per visit: " + s.viewsPerVisit.toFixed(2) + "\n" +
                      "Bounce rate: " + s.bounceRate + "%\n" +
                      "Visit duration: " + (s.duration ? fmtDuration(s.duration) : "-")}
                  </title>
                </circle>
              </g>
            ))}
          </svg>
          <p className="muted" style={{ margin: "0.25rem 0 1.25rem" }}>
            Peak {maxVisitors} visitors/day. Hover a point for that day's numbers.
          </p>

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
              referrers.length ? referrers : [["Direct / none", views.length] as [string, number]],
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
        Event page views cover the selected period. Attempts and solves are
        all time. A low solve rate with many wrong attempts usually means the
        challenge description needs work. Click an event to expand.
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
          <details className="card event-stats" key={e.id} style={{ marginBottom: "0.75rem" }}>
            <summary>
              <strong>{e.name}</strong> <EventStatus status={e.status} />
              <span className="muted">
                {" "}&middot; {formatDay(e.starts_at)} &middot; {evViews} views
                &middot; {evAttempts} attempts &middot; {evSolves} solves
              </span>
            </summary>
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
          </details>
        );
      })}
    </>
  );
}
