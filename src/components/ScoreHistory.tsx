"use client";

import { useMemo } from "react";

type Solve = {
  id: string;
  sub_team_id: string;
  challenge_id: string;
  first_blood: boolean;
  created_at: string;
};
type Challenge = { id: string; points: number };

// Hacktoria brand palette (Style and Branding, Notion Docs).
const COLORS = [
  "#804fff", "#00ffff", "#ff00ff", "#ffffff", "#5c36d4",
  "#b3a0ff", "#7fffff", "#ff80ff", "#c8c8ff", "#40209a",
  "#00cccc", "#d94dff",
];

function formatTick(ms: number, withDate: boolean) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });
  if (!withDate) return time;
  const date = d.toLocaleDateString([], { month: "short", day: "numeric" });
  return `${date} ${time}`;
}

/**
 * Score-over-time chart (pure SVG, no chart dependency).
 * X axis: event window (start to end) with time labels along the bottom.
 * Y axis: cumulative points with the scale on the left, CTFd-style.
 * One line per sub-team, drawn from the solves timeline.
 */
export default function ScoreHistory({
  solves,
  challenges,
  startsAt,
  endsAt,
  subTeamName,
  mySubTeamId,
}: {
  solves: Solve[];
  challenges: Challenge[];
  startsAt: string;
  endsAt: string;
  subTeamName: (id: string) => string;
  mySubTeamId: string | null;
}) {
  const { lines, maxPoints, teams, xTicks, yTicks } = useMemo(() => {
    const pointsByChallenge = new Map(challenges.map((c) => [c.id, c.points]));
    const start = new Date(startsAt).getTime();
    const end = new Date(endsAt).getTime();

    // Cumulative score per sub-team, sorted by solve time.
    const byTeam = new Map<string, { t: number; pts: number }[]>();
    for (const s of [...solves].sort(
      (a, b) => +new Date(a.created_at) - +new Date(b.created_at)
    )) {
      const arr = byTeam.get(s.sub_team_id) ?? [];
      const prev = arr.length ? arr[arr.length - 1].pts : 0;
      arr.push({
        t: +new Date(s.created_at),
        pts: prev + (pointsByChallenge.get(s.challenge_id) ?? 0),
      });
      byTeam.set(s.sub_team_id, arr);
    }

    const max = Math.max(
      1,
      ...[...byTeam.values()].flatMap((a) => a.map((p) => p.pts))
    );

    const l: { id: string; pts: string }[] = [];
    byTeam.forEach((arr, id) => {
      // Line starts at (start,0), passes through each solve, holds to end.
      const pts: [number, number][] = [[start, 0], ...arr.map((p): [number, number] => [p.t, p.pts])];
      l.push({
        id,
        pts: pts
          .map(([t, p]) => {
            const x = ((t - start) / Math.max(1, end - start)) * 100;
            const y = 100 - (p / max) * 100;
            return `${x.toFixed(2)},${y.toFixed(2)}`;
          })
          .join(" "),
      });
    });
    l.sort((a, b) => (a.id === mySubTeamId ? -1 : b.id === mySubTeamId ? 1 : 0));

    // Axis ticks: 5 time ticks between start and end; 5 point ticks.
    const withDate = end - start >= 36 * 3600 * 1000;
    const x = [0, 0.25, 0.5, 0.75, 1].map(
      (f) => `${formatTick(start + f * (end - start), withDate)}`
    );
    const y = [1, 0.75, 0.5, 0.25, 0].map((f) => `${Math.round(max * f)}`);

    return { lines: l, maxPoints: max, teams: byTeam, xTicks: x, yTicks: y };
  }, [solves, challenges, startsAt, endsAt, mySubTeamId]);

  if (!teams.size) return null;

  return (
    <>
    <h2>Score history</h2>
      <section className="card">
      <div className="score-grid">
        <div className="score-y-labels">
          {yTicks.map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ width: "100%", height: "16rem", background: "var(--panel)" }}
          role="img"
          aria-label="Cumulative score per sub-team over the event"
        >
          {[0, 25, 50, 75, 100].map((y) => (
            <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="#333" strokeWidth="0.3" />
          ))}
          {lines.map((l, i) => (
            <polyline
              key={l.id}
              points={l.pts}
              fill="none"
              stroke={COLORS[i % COLORS.length]}
              strokeWidth={l.id === mySubTeamId ? "1" : "0.5"}
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
      </div>
      <div className="score-x-labels">
        {xTicks.map((t, i) => (
          <span key={i} style={{ textAlign: i === 0 ? "left" : i === xTicks.length - 1 ? "right" : "center" }}>
            {t}
          </span>
        ))}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem", marginTop: "0.75rem" }}>
        {lines.map((l, i) => (
          <span key={l.id} className="muted" style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
            <span
              style={{
                width: "0.75rem", height: "0.75rem", borderRadius: "2px",
                background: COLORS[i % COLORS.length], display: "inline-block",
              }}
            />
            {subTeamName(l.id)}
          </span>
        ))}
      </div>
    </section>
    </>
  );
}