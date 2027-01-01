/**
 * Hero background: an ops tracking map in the site style, covering
 * Europe / North Africa / Middle East. Crossover of a cyber attack map
 * and flight/maritime tracking:
 * - dot-matrix land + faint lat/lon graticule
 * - attack arcs that travel from source to target: a glowing comet with
 *   an arrowhead riding the same path (animateMotion rotate="auto"), so
 *   the arrow always points in the direction it is traveling
 * - impact ping at the target on arrival
 * - flowing flight lanes with planes flying along them
 * - cities glowing up and dimming down
 * All animation is CSS/SVG (no JS) and disables under prefers-reduced-motion.
 *
 * Land geometry is real: rasterized from Natural Earth 110m coastline data
 * into 0.5 degree cells covering 25W..75E, 22N..72N, stored as compact
 * run-length rows. Each row alternates water/land runs, starting with water.
 * (Raster: 12,807 land cells -> one SVG path of dots, built once below.)
 */

const LON_LEFT = -25;
const LAT_TOP = 72;
const CELL = 0.5; // degrees per cell
const COLS = 200;
const ROWS = 100;

// Run-length land mask, rasterized from Natural Earth 110m data.
// Row 0 = 71.75N, column 0 = 24.75W. Counts alternate water/land per row.
const LAND_RLE: string[] = [
  "0.5x148.8x25.8x4.2x",
  "0.6x150.7x21.10x3.3x",
  "2.4x92.12x48.7x18.12x3.2x",
  "96.15x73.12x2.2x",
  "0.3x85.24x1.2x56.2x11.11x2.3x",
  "86.33x52.9x6.9x3.2x",
  "84.41x32.2x8.1x4.11x5.8x4.",
  "81.47x10.5x9.5x3.26x1.10x2.1x",
  "79.52x7.6x4.48x4.",
  "78.54x6.3x5.49x3.2x",
  "77.55x7.3x2.50x4.2x",
  "3.3x10.5x55.42x6.6x3.4x1.56x1.5x",
  "2.19x53.21x4.21x11.69x",
  "6.16x51.20x8.19x10.70x",
  "3.18x51.21x6.21x3.4x4.69x",
  "6.13x51.22x5.24x3.76x",
  "8.7x53.22x5.105x",
  "66.22x5.107x",
  "63.23x6.108x",
  "61.24x8.107x",
  "60.25x8.107x",
  "60.24x9.107x",
  "60.25x8.107x",
  "60.27x8.6x6.93x",
  "61.26x20.93x",
  "61.9x1.15x11.103x",
  "61.7x4.12x13.103x",
  "39.4x20.3x7.10x16.101x",
  "38.4x31.10x16.101x",
  "38.8x23.2x3.9x10.3x2.102x",
  "38.7x21.5x4.8x9.108x",
  "39.5x22.6x3.7x10.108x",
  "39.7x20.4x2.3x1.3x13.108x",
  "40.7x20.3x3.2x18.107x",
  "34.4x3.7x19.3x14.2x4.110x",
  "32.6x6.5x18.5x2.2x5.119x",
  "31.7x6.6x17.133x",
  "31.7x3.9x10.140x",
  "31.6x4.12x6.141x",
  "31.5x5.12x5.142x",
  "31.2x7.12x6.142x",
  "42.11x3.144x",
  "40.8x5.147x",
  "39.2x1.1x10.147x",
  "50.150x",
  "46.154x",
  "42.3x2.153x",
  "41.159x",
  "43.157x",
  "45.155x",
  "46.78x2.25x5.44x",
  "47.64x4.5x6.22x8.44x",
  "48.62x7.3x5.22x9.44x",
  "47.28x2.32x6.30x8.47x",
  "47.28x5.28x9.3x5.19x9.47x",
  "47.20x1.7x5.27x20.17x7.49x",
  "47.19x5.5x5.26x22.16x7.48x",
  "32.26x3.2x8.6x7.22x24.15x8.47x",
  "32.24x12.1x2.7x8.20x27.12x10.45x",
  "32.24x11.2x4.6x9.18x27.13x9.45x",
  "32.24x11.2x5.8x7.17x9.7x11.14x8.1x2.42x",
  "32.22x22.7x6.19x5.11x8.16x11.41x",
  "32.19x15.3x9.7x4.9x4.3x3.41x7.1x1.42x",
  "32.18x17.3x10.3x3.1x2.6x1.3x5.47x5.44x",
  "32.18x17.2x12.2x7.6x7.46x8.43x",
  "31.19x17.2x13.2x7.6x6.46x7.44x",
  "31.19x32.1x8.5x7.45x10.42x",
  "32.17x32.2x9.6x5.45x10.42x",
  "32.17x26.6x12.3x1.1x6.44x10.42x",
  "32.15x21.2x7.4x12.3x9.46x7.42x",
  "37.9x10.4x1.11x22.2x9.14x1.34x1.45x",
  "38.2x11.20x38.2x4.3x4.78x",
  "38.2x8.24x50.78x",
  "38.6x2.26x25.6x13.2x4.78x",
  "37.34x44.2x5.78x",
  "36.34x51.79x",
  "35.37x49.79x",
  "33.39x48.80x",
  "32.45x15.2x26.80x",
  "31.50x9.6x24.80x",
  "31.50x9.10x19.81x",
  "30.53x7.15x5.4x5.81x",
  "31.55x4.110x",
  "31.169x",
  "31.115x5.49x",
  "30.89x1.26x5.49x",
  "28.87x1.3x1.27x5.48x",
  "27.89x1.30x6.47x",
  "24.93x4.27x6.46x",
  "23.94x4.28x7.44x",
  "23.95x4.28x7.4x3.36x",
  "21.97x5.27x12.1x1.36x",
  "21.98x4.27x2.1x9.1x2.35x",
  "20.99x5.27x1.1x7.3x8.8x4.17x",
  "20.100x4.29x6.4x21.16x",
  "19.102x4.29x4.6x21.15x",
  "18.103x6.39x20.14x",
  "18.103x6.41x20.12x",
  "17.105x6.41x20.11x",
  "17.106x5.42x19.11x",
];

