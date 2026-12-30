/** Turnanın çıplak sırtını örter: göğsün tüyleri kopyalanır, omuzdan kuyruğa kiremit gibi dizilir. */
const ROWS = 13, TEMPLATES = 24;
/** Sırtın kesiti, omuzdan kuyruğa: [z, orta yükseklik, yarıçap]. */
const BACK = [[-1.5, 7.35, 1.2], [-1, 6.67, 1.45], [0, 6.38, 1.42], [1, 6, 1.28], [2, 5.5, 0.86], [3.1, 4.95, 0.3]];
const LONG = [1.5, 2.5];
/** Kolun ekseni, omuzdan uca: [x, y, z, yarıçap]. */
const ARM = [[0.5, 6.48, 0, 0.6], [2.64, 7.52, 0.18, 0.66], [5.09, 10.3, -0.21, 0.66], [7.2, 11.45, 0, 0.44], [8.7, 11.36, 0.38, 0.1]], ARM_ROWS = 15;

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
/** `n`ye dik `y` ekseni ve onların tamamlayanı. */
const frame = (y, n) => { const x = unit(cross(y, n)); return [x, unit(y), unit(cross(x, y))]; };
let seed = 7;
const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const between = (a, b) => a + (b - a) * random();

function section(z) {
  const k = Math.max(1, BACK.findIndex(([q]) => q >= z)), a = BACK[k - 1], b = BACK[k], t = (z - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function withMantle({ at, normal, uv, color, index }) {
  const count = at.length / 3, owner = new Int32Array(count).map((_, i) => i), find = (i) => { while (owner[i] !== i) i = owner[i] = owner[owner[i]]; return i; };
  for (let i = 0; i < index.length; i += 3) { owner[find(index[i + 1])] = find(index[i]); owner[find(index[i + 2])] = find(index[i]); }
  // Tüyün iki yüzü ayrı ağdır: aynı yerdeki köşeler de birleşir.
  const seen = new Map(), key = (i) => [0, 1, 2].map((k) => at[i * 3 + k].toFixed(4)).join();
  for (let i = 0; i < count; i++) if (Math.round(uv[i * 2]) === 0) { const k = key(i); if (seen.has(k)) owner[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  const groups = new Map();
  for (let i = 0; i < count; i++) if (Math.round(uv[i * 2]) === 0) { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); }
  const point = (i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
  const feathers = [...groups.values()].filter((g) => g.length > 8 && g.length < 60).map((list) => {
    const root = point(list.reduce((a, b) => (at[b * 3 + 1] > at[a * 3 + 1] ? b : a))), tip = point(list.reduce((a, b) => (at[b * 3 + 1] < at[a * 3 + 1] ? b : a)));
    const n = list.reduce((s, i) => (normal[i * 3 + 2] < 0 ? [s[0] + normal[i * 3], s[1] + normal[i * 3 + 1], s[2] + normal[i * 3 + 2]] : s), [0, 0, 0]);
    return { list, root, length: Math.hypot(...sub(tip, root)), from: frame(sub(tip, root), n) };
  }).filter((f) => f.length > 1 && f.length < 2.6).slice(0, TEMPLATES);
  const triangles = new Map(feathers.map((f) => [f, []]));
  const of = new Map(feathers.flatMap((f) => f.list.map((i) => [i, f])));
  for (let i = 0; i < index.length; i += 3) if (of.has(index[i])) triangles.get(of.get(index[i])).push(index[i], index[i + 1], index[i + 2]);

  const out = { at: [...at], normal: [...normal], uv: [...uv], color: [...color], index: [...index] };
  let made = 0;
  /** `root`a, `along` yönünde uzanan, `up` yüzüne yatmış bir tüy koyar. */
  const plant = (root, along, up, length, part) => {
    const f = feathers[Math.floor(random() * feathers.length)], to = frame(along, up), size = length / f.length, base = out.at.length / 3, slot = new Map(f.list.map((v, k) => [v, base + k])), shade = between(0.86, 1.06);
    const turn = (v) => { const q = f.from.map((axis) => dot(axis, v)); return [0, 1, 2].map((k) => to[0][k] * q[0] + to[1][k] * q[1] + to[2][k] * q[2]); };
    for (const v of f.list) {
      out.at.push(...turn(sub(point(v), f.root)).map((c, k) => c * size + root[k]));
      out.normal.push(...turn([normal[v * 3], normal[v * 3 + 1], normal[v * 3 + 2]]));
      out.uv.push(part, uv[v * 2 + 1]);
      out.color.push(...[0, 1, 2].map((k) => Math.min(1, color[v * 4 + k] * shade)), color[v * 4 + 3]);
    }
    for (const v of triangles.get(f)) out.index.push(slot.get(v));
    made++;
  };
  for (const side of [-1, 1]) for (let row = 0; row < ARM_ROWS; row++) {
    const u = (row + 0.5) / ARM_ROWS, k = Math.min(ARM.length - 2, Math.floor(u * (ARM.length - 1))), t = u * (ARM.length - 1) - k, [a, b] = [ARM[k], ARM[k + 1]];
    const [x, y, z, r] = a.map((v, i) => v + (b[i] - v) * t), along = unit([side * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]]), lift = unit(cross(along, [0, 0, side]));
    for (let i = 0; i < 7; i++) {
      const c = -0.5 + (i + (row % 2) / 2) * 0.5, up = [0, 1, 2].map((q) => -lift[q] * Math.cos(c) - (q === 2 ? Math.sin(c) : 0));
      plant([x * side + up[0] * r, y + up[1] * r, z + up[2] * r], unit([0, 1, 2].map((q) => along[q] + up[q] * 0.12 + lift[q] * 0.32 * Math.sin(c))), up, between(1.1, 1.8) * (0.6 + 0.6 * r), side < 0 ? 2 : 3);
    }
  }
  for (let row = ROWS - 1; row >= 0; row--) {
    const u = row / (ROWS - 1), z = -1.4 + 4.1 * u, [y, r] = section(z), [low] = section(z + 0.3), across = Math.max(4, Math.round((row % 3 ? 9 : 15) * r)), wrap = row % 3 ? 3.5 : 6.1;
    for (let i = 0; i < across; i++) {
      const a = ((i + (row % 2) / 2 + 0.25) / across - 0.5) * wrap + between(-0.08, 0.08), up = [Math.sin(a), Math.cos(a), 0];
      plant([up[0] * r * 0.97, y + up[1] * r * 0.97, z], unit([up[0] * 0.16, (low - y) / 0.3 + 0.06, 1]), up, between(...LONG) * (1 - 0.25 * u), 0);
    }
  }
  console.log('sırt tüyü', made, 'kalıp', feathers.length);
  return out;
}
