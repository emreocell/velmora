// Patikaları eğime göre dolaştırır, araziye oturtur, su üstüne gelen yerlerden köprü verisi çıkarır.
import { Grid, clamp, lerp, nearest, resample, smin, smooth } from './gurultu.mjs';
import { BOWL as DRAWN_BOWL } from './sekil.mjs';
import { CAUSEWAY, LAKES, PADS, ROADS, carried } from '../../src/world/layout/plan.ts';

const BOWL = carried('rootlibrary', DRAWN_BOWL);
const CELL = 6, MAX_GRADE = 0.3, STEP = 3, BRIDGE_CLEAR = 1.5, GRADE_PASSES = 3000;

class Heap {
  constructor() { this.a = []; }
  push(c, v) { const a = this.a; let i = a.length; a.push([c, v]); while (i) { const p = (i - 1) >> 1; if (a[p][0] <= c) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
  pop() { const a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1][0] < a[c][0]) c++; if (a[c][0] >= a[i][0]) break; [a[i], a[c]] = [a[c], a[i]]; i = c; } } return top; }
}
const HOPS = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if ((x || y) && !(x % 2 === 0 && y % 2 === 0)) HOPS.push([x, y, Math.hypot(x, y)]);

function route(cost, from, to) {
  const { n } = cost.h; const id = (p) => Math.round((p[1] - cost.h.o) / cost.h.cell) * n + Math.round((p[0] - cost.h.o) / cost.h.cell);
  const a = id(from), b = id(to), bx = b % n, by = (b / n) | 0; const g = new Map([[a, 0]]), prev = new Map(), open = new Heap(), closed = new Set(); open.push(0, a);
  while (open.a.length) {
    const [, k] = open.pop(); if (k === b) break; if (closed.has(k)) continue; closed.add(k); const x = k % n, y = (k / n) | 0;
    for (const [ox, oy, l] of HOPS) {
      const X = x + ox, Y = y + oy; if (X < 1 || Y < 1 || X >= n - 1 || Y >= n - 1) continue; const q = Y * n + X; if (closed.has(q)) continue;
      const grade = Math.abs(cost.h.d[q] - cost.h.d[k]) / (l * CELL); const c = g.get(k) + l * (1 + (grade / 0.13) ** 2 + Math.max(0, grade - 0.35) * 60 + cost.extra[q]) * cost.used[q];
      if (c < (g.get(q) ?? 1e18)) { g.set(q, c); prev.set(q, k); open.push(c + Math.hypot(X - bx, Y - by) * 0.45, q); }
    }
  }
  const out = []; for (let k = b; k !== undefined; k = prev.get(k)) out.push([cost.h.x(k % n), cost.h.x((k / n) | 0)]);
  out.reverse(); out[0] = [...from]; out[out.length - 1] = [...to];
  return out;
}

const relax = (pts, times) => { let p = pts; for (let t = 0; t < times; t++) p = p.map((q, i) => (i === 0 || i === p.length - 1 ? q : q.map((v, j) => (p[i - 1][j] + v * 2 + p[i + 1][j]) / 4))); return p; };

/** Durak noktasına girip aynı izden geri çıkan yolu kısaltır; yapı alanındaki duraklar korunur. */
const SPUR = { near: 10, long: 220 };
function trim(pts, kept) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    out.push(pts[i]); let far = i, walked = 0;
    for (let j = i + 1; j < pts.length && walked < SPUR.long; j++) {
      if (kept(pts[j])) break; walked += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]);
      const gap = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]); if (gap < SPUR.near && walked > gap * 2 + 6) far = j;
    }
    if (far > i) i = far - 1;
  }
  return out;
}