function project(lat: number, lon: number): [number, number] {
  const x = (lon - LON_LEFT) * 2;
  const y = (LAT_TOP - lat) * 2;
  return [x, y];
}

// Build the dot-matrix land path once: every land cell becomes one dot
// (a tiny horizontal stroke with round linecaps reads as a dot).
const LAND_PATH = (() => {
  let d = "";
  LAND_RLE.forEach((rle, row) => {
    const lat = LAT_TOP - (row + 0.5) * CELL;
    let col = 0;
    let land = false;
    const matches = rle.match(/\d+[.x]/g) ?? [];
    for (const m of matches) {
      const n = parseInt(m, 10);
      if (land) {
        for (let c = col; c < col + n && c < COLS; c++) {
          const lon = LON_LEFT + (c + 0.5) * CELL;
          const [x, y] = project(lat, lon);
          d += `M${x.toFixed(1)} ${y.toFixed(1)}h.01`;
        }
      }
      col += n;
      land = !land;
    }
  });
  return d;
})();

// SVG world: 200 x 100 units (2 units per degree), lon 25W..75E, lat 22N..72N.
// Shown whole ("meet") so the geography is always readable edge to edge.
const VIEW = { x: 0, y: 0, w: 200, h: 100 };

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
  { name: "athens", lat: 37.98, lon: 23.73 },
  { name: "istanbul", lat: 41.0, lon: 28.98 },
  { name: "moscow", lat: 55.8, lon: 37.6 },
  { name: "kyiv", lat: 50.45, lon: 30.52 },
  { name: "cairo", lat: 30.0, lon: 31.2 },
  { name: "dubai", lat: 25.2, lon: 55.27 },
  { name: "riyadh", lat: 24.7, lon: 46.7 },
  { name: "casablanca", lat: 33.6, lon: -7.6 },
];

// Attack arcs: comet travels from source to target, arrowhead leads it,
// impact ping fires at the target on arrival.
const ATTACKS: { from: string; to: string; dur: number; delay: number }[] = [
  { from: "london", to: "cairo", dur: 9, delay: 0 },
  { from: "paris", to: "istanbul", dur: 11, delay: 2 },
  { from: "berlin", to: "dubai", dur: 12, delay: 5 },
  { from: "helsinki", to: "moscow", dur: 7, delay: 1 },
  { from: "madrid", to: "athens", dur: 10, delay: 3 },
  { from: "rome", to: "riyadh", dur: 13, delay: 7 },
  { from: "amsterdam", to: "helsinki", dur: 8, delay: 4 },
  { from: "moscow", to: "dubai", dur: 12, delay: 9 },
  { from: "istanbul", to: "london", dur: 10, delay: 6 },
  { from: "kyiv", to: "cairo", dur: 11, delay: 8 },
];

// Flight / shipping lanes: continuously flowing dashes, planes on top.
const LANES: { from: string; to: string; bow: number }[] = [
  { from: "london", to: "madrid", bow: -22 },
  { from: "paris", to: "rome", bow: -18 },
  { from: "helsinki", to: "paris", bow: -20 },
  { from: "istanbul", to: "dubai", bow: -16 },
  { from: "cairo", to: "casablanca", bow: 12 },
  { from: "oslo", to: "copenhagen", bow: -12 },
];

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
  const cityPoints = new Map(CITIES.map((c) => [c.name, project(c.lat, c.lon)]));

  // Graticule every 10 degrees.
  const gridLines: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let x = VIEW.x; x <= VIEW.x + VIEW.w; x += 20) {
    gridLines.push({ x1: x, y1: VIEW.y, x2: x, y2: VIEW.y + VIEW.h });
  }
  for (let y = VIEW.y; y <= VIEW.y + VIEW.h; y += 20) {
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
      <svg
        viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
        preserveAspectRatio="xMidYMid meet"
      >
        {/* faint lat/lon graticule */}
        {gridLines.map((g, i) => (
          <line key={"g" + i} x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} className="map-grid" />
        ))}

        {/* dot-matrix land (real coastlines) */}
        <path d={LAND_PATH} className="map-land" />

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

        {/* attack arcs: faint route + traveling comet + arrowhead + impact ping */}
        {attacks.map((a) => (
          <g key={a.id}>
            <path d={a.d} className="map-arc-base" />
            <path
              d={a.d}
              className="map-arc"
              pathLength={100}
              style={{ animationDuration: a.dur + "s", animationDelay: a.delay + "s" }}
            />
            <g
              className="map-arrow"
              style={{ animationDuration: a.dur + "s", animationDelay: a.delay + "s" }}
            >
              <path d="M2.6,0 L-2,1.9 L-1,0 L-2,-1.9 Z" />
              <animateMotion
                dur={a.dur + "s"}
                begin={a.delay + "s"}
                repeatCount="indefinite"
                rotate="auto"
                path={a.d}
                keyPoints="0;1;1"
                keyTimes="0;0.55;1"
                calcMode="linear"
              />
            </g>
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
