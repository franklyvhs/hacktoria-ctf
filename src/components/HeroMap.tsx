/**
 * Hero background: a stylized dot-matrix world map in the site's ops style.
 * Major cities pulse, shipping lanes flow, planes fly along them. All
 * animation is CSS/SVG (no JS), and pulses/lanes disable under
 * prefers-reduced-motion.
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
const CELL = 10; // svg units per grid cell -> viewBox 720 x 300

const CITIES: { name: string; lat: number; lon: number }[] = [
  { name: "helsinki", lat: 60.17, lon: 24.94 },
  { name: "london", lat: 51.5, lon: -0.1 },
  { name: "new-york", lat: 40.7, lon: -74 },
  { name: "los-angeles", lat: 34, lon: -118.2 },
  { name: "mexico-city", lat: 19.4, lon: -99.1 },
  { name: "sao-paulo", lat: -23.55, lon: -46.63 },
  { name: "lagos", lat: 6.45, lon: 3.4 },
  { name: "cairo", lat: 30, lon: 31.2 },
  { name: "moscow", lat: 55.8, lon: 37.6 },
  { name: "mumbai", lat: 19, lon: 72.8 },
  { name: "singapore", lat: 1.35, lon: 103.8 },
  { name: "tokyo", lat: 35.7, lon: 139.7 },
  { name: "sydney", lat: -33.87, lon: 151.2 },
];

function project(lat: number, lon: number): [number, number] {
  const x = ((lon + 180) / 360) * COLS * CELL;
  const y = ((85 - lat) / 145) * ROWS * CELL;
  return [x, y];
}

const LANES: { from: string; to: string; bow: number }[] = [
  { from: "london", to: "new-york", bow: -40 },
  { from: "new-york", to: "sao-paulo", bow: -30 },
  { from: "los-angeles", to: "tokyo", bow: -55 },
  { from: "singapore", to: "mumbai", bow: -18 },
  { from: "cairo", to: "singapore", bow: -22 },
  { from: "lagos", to: "cairo", bow: 14 },
  { from: "helsinki", to: "cairo", bow: -16 },
  { from: "mumbai", to: "singapore", bow: 18 },
];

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

  const lanePaths = LANES.map((lane, i) => {
    const [x1, y1] = cityPoints.get(lane.from)!;
    const [x2, y2] = cityPoints.get(lane.to)!;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    // perpendicular offset for a gentle arc
    const cx = mx + ((-dy / len) * len * lane.bow) / 100;
    const cy = my + ((dx / len) * len * lane.bow) / 100;
    return {
      id: "lane-" + i,
      d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`,
      dur: 10 + (i % 4) * 4,
    };
  });

  return (
    <div className="hero-map" aria-hidden="true">
      <svg viewBox="0 0 720 300" preserveAspectRatio="xMidYMid slice">
        {/* dot-matrix land */}
        {dots.map((d, i) => (
          <circle key={"d" + i} cx={d.x} cy={d.y} r={1.1} className="map-dot" />
        ))}

        {/* shipping lanes */}
        {lanePaths.map((l) => (
          <path key={l.id} id={l.id} d={l.d} className="map-lane" />
        ))}

        {/* planes flying along the lanes */}
        {lanePaths.slice(0, 4).map((l, i) => (
          <g key={"p" + i} className="map-plane">
            <path d="M0,-2.4 L2,2 L0,1 L-2,2 Z" />
            <animateMotion
              dur={l.dur + "s"}
              begin={(i * -3.5).toFixed(1) + "s"}
              repeatCount="indefinite"
              rotate="auto"
              path={l.d}
            />
          </g>
        ))}

        {/* major cities: halo + core, staggered pulse */}
        {CITIES.map((c, i) => {
          const [x, y] = project(c.lat, c.lon);
          return (
            <g key={c.name}>
              <circle cx={x} cy={y} r={4.5} className="map-city-halo" style={{ animationDelay: (i * 0.7).toFixed(1) + "s" }} />
              <circle cx={x} cy={y} r={1.6} className="map-city" style={{ animationDelay: (i * 0.7).toFixed(1) + "s" }} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
