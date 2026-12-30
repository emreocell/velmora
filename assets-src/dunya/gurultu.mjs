// Tohumlu gürültü, eğri ve ızgara yardımcıları.
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, h) - k * h * (1 - h); };
export const smax = (a, b, k) => -smin(-a, -b, k);

export const makeRng = (seed) => {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};

/** 2B gradyan gürültüsü, yaklaşık -1..1. */
export function makeNoise(seed) {
  const r = makeRng(seed); const p = new Uint8Array(512); const gx = new Float32Array(256); const gy = new Float32Array(256);
  for (let i = 0; i < 256; i++) { p[i] = i; const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const n = (x, y) => {
    const xf = Math.floor(x), yf = Math.floor(y); const X = xf & 255, Y = yf & 255; const u = x - xf, v = y - yf;
    const a = p[p[X] + Y], b = p[p[X + 1 & 255] + Y], c = p[p[X] + (Y + 1 & 255)], d = p[p[X + 1 & 255] + (Y + 1 & 255)];
    const su = u * u * u * (u * (u * 6 - 15) + 10), sv = v * v * v * (v * (v * 6 - 15) + 10);
    return 1.5 * lerp(lerp(gx[a] * u + gy[a] * v, gx[b] * (u - 1) + gy[b] * v, su), lerp(gx[c] * u + gy[c] * (v - 1), gx[d] * (u - 1) + gy[d] * (v - 1), su), sv);
  };
  const fbm = (x, y, oct = 4, gain = 0.5) => { let a = 1, s = 0, t = 0; for (let i = 0; i < oct; i++) { s += a * n(x, y); t += a; a *= gain; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; } return s / t; };
  /** 0..1, keskin sırtlar; önceki oktav sonrakini besler. */
  const ridged = (x, y, oct = 5) => { let a = 0.5, s = 0, w = 1, t = 0; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(n(x, y)); v *= v * w; s += v * a; t += a; w = clamp(v * 1.8); a *= 0.5; x = x * 2.07 + 31.7; y = y * 2.07 + 11.3; } return s / t; };
  return { n, fbm, ridged };
}

/** Noktalardan geçen yumuşak eğriyi `step` aralıkla örnekler; ek kanallar da yumuşar. */
export function curve(pts, step) {
  const dense = []; const at = (i) => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; const n = Math.max(1, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / (step * 0.25)));
    for (let k = 0; k < n; k++) { const t = k / n; dense.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); }
  }
  dense.push([...pts[pts.length - 1]]);
  return resample(dense, step);
}

export function resample(pts, step) {
  let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const n = Math.max(1, Math.round(len / step)); const out = [[...pts[0]]]; let i = 1, acc = 0;
  for (let k = 1; k < n; k++) {
    const target = (len * k) / n;
    for (;;) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc + l >= target || i === pts.length - 1) { const t = l ? clamp((target - acc) / l) : 0; out.push(pts[i].map((v, j) => lerp(pts[i - 1][j], v, t))); break; } acc += l; i++; }
  }
  out.push([...pts[pts.length - 1]]);
  return out;
}

export class Grid {
  constructor(n, extent, data) { this.n = n; this.extent = extent; this.cell = extent / (n - 1); this.o = -extent / 2; this.d = data ?? new Float32Array(n * n); }
  x(i) { return this.o + i * this.cell; }
  at(x, z) {
    const n = this.n; const u = clamp((x - this.o) / this.cell, 0, n - 1.0001), v = clamp((z - this.o) / this.cell, 0, n - 1.0001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i, d = this.d;
    return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + n] * (1 - a) + d[k + n + 1] * a) * b;
  }
  /** Kübik; büyütürken ızgara izi bırakmaz. */
  cubic(x, z) {
    const n = this.n; const u = clamp((x - this.o) / this.cell, 1, n - 2.0001), v = clamp((z - this.o) / this.cell, 1, n - 2.0001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j; const w = (t) => [((-t + 2) * t - 1) * t * 0.5, ((3 * t - 5) * t * t + 2) * 0.5, ((-3 * t + 4) * t + 1) * t * 0.5, (t - 1) * t * t * 0.5];
    const wa = w(a), wb = w(b); let s = 0;
    for (let q = 0; q < 4; q++) { const k = (j + q - 1) * n + i - 1; s += wb[q] * (this.d[k] * wa[0] + this.d[k + 1] * wa[1] + this.d[k + 2] * wa[2] + this.d[k + 3] * wa[3]); }
    return s;
  }
  each(fn) { const { n, d } = this; for (let j = 0, k = 0; j < n; j++) { const z = this.x(j); for (let i = 0; i < n; i++, k++) d[k] = fn(this.x(i), z, d[k], k); } return this; }
  /** Merkez çevresindeki hücreleri gezer. */
  around(x, z, r, fn) {
    const { n, d, cell, o } = this; const i0 = Math.max(0, Math.ceil((x - r - o) / cell)), i1 = Math.min(n - 1, Math.floor((x + r - o) / cell)), j0 = Math.max(0, Math.ceil((z - r - o) / cell)), j1 = Math.min(n - 1, Math.floor((z + r - o) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const px = this.x(i), pz = this.x(j), l = Math.hypot(px - x, pz - z), k = j * n + i; if (l <= r) d[k] = fn(d[k], l, px, pz, k); }
  }
  slope(x, z, e = this.cell) { return Math.hypot(this.at(x + e, z) - this.at(x - e, z), this.at(x, z + e) - this.at(x, z - e)) / (2 * e); }
}

/** Çoklu çizgiye en yakın uzaklık ve o noktadaki kanal değeri; yalnız `r` içinde yazar. */
export function nearest(grid, pts, r, channel = 2, dist = new Float32Array(grid.n * grid.n).fill(1e9), val = new Float32Array(grid.n * grid.n)) {
  const { n, cell, o } = grid;
  for (let s = 1; s < pts.length; s++) {
    const a = pts[s - 1], b = pts[s], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1e-9;
    const i0 = Math.max(0, Math.ceil((Math.min(a[0], b[0]) - r - o) / cell)), i1 = Math.min(n - 1, Math.floor((Math.max(a[0], b[0]) + r - o) / cell));
    const j0 = Math.max(0, Math.ceil((Math.min(a[1], b[1]) - r - o) / cell)), j1 = Math.min(n - 1, Math.floor((Math.max(a[1], b[1]) + r - o) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = o + i * cell - a[0], pz = o + j * cell - a[1]; const t = clamp((px * dx + pz * dz) / l2); const d = Math.hypot(px - dx * t, pz - dz * t); const k = j * n + i;
      if (d < dist[k]) { dist[k] = d; val[k] = lerp(a[channel], b[channel], t); }
    }
  }
  return { dist, val };
}
