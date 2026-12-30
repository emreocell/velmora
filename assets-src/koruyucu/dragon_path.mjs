/** Uzuv eksenleri: noktayı eski eğriden yeni eğriye çerçevesiyle taşır. */
export const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
export const length = (a) => Math.sqrt(dot(a, a)), unit = (a) => { const l = length(a) || 1; return a.map((v) => v / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mean = (list) => list.reduce((s, p) => add(s, p, 1 / list.length), [0, 0, 0]);
export const spread = (list) => Math.max(...[0, 1, 2].map((k) => { let a = Infinity, b = -Infinity; for (const p of list) { a = Math.min(a, p[k]); b = Math.max(b, p[k]); } return b - a; }));

const FINE = 16;
/** Eğri üstünde nokta; `u` denetim noktası sırası. */
function curve(path, u) {
  const n = path.length - 1, i = Math.min(n - 1, Math.max(0, Math.floor(u))), t = u - i, p = (k) => path[Math.min(n, Math.max(0, k))], [a, b, c, d] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
  return b.map((v, k) => v + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + t * (3 * (v - c[k]) + d[k] - a[k]))));
}
const cache = new Map();
const fine = (path) => { if (!cache.has(path)) cache.set(path, Array.from({ length: (path.length - 1) * FINE + 1 }, (_, i) => curve(path, i / FINE))); return cache.get(path); };
/** Eksendeki en yakın yer. */
export function along(path, p) {
  const list = fine(path);
  let far = Infinity, u = 0;
  for (let k = 0; k + 1 < list.length; k++) {
    const d = sub(list[k + 1], list[k]), t = Math.min(1, Math.max(0, dot(sub(p, list[k]), d) / dot(d, d))), l = length(sub(p, add(list[k], d, t)));
    if (l < far) { far = l; u = (k + t) / FINE; }
  }
  return { u, far };
}
along.at = curve;
const tangent = (path, u) => unit(sub(curve(path, Math.min(path.length - 1, u + 0.12)), curve(path, Math.max(0, u - 0.12))));
/** `a` yönünü `b` yönüne götüren en kısa dönüş. */
function rotate(a, b, v) {
  const axis = cross(a, b), s = length(axis), c = dot(a, b);
  if (s < 1e-5) return v;
  const k = unit(axis), q = cross(k, v), d = dot(k, v);
  return v.map((x, i) => x * c + q[i] * s + k[i] * d * (1 - c));
}
export function turned({ from, to, thick }, u, offset, normal) {
  const a = tangent(from, u), b = tangent(to, u);
  return { at: add(curve(to, u), rotate(a, b, offset), thick), normal: rotate(a, b, normal) };
}

/** Bağlı parçalar: her plaka, diken ve gövde ayrı ayrıdır. */
export function partsOf(at, index) {
  const n = at.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, seen = new Map(), parts = new Map();
  for (let i = 0; i < index.length; i += 3) { up[find(index[i])] = find(index[i + 1]); up[find(index[i])] = find(index[i + 2]); }
  for (let i = 0; i < n; i++) { const k = `${at[i * 3].toFixed(3)}|${at[i * 3 + 1].toFixed(3)}|${at[i * 3 + 2].toFixed(3)}`; if (seen.has(k)) up[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let i = 0; i < n; i++) { const r = find(i); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(i); }
  return [...parts.values()];
}
