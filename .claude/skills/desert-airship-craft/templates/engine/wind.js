// WindField: deterministic world-space wind = mean + frozen turbulence + gust fronts + air blower.
// Convention: fromDeg is the compass direction the wind blows FROM, measured in the ship's
// rest frame (0 = from dead ahead / +Z bow, 90 = from starboard / +X). Speeds are m/s.

function hash3(i, j, k) {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function fade(t) { return t * t * (3 - 2 * t); }

export function valueNoise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
  const c000 = hash3(xi, yi, zi), c100 = hash3(xi + 1, yi, zi);
  const c010 = hash3(xi, yi + 1, zi), c110 = hash3(xi + 1, yi + 1, zi);
  const c001 = hash3(xi, yi, zi + 1), c101 = hash3(xi + 1, yi, zi + 1);
  const c011 = hash3(xi, yi + 1, zi + 1), c111 = hash3(xi + 1, yi + 1, zi + 1);
  const x00 = c000 + (c100 - c000) * xf, x10 = c010 + (c110 - c010) * xf;
  const x01 = c001 + (c101 - c001) * xf, x11 = c011 + (c111 - c011) * xf;
  const y0 = x00 + (x10 - x00) * yf, y1 = x01 + (x11 - x01) * yf;
  return (y0 + (y1 - y0) * zf) * 2 - 1;
}

export class WindField {
  constructor(opts = {}) {
    this.enabled = opts.enabled ?? true;
    this.speed = opts.speed ?? 14;
    this.fromDeg = opts.fromDeg ?? 70;
    this.gust = opts.gust ?? 0.35;
    this.eddySize = opts.eddySize ?? 26;
    this.time = 0;
    this.fronts = [];
    this.blower = { active: false, origin: [0, 0, 0], dir: [0, 0, -1], speed: 26, radius: 4.5, reach: 70 };
    this.mean = [0, 0, 0];
    this._update();
  }

  _update() {
    const s = this.enabled ? this.speed : 0;
    const a = (this.fromDeg * Math.PI) / 180;
    this.mean[0] = -Math.sin(a) * s;
    this.mean[1] = 0;
    this.mean[2] = -Math.cos(a) * s;
    this.dirTo = [-Math.sin(a), 0, -Math.cos(a)];
  }

  set(params) {
    Object.assign(this, params);
    this._update();
  }

  // Global gust envelope (slow lulls and puffs), dimensionless around 1.
  envelope(t) {
    const g = this.gust;
    return 1 + g * (0.22 * Math.sin(t * 0.61) + 0.16 * Math.sin(t * 1.37 + 1.3) + 0.09 * Math.sin(t * 3.1 + 0.4));
  }

  // Launch a gust front that travels downwind across the scene.
  burst(strength = 1, width = 9) {
    const s = Math.max(this.speed, 6);
    const d = this.enabled && this.speed > 0.1 ? this.dirTo : [-1, 0, 0];
    this.fronts.push({
      t0: this.time, dir: d.slice(), c: s * 1.1, amp: strength * s * 0.9, width,
      origin: [-d[0] * 55, 0, -d[2] * 55],
    });
  }

  step(dt) {
    this.time += dt;
    this.fronts = this.fronts.filter((f) => (this.time - f.t0) * f.c < 140);
  }

  sample(x, y, z, out) {
    const t = this.time;
    const m = this.mean;
    const env = this.envelope(t);
    let wx = m[0] * env, wy = 0, wz = m[2] * env;
    const s = this.enabled ? this.speed : 0;
    if (s > 0 && this.gust > 0) {
      const k = 1 / this.eddySize;
      const px = (x - m[0] * t) * k, py = y * k * 1.6, pz = (z - m[2] * t) * k;
      const amp = s * this.gust;
      wx += amp * 0.55 * valueNoise3(px, py, pz);
      wy += amp * 0.28 * valueNoise3(px + 31.7, py + 7.1, pz - 12.4);
      wz += amp * 0.55 * valueNoise3(px - 17.3, py + 3.9, pz + 41.2);
    }
    for (let i = 0; i < this.fronts.length; i++) {
      const f = this.fronts[i];
      const sd = (x - f.origin[0]) * f.dir[0] + (y - f.origin[1]) * f.dir[1] + (z - f.origin[2]) * f.dir[2];
      const q = (sd - f.c * (t - f.t0)) / f.width;
      const g = f.amp * Math.exp(-q * q);
      wx += f.dir[0] * g; wy += f.dir[1] * g; wz += f.dir[2] * g;
    }
    const b = this.blower;
    if (b.active) {
      const dx = x - b.origin[0], dy = y - b.origin[1], dz = z - b.origin[2];
      const along = dx * b.dir[0] + dy * b.dir[1] + dz * b.dir[2];
      if (along > 0 && along < b.reach) {
        const px = dx - b.dir[0] * along, py = dy - b.dir[1] * along, pz = dz - b.dir[2] * along;
        const r = b.radius + along * 0.12;
        const f = Math.exp(-(px * px + py * py + pz * pz) / (r * r)) * (b.radius / r) * (b.radius / r) * 4;
        const v = b.speed * Math.min(1, f);
        wx += b.dir[0] * v; wy += b.dir[1] * v; wz += b.dir[2] * v;
      }
    }
    out[0] = wx; out[1] = wy; out[2] = wz;
    return out;
  }
}
