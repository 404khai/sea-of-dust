// Race course: a closed Catmull-Rom loop over the desert. The terrain carves its canyons along it,
// gates and pickups are placed along it, and AI racers follow it. Each control point carries the
// segment's character: alt = target flight height above ground for gates, w = canyon half-width.

export const WORLD = 6144, HALF = WORLD / 2;

// [x, z, alt, kind]   kind: surf (gates on the sand), dune, canyon, landmark names are placed by main.js
export const SCALE = 0.85;
export const CONTROL = [
  [-700, 2050, 0, 'surf'], [150, 2160, 0, 'surf'], [950, 1980, 0, 'surf'], [1580, 1520, 40, 'takeoff'],
  [1960, 760, 55, 'canyon'], [2080, -60, 60, 'canyon'], [1800, -880, 70, 'canyon'], [1250, -1500, 80, 'pillars'],
  [520, -1880, 60, 'skeleton'], [-380, -1960, 70, 'dune'], [-1250, -1560, 55, 'ruins'], [-1900, -760, 60, 'canyon'],
  [-2060, 220, 65, 'canyon'], [-1720, 1180, 60, 'dune'], [-1250, 1820, 30, 'dune'],
];

function cr(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// Dense polyline: {x, z, alt, s (arc length), tx, tz (unit tangent), seg (control index)}
export function buildCourse(step = 8) {
  const n = CONTROL.length, raw = [];
  for (let i = 0; i < n; i++) {
    const C = (k) => { const c = CONTROL[(k + n) % n]; return [c[0] * SCALE, c[1] * SCALE, c[2]]; };
    const p0 = C(i - 1), p1 = C(i), p2 = C(i + 1), p3 = C(i + 2);
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), k = Math.ceil(L / step);
    for (let j = 0; j < k; j++) {
      const t = j / k;
      raw.push({ x: cr(p0[0], p1[0], p2[0], p3[0], t), z: cr(p0[1], p1[1], p2[1], p3[1], t), alt: p1[2] + (p2[2] - p1[2]) * (t * t * (3 - 2 * t)), seg: i, t });
    }
  }
  let s = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    a.s = s; a.tx = dx / l; a.tz = dz / l; s += l;
  }
  return { pts: raw, length: s };
}

export const COURSE = buildCourse();

// nearest point on the course polyline (optionally searching only near a hint index)
export function nearestOnCourse(x, z, hint = -1, window = 60) {
  const P = COURSE.pts, N = P.length;
  let best = 1e18, bi = 0;
  const from = hint < 0 ? 0 : hint - window, to = hint < 0 ? N : hint + window;
  for (let k = from; k < to; k++) {
    const i = ((k % N) + N) % N, p = P[i];
    const d = (p.x - x) ** 2 + (p.z - z) ** 2;
    if (d < best) { best = d; bi = i; }
  }
  return { i: bi, d: Math.sqrt(best), p: P[bi] };
}

export function courseAt(s) {
  const P = COURSE.pts, L = COURSE.length;
  s = ((s % L) + L) % L;
  let lo = 0, hi = P.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m].s <= s) lo = m; else hi = m - 1; }
  const a = P[lo], b = P[(lo + 1) % P.length], seg = (b.s || L) - a.s, f = seg > 0 ? (s - a.s) / seg : 0;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, alt: a.alt + (b.alt - a.alt) * f, tx: a.tx, tz: a.tz, i: lo, seg: a.seg };
}