/** Geçidin ortası eski bir köprüye bu kadar yakınsa o köprü kullanılır, m. */
const SHARED = 16, APPROACH = 3, BLEND = 5;
const sharedBridge = (bridges, a, b) => bridges.find((q) => Math.hypot((q.a[0] + q.b[0] - a[0] - b[0]) / 2, (q.a[2] + q.b[2] - a[1] - b[1]) / 2) < SHARED);
/** Köprü başları kıyının çöken kenarına değil, bir adım gerisindeki düzlüğe basar. */
const LANDING = 2.2;
const landed = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = ((b[0] - a[0]) / l) * LANDING, dz = ((b[1] - a[1]) / l) * LANDING; return [[a[0] - dx, a[1] - dz, a[2]], [b[0] + dx, b[1] + dz, b[2]]]; };
/** Yol suyun üstünden düz geçer ve köprüye düz girer; iki yanı yumuşatılarak bağlanır. */
function straighten(pts, riverAt, bridges) {
  let line = pts.map((p) => [...p]); const pinned = new Set([0, line.length - 1]), soft = new Set(), wet = pts.map((p) => riverAt(...p) !== null);
  for (let s = 1; s < line.length - 1; s++) {
    if (!wet[s]) continue; let e = s; while (e < line.length - 2 && wet[e]) e++;
    const lo = Math.max(0, s - APPROACH), hi = Math.min(line.length - 1, e + APPROACH - 1), old = sharedBridge(bridges, line[s - 1], line[e]); let a = [...line[lo]], b = [...line[hi]];
    if (old) {
      const [p, q] = [old.a, old.b].map((v) => [v[0], v[2]]), l = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = ((q[0] - p[0]) / l) * STEP * (APPROACH - 1), dz = ((q[1] - p[1]) / l) * STEP * (APPROACH - 1), P = [p[0] - dx, p[1] - dz], Q = [q[0] + dx, q[1] + dz];
      [a, b] = Math.hypot(P[0] - a[0], P[1] - a[1]) < Math.hypot(Q[0] - a[0], Q[1] - a[1]) ? [P, Q] : [Q, P];
    }
    for (let i = lo; i <= hi; i++) { const t = (i - lo) / (hi - lo); line[i] = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; pinned.add(i); }
    for (let i = lo - BLEND; i <= hi + BLEND; i++) soft.add(i);
    s = hi;
  }
  for (let pass = 0; pass < 6; pass++) line = line.map((p, i) => (pinned.has(i) || !soft.has(i) ? p : p.map((v, j) => (line[i - 1][j] + v * 2 + line[i + 1][j]) / 4)));
  return line;
}

