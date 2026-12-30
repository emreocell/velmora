/** Kenarı aşınmış taş bloklar, kemer dilimi ve kor çekirdek; yumuşak normalli, köşe renkli. */
import { add, unit } from './dragon_path.mjs';

export const hash = (n, k = 0) => { const v = Math.sin(n * 127.1 + k * 311.7 + 4.7) * 43758.5453; return v - Math.floor(v); };

export class Mesh {
  at = []; normal = []; color = []; aux = []; bone = []; index = [];
  vertex(p, n, c, aux, bone) { this.at.push(...p); this.normal.push(...n); this.color.push(...c); this.aux.push(...aux); this.bone.push(bone); return this.bone.length - 1; }
}
/** YXZ sırası: rig ile aynı. */
function rotate([x, y, z], [a, b, c]) {
  [x, y] = [x * Math.cos(c) - y * Math.sin(c), x * Math.sin(c) + y * Math.cos(c)];
  [y, z] = [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  return [x * Math.cos(b) + z * Math.sin(b), y, -x * Math.sin(b) + z * Math.cos(b)];
}
const AXES = [[0, 1, 2], [1, 2, 0], [2, 0, 1]], WORN = 1.5, SOOT = 0.72;
/** Kenarı yuvarlak kutu. `round` pah, `skew` köşe oynaması, `turn` dönüş; `heat` kordan gelen sıcaklık. */
export function block(mesh, centre, half, { bone, tone, round = 0.12, skew = 0.05, turn = [0, 0, 0], seed = 1, heat = null, wash = 0, bend = null }) {
  const r = Math.min(round, ...half.map((h) => h * 0.6)), ids = new Map();
  const corner = (s) => [0, 1, 2].map((d) => (hash(seed * 3.1 + s[0] + s[1] * 2 + s[2] * 4, d) - 0.5) * skew * 2 * half[d]);
  const vertex = (s) => {   // s: her eksende ±1 kenar, ±2 pahın içi
    const key = s.join();
    if (ids.has(key)) return ids.get(key);
    const sign = s.map(Math.sign), edge = s.map((v) => Math.abs(v) === 1), out = unit(sign.map((v, d) => (edge[d] ? v : 0))), inner = sign.map((v, d) => v * (half[d] - r));
    let p = add(add(inner, out, r), corner(sign));
    const wear = edge.filter(Boolean).length > 1 ? WORN : 1, low = sign[1] < 0 ? SOOT : 1;
    p = add(centre, rotate(bend ? bend(p) : p, turn));
    const id = mesh.vertex(p, rotate(out, turn), tone.map((v) => v * wear * low), [heat ? heat(p) + wash : wash, 0, 0, 0], bone);
    ids.set(key, id);
    return id;
  };
  const LINE = [-1, -2, 2, 1];
  for (const [u, v, w] of AXES) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => { const s = [0, 0, 0]; s[u] = LINE[a]; s[v] = LINE[b]; s[w] = side; return vertex(s); });
    if (side > 0) mesh.index.push(q[0], q[1], q[2], q[0], q[2], q[3]); else mesh.index.push(q[0], q[2], q[1], q[0], q[3], q[2]);
  }
}
/** Kemer dilimi: `n` kama taş, `radius` yayında `span` radyan; ortası başlangıçta. */
export function arch(mesh, radius, span, n, tone) {
  const step = span / n;
  for (let i = 0; i < n; i++) {
    const a = (i - (n - 1) / 2) * step, tall = 0.5 + 0.07 * hash(i, 4);
    block(mesh, [Math.sin(a) * radius, Math.cos(a) * radius - radius, 0], [step * radius * 0.47, tall, 0.55 + 0.05 * hash(i, 5)], { bone: 0, tone: tone(i), round: 0.11, seed: 80 + i, turn: [0, 0, -a], bend: ([x, y, z]) => [x * (1 + y / radius), y, z] });
  }
}
const RINGS = 9, SEGMENTS = 14;
/** Pütürlü kor topağı: aux.x parlaklık, kabuğu yer yer soğumuş. */
export function blob(mesh, centre, radius, bone, seed) {
  const first = mesh.bone.length, bump = (a, b) => 1 + 0.16 * Math.sin(a * 3 + seed) * Math.sin(b * 4 + seed * 2) + 0.09 * Math.sin(a * 7 + b * 5 + seed);
  const point = (i, j) => { const b = i / RINGS * Math.PI, a = j / SEGMENTS * Math.PI * 2, k = bump(a, b); return [Math.sin(b) * Math.cos(a) * radius[0] * k, Math.cos(b) * radius[1] * k, Math.sin(b) * Math.sin(a) * radius[2] * k]; };
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j <= SEGMENTS; j++) {
    const p = point(i, j), n = unit(p.map((v, d) => v / radius[d] ** 2)), k = 0.75 + 0.45 * hash(i * 17 + (j % SEGMENTS) * 3, seed);
    mesh.vertex(add(centre, p), i % RINGS ? n : [0, i ? -1 : 1, 0], [0.42, 0.1, 0.02], [k, 0, 0.5, 0], bone);
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEGMENTS; j++) {
    const a = first + i * (SEGMENTS + 1) + j, b = a + SEGMENTS + 1;
    mesh.index.push(a, a + 1, b, b, a + 1, b + 1);
  }
}
