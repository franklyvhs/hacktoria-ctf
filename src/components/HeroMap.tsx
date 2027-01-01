/**
 * Hero background: an ops tracking map in the site style, zoomed into the
 * Europe / North Africa / Middle East region. Crossover of a cyber attack
 * map and flight/maritime tracking:
 * - dot-matrix land + faint lat/lon graticule
 * - attack arcs that fire from city to city with an impact ping at the target
 * - flowing flight lanes with planes flying along them
 * - cities glowing up and dimming down
 * All animation is CSS/SVG (no JS) and disables under prefers-reduced-motion.
 *
 * Regional land mask: 2.5 degree cells, column 0 = 20W, row 0 = 72N.
 * Hand-drawn at a resolution where coastlines are actually recognizable.
 */

const MASK = {
  lonLeft: -20,
  latTop: 72,
  cellDeg: 2.5,
  cols: 42,
  rows: 34,
};

// row -> inclusive [startCol, endCol] land ranges
const LAND: Record<number, [number, number][]> = {
  0: [[16, 20], [22, 40]],
  1: [[14, 40]],
  2: [[13, 40]],
  3: [[0, 2], [13, 40]],
  4: [[9, 40]],
  5: [[8, 40]],
  6: [[5, 7], [11, 13], [17, 40]],
  7: [[4, 9], [12, 40]],
  8: [[4, 9], [10, 40]],
  9: [[7, 40]],
  10: [[6, 19], [25, 40]],
  11: [[6, 11], [12, 15], [16, 19], [25, 27], [30, 40]],
  12: [[4, 9], [12, 14], [16, 18], [19, 26], [30, 40]],
  13: [[4, 9], [12, 13], [15, 17], [18, 26], [29, 40]],
  14: [[3, 8], [12, 12], [15, 16], [19, 25], [28, 40]],
  15: [[5, 12], [18, 40]],
  16: [[5, 40]],
  17: [[2, 21], [24, 26], [30, 40]],
  18: [[2, 21], [24, 28], [32, 40]],
  19: [[2, 21], [24, 28], [32, 40]],
  20: [[2, 21], [24, 28], [32, 40]],
  21: [[2, 21], [24, 28], [32, 39]],
  22: [[2, 21], [24, 27], [33, 38]],
  23: [[2, 21], [24, 26], [33, 38]],
  24: [[2, 20], [34, 38]],
  25: [[3, 20], [34, 38], [40, 40]],
  26: [[4, 20], [35, 37]],
  27: [[6, 21]],
  28: [[9, 24]],
  29: [[10, 24]],
  30: [[11, 25]],
  31: [[12, 25]],
  32: [[12, 26]],
  33: [[13, 26]],
};

// Zoomed view (svg units; the world is 720 x 300 at 2 units per degree):
// roughly lon 30W..110E, lat 63N..25S. Sliced edge to edge to fill the hero.
const VIEW = { x: 300, y: 44, w: 280, h: 175 };

const CITIES: { name: string; lat: number; lon: number }[] = [
  { name: "helsinki", lat: 60.17, lon: 24.94 },
  { name: "stockholm", lat: 59.33, lon: 18.07 },
  { name: "oslo", lat: 59.91, lon: 10.75 },
  { name: "copenhagen", lat: 55.68, lon: 12.57 },
  { name: "london", lat: 51.5, lon: -0.1 },
  { name: "amsterdam", lat: 52.37, lon: 4.9 },
  { name: "berlin", lat: 52.52, lon: 13.4 },
  { name: "paris", lat: 48.85, lon: 2.35 },
  { name: "madrid", lat: 40.42, lon: -3.7 },
  { name: "rome", lat: 41.9, lon: 12.5 },
  { name: "istanbul", lat: 41.0, lon: 28.98 },
  { name: "moscow", lat: 55.8, lon: 37.6 },
  { name: "cairo", lat: 30.0, lon: 31.2 },
  { name: "lagos", lat: 6.45, lon: 3.4 },
  { name: "dubai", lat: 25.2, lon: 55.27 },
  { name: "riyadh", lat: 24.7, lon: 46.7 },
  { name: "mumbai", lat: 19.0, lon: 72.8 },
];

// Attack arcs: fire from city to city, impact ping at the target.
const ATTACKS: { from: string; to: string; dur: number; delay: number }[] = [
  { from: "london", to: "cairo", dur: 9, delay: 0 },
  { from: "paris", to: "istanbul", dur: 11, delay: 2 },
  { from: "berlin", to: "dubai", dur: 12, delay: 5 },
  { from: "helsinki", to: "moscow", dur: 7, delay: 1 },
  { from: "madrid", to: "lagos", dur: 10, delay: 3 },
  { from: "rome", to: "riyadh", dur: 13, delay: 7 },
  { from: "amsterdam", to: "helsinki", dur: 8, delay: 4 },
  { from: "moscow", to: "dubai", dur: 12, delay: 9 },
  { from: "istanbul", to: "london", dur: 10, delay: 6 },
  { from: "cairo", to: "mumbai", dur: 11, delay: 8 },
];

