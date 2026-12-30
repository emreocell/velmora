// Damla temelli su aşındırması: vadileri ve sırt oluklarını açar, eteklere yelpaze bırakır.
const LIFE = 70, INERTIA = 0.08, CAPACITY = 5.5, MIN_SLOPE = 0.012, ERODE = 0.32, DEPOSIT = 0.28, EVAPORATE = 0.018, GRAVITY = 5;
const DROPS_PER_CELL = 0.42;
const BRUSH = 2;

export function erode(grid, rng, strength) {
  const { n, d, cell } = grid; const drops = Math.round(n * n * DROPS_PER_CELL);
  const brush = []; let total = 0;
  for (let y = -BRUSH; y <= BRUSH; y++) for (let x = -BRUSH; x <= BRUSH; x++) { const w = BRUSH + 0.5 - Math.hypot(x, y); if (w > 0) { brush.push([y * n + x, w]); total += w; } }
  for (const b of brush) b[1] /= total;
  for (let i = 0; i < drops; i++) {
    let x = 3 + rng() * (n - 7), y = 3 + rng() * (n - 7), dx = 0, dy = 0, speed = 1, water = 1, load = 0;
    for (let s = 0; s < LIFE; s++) {
      const xi = x | 0, yi = y | 0, k = yi * n + xi, u = x - xi, v = y - yi;
      const a = d[k], b = d[k + 1], c = d[k + n], e = d[k + n + 1]; const h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + e * u) * v;
      dx = dx * INERTIA - ((b - a) * (1 - v) + (e - c) * v) * (1 - INERTIA); dy = dy * INERTIA - ((c - a) * (1 - u) + (e - b) * u) * (1 - INERTIA);
      const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l; x += dx; y += dy;
      if (x < 3 || y < 3 || x > n - 4 || y > n - 4) break;
      const xj = x | 0, yj = y | 0, q = yj * n + xj, p = x - xj, r = y - yj;
      const next = (d[q] * (1 - p) + d[q + 1] * p) * (1 - r) + (d[q + n] * (1 - p) + d[q + n + 1] * p) * r; const drop = h - next;
      const force = strength(grid.x(xi), grid.x(yi), h); if (force <= 0) break;
      const cap = Math.max(drop / cell, MIN_SLOPE) * speed * water * CAPACITY;
      if (load > cap || drop < 0) {
        const put = drop < 0 ? Math.min(-drop, load) : (load - cap) * DEPOSIT; load -= put;
        d[k] += put * (1 - u) * (1 - v); d[k + 1] += put * u * (1 - v); d[k + n] += put * (1 - u) * v; d[k + n + 1] += put * u * v;
      } else {
        const take = Math.min((cap - load) * ERODE, drop) * force; load += take;
        for (const [o, w] of brush) d[k + o] -= take * w;
      }
      speed = Math.sqrt(Math.max(0, speed * speed + (drop / cell) * GRAVITY)); water *= 1 - EVAPORATE;
    }
  }
}
