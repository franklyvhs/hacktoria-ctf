/**
 * Hero background: an ops tracking map in the site style. Zoomed into the
 * Europe / North Africa / Middle East region rather than the whole globe.
 * Crossover of a cyber attack map and flight/maritime tracking:
 * - dot-matrix land + faint lat/lon graticule
 * - attack arcs that fire from city to city with an impact ping at the target
 * - flowing flight lanes with planes flying along them
 * - cities glowing up and dimming down
 * All animation is CSS/SVG (no JS) and disables under prefers-reduced-motion.
 *
 * The land mask is a 72x30 grid (5 degrees per cell, equirectangular):
 * column 0 = 180W, row 0 = 85N. Deliberately low-res and stylized.
 */

const LAND: Record<number, [number, number][]> = {
  1: [[27, 29], [56, 57]],
  2: [[8, 20], [24, 30], [44, 60]],
  3: [[2, 20], [24, 29], [37, 63]],
  4: [[1, 6], [8, 21], [32, 32], [36, 66]],
  5: [[2, 5], [8, 21], [35, 66]],
  6: [[8, 21], [33, 34], [39, 66]],
  7: [[9, 22], [32, 38], [39, 64]],
  8: [[11, 23], [32, 62]],
  9: [[12, 24], [31, 39], [40, 63]],
  10: [[13, 24], [31, 38], [39, 42], [43, 62]],
  11: [[15, 23], [30, 38], [39, 43], [44, 61]],
  12: [[15, 18], [29, 39], [40, 43], [44, 47], [48, 59]],
  13: [[16, 18], [19, 22], [28, 39], [40, 42], [44, 46], [48, 56]],
  14: [[17, 19], [27, 39], [44, 46], [49, 54]],
  15: [[18, 20], [21, 23], [27, 38], [45, 45], [50, 53]],
  16: [[18, 20], [21, 24], [28, 38], [50, 53]],
  17: [[21, 25], [29, 38], [49, 56]],
  18: [[21, 26], [30, 37], [49, 58]],
  19: [[21, 27], [30, 36], [51, 57]],
  20: [[21, 27], [30, 35], [37, 37], [59, 66]],
  21: [[22, 27], [30, 34], [36, 37], [58, 66]],
  22: [[22, 27], [31, 34], [58, 67]],
  23: [[23, 27], [31, 33], [59, 67]],
  24: [[24, 26], [31, 32], [61, 66]],
  25: [[24, 26], [63, 65], [69, 70]],
  26: [[25, 26], [69, 70]],
  27: [[25, 26]],
  28: [[26, 26]],
};

const COLS = 72;
const ROWS = 30;
const CELL = 10; // svg units per grid cell -> world is 720 x 300

// Zoomed view: roughly lon -38..88, lat 70..-15 (Europe down to the Sahara,
// across to the Middle East). preserveAspectRatio slices to fill the hero.
const VIEW = { x: 286, y: 30, w: 252, h: 176 };

const CITIES: { name: string; lat: number; lon: number }[] = [
  { name: "helsinki", lat: 60.17, lon: 24.94 },
  { name: "stockholm", lat: 59.33, lon: 18.07 },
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
];

function project(lat: number, lon: number): [number, number] {
  const x = ((lon + 180) / 360) * COLS * CELL;
  const y = ((85 - lat) / 145) * ROWS * CELL;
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
  const dots: { x: number; y: number }[] = [];
  for (const [rowStr, ranges] of Object.entries(LAND)) {
    const row = Number(rowStr);
    for (const [start, end] of ranges) {
      for (let c = start; c <= end; c++) {
        dots.push({ x: (c + 0.5) * CELL, y: (row + 0.5) * CELL });
      }
    }
  }

  const cityPoints = new Map(CITIES.map((c) => [c.name, project(c.lat, c.lon)]));

  // Graticule every 10 degrees, clipped by the SVG viewBox.
  const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let c = 0; c <= COLS; c += 2) {
    gridLines.push({ x1: c * CELL, y1: VIEW.y, x2: c * CELL, y2: VIEW.y + VIEW.h });
  }
  for (let r = 0; r <= ROWS; r += 2) {
    gridLines.push({ x1: VIEW.x, y1: r * CELL, x2: VIEW.x + VIEW.w, y2: r * CELL });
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
          <circle key={"d" + i} cx={d.x} cy={d.y} r={1.3} className="map-dot" />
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
              <circle cx={x} cy={y} r={4.5} className="map-city-halo" style={{ animationDelay: (i * 0.7).toFixed(1) + "s" }} />
              <circle cx={x} cy={y} r={1.7} className="map-city" style={{ animationDelay: (i * 0.7).toFixed(1) + "s" }} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