// Flight / shipping lanes: continuously flowing dashes, planes on top.
const LANES: { from: string; to: string; bow: number }[] = [
  { from: "london", to: "madrid", bow: -22 },
  { from: "paris", to: "rome", bow: -18 },
  { from: "helsinki", to: "paris", bow: -20 },
  { from: "istanbul", to: "dubai", bow: -16 },
  { from: "cairo", to: "lagos", bow: 12 },
  { from: "oslo", to: "copenhagen", bow: -12 },
];

function project(lat: number, lon: number): [number, number] {
  const x = (lon + 180) * 2;
  const y = (85 - lat) * (300 / 145);
  return [x, y];
}

function arc(from: [number, number], to: [number, number], bowPct: number): string {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const cx = mx + ((-dy / len) * len * bowPct) / 100;
  const cy = my + ((dx / len) * len * bowPct) / 100;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export default function HeroMap() {
  // Dot-matrix land from the regional mask.
  const dots: { x: number; y: number }[] = [];
  for (const [rowStr, ranges] of Object.entries(LAND)) {
    const row = Number(rowStr);
    for (const [start, end] of ranges) {
      for (let c = start; c <= end; c++) {
        const lon = MASK.lonLeft + (c + 0.5) * MASK.cellDeg;
        const lat = MASK.latTop - (row + 0.5) * MASK.cellDeg;
        const [x, y] = project(lat, lon);
        dots.push({ x, y });
      }
    }
  }

  const cityPoints = new Map(CITIES.map((c) => [c.name, project(c.lat, c.lon)]));

  // Graticule every 10 degrees.
  const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let x = VIEW.x - (VIEW.x % 20); x <= VIEW.x + VIEW.w; x += 20) {
    gridLines.push({ x1: x, y1: VIEW.y, x2: x, y2: VIEW.y + VIEW.h });
  }
  for (let y = VIEW.y - (VIEW.y % 20); y <= VIEW.y + VIEW.h; y += 20) {
    gridLines.push({ x1: VIEW.x, y1: y, x2: VIEW.x + VIEW.w, y2: y });
  }

  const lanes = LANES.map((lane, i) => ({
    id: "lane-" + i,
    d: arc(cityPoints.get(lane.from)!, cityPoints.get(lane.to)!, lane.bow),
    dur: 10 + (i % 3) * 4,
  }));

  const attacks = ATTACKS.map((a, i) => ({
    id: "attack-" + i,
    d: arc(cityPoints.get(a.from)!, cityPoints.get(a.to)!, -(28 + (i % 3) * 8)),
    dur: a.dur,
    delay: a.delay,
    target: cityPoints.get(a.to)!,
  }));

  return (
    <div className="hero-map" aria-hidden="true">
      <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`} preserveAspectRatio="xMidYMid slice">
        {/* faint lat/lon graticule */}
        {gridLines.map((g, i) => (
          <line key={"g" + i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} className="map-grid" />
        ))}

        {/* dot-matrix land */}
        {dots.map((d, i) => (
          <circle key={"d" + i} cx={d.x} cy={d.y} r={1.1} className="map-dot" />
        ))}

        {/* flight / shipping lanes */}
        {lanes.map((l) => (
          <path key={l.id} id={l.id} d={l.d} className="map-lane" />
        ))}

        {/* planes flying along the lanes */}
        {lanes.slice(0, 4).map((l, i) => (
          <g key={"p" + i} className="map-plane">
            <path d="M0,-2.2 L1.8,1.8 L0,0.9 L-1.8,1.8 Z" />
            <animateMotion
              dur={l.dur + "s"}
              begin={(i * -3.5).toFixed(1) + "s"}
              repeatCount="indefinite"
              rotate="auto"
              path={l.d}
            />
          </g>
        ))}

        {/* attack arcs + impact pings at the targets */}
        {attacks.map((a) => (
          <g key={a.id}>
            <path
              d={a.d}
              className="map-arc"
              pathLength={100}
              style={{ animationDuration: a.dur + "s", animationDelay: a.delay + "s" }}
            />
            <circle
              cx={a.target[0]}
              cy={a.target[1]}
              r={3}
              className="map-ping"
              style={{ animationDuration: a.dur + "s", animationDelay: a.delay + "s" }}
            />
          </g>
        ))}

        {/* major cities: halo + core, staggered pulse */}
        {CITIES.map((c, i) => {
          const [x, y] = project(c.lat, c.lon);
          return (
            <g key={c.name}>
              <circle cx={x} cy={y} r={5} className="map-city-halo" style={{ animationDelay: (i * 0.7).toFixed(1) + "s" }} />
              <circle cx={x} cy={y} r={1.8} className="map-city" style={{ animationDelay: (i * 0.7).toFixed(1) + "s" }} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