export function layRoads(fine, rivers, N) {
  const n = Math.round(fine.extent / CELL) + 1; const h = new Grid(n, fine.extent).each((x, z) => fine.at(x, z));
  const wetGrid = new Grid(n, fine.extent); const wet = new Float32Array(n * n).fill(1e9), lev = new Float32Array(n * n); for (const r of rivers) nearest(wetGrid, r.pts, 24, 2, wet, lev);
  const extra = new Float32Array(n * n), used = new Float32Array(n * n).fill(1);
  h.each((x, z, y, k) => { if (y < 0.7) extra[k] = 90; else if (wet[k] < 7) extra[k] = 16; else if (wet[k] < 14) extra[k] = 1.5; for (const l of LAKES) if (Math.hypot(x - l.x, z - l.z) < l.r * 1.12) extra[k] = 60; return y; });
  // Kütüphane geçidi göl cezasından muaf.
  h.each((x, z, y, k) => { if (Math.hypot(x - BOWL.x, z - BOWL.z) < 60 || (x + z > CAUSEWAY.to[0] + CAUSEWAY.to[1] && Math.hypot(x - CAUSEWAY.to[0], z - CAUSEWAY.to[1]) < 50)) extra[k] = 0; return y; });

  const fd = new Float32Array(fine.n ** 2).fill(1e9), fv = new Float32Array(fine.n ** 2); for (const r of rivers) nearest(fine, r.pts, 12, 2, fd, fv);
  const riverAt = (x, z) => { const i = Math.round((x - fine.o) / fine.cell), j = Math.round((z - fine.o) / fine.cell), k = j * fine.n + i; return fd[k] < 3.6 + BRIDGE_CLEAR ? fv[k] : null; };
  const padAt = (x, z) => PADS.find((p) => !p.ice && Math.hypot(x - p.x, z - p.z) < p.r);
  const roads = [], bridges = [], taken = new Uint8Array(fine.n ** 2);
  for (const plan of ROADS) {
    let raw = []; for (let i = 1; i < plan.via.length; i++) raw.push(...route({ h, extra, used }, plan.via[i - 1], plan.via[i]).slice(i > 1 ? 1 : 0));
    raw = trim(raw, (p) => !!padAt(...p));
    let line = resample(relax(resample(raw, 5), 5), STEP);
    line = straighten(line, riverAt, bridges);
    let y = line.map(([x, z]) => { const l = riverAt(x, z); return l === null ? fine.at(x, z) : Math.max(fine.at(x, z), l + 1.5); });
    // Eski bir yolun üstünden geçerken onun yüksekliği korunur; yoksa iki yol birbirini yarar.
    const fixed = line.map(([x, z], i) => i === 0 || i === line.length - 1 || !!padAt(x, z) || !!taken[Math.round((z - fine.o) / fine.cell) * fine.n + Math.round((x - fine.o) / fine.cell)]);
    for (let pass = 0; pass < 60; pass++) y = y.map((v, i) => (fixed[i] ? v : (y[i - 1] + v * 2 + y[i + 1]) / 4));
    // Köprü tablası düzdür; yol iki ucunda ona rampayla bağlanır.
    for (let i = 1; i < line.length - 1; i++) {
      if (riverAt(...line[i]) === null) continue; let e = i; while (e < line.length - 1 && riverAt(...line[e]) !== null) e++; const deck = Math.max(...y.slice(i - 1, e + 1));
      for (let q = i - 2; q <= e + 1; q++) if (q > 0 && q < line.length - 1 && !padAt(...line[q])) { y[q] = deck; fixed[q] = true; } i = e;
    }
    for (let pass = 0; pass < GRADE_PASSES; pass++) for (let s = 1; s < y.length; s++) { const i = pass % 2 ? y.length - s : s, over = y[i] - y[i - 1]; const max = MAX_GRADE * STEP; if (Math.abs(over) > max) { const e = ((Math.abs(over) - max) / 2) * Math.sign(over); if (!fixed[i]) y[i] -= e * (fixed[i - 1] ? 2 : 1); if (!fixed[i - 1]) y[i - 1] += e * (fixed[i] ? 2 : 1); } }
    line = line.map(([x, z], i) => [x, z, y[i]]);
    let open = -1;
    line.forEach(([x, z], i) => { const w = riverAt(x, z) !== null; if (w && open < 0) open = i; if (open >= 0 && (!w || i === line.length - 1)) { const [a, b] = landed(line[Math.max(0, open - 1)], line[i]); const deck = Math.max(a[2], b[2]); a[2] = b[2] = deck; if (!sharedBridge(bridges, a, b)) bridges.push({ id: `${plan.id}-${bridges.length}`, kind: plan.width > 2.8 ? 'stone' : 'wood', a: [a[0], deck, a[1]], b: [b[0], deck, b[1]], width: plan.width + 0.8 }); open = -1; } });
    const half = plan.width / 2, reach = 26; const { dist, val } = nearest(fine, line, reach);
    fine.each((x, z, v, k) => {
      if (dist[k] >= reach || fd[k] < 4.4 || taken[k] || padAt(x, z)) return v; const target = val[k] + 0.05 * N.n(x / 3, z / 3) - 0.08 * smooth(half, 0, dist[k]); const out = dist[k] - half; if (out <= 0) return target;
      const shoulder = 3 + Math.min(20, Math.abs(v - target) * 0.75); return out > shoulder ? v : lerp(target, v, smooth(0, shoulder, out));
    });
    for (let k = 0; k < dist.length; k++) if (dist[k] < half + 0.5) taken[k] = 1;
    for (const [x, z] of line) { const k = Math.round((z - h.o) / h.cell) * n + Math.round((x - h.o) / h.cell); used[k] = 0.45; h.d[k] = fine.at(x, z); }
    roads.push({ id: plan.id, width: plan.width, pts: line });
  }
  /** Arazi son hâlini alınca çağrılır; köprü üstleri kendi yüksekliğinde kalır. */
  const onDeck = ([x, z]) => bridges.some(({ a, b }) => Math.hypot(x - (a[0] + b[0]) / 2, z - (a[2] + b[2]) / 2) < Math.hypot(b[0] - a[0], b[2] - a[2]) / 2);
  const settle = () => { for (const r of roads) for (const p of r.pts) if (!onDeck(p) && riverAt(p[0], p[1]) === null) p[2] = fine.at(p[0], p[1]); };
  return { roads, bridges, settle };
}
