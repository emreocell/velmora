/**
 * Turnaya kemik takar: crane.py tek ağ üretir, bu betik ağı bağlı parçalarına ayırır ve her tüyü kökünden bir kemiğe bağlar.
 * Tüy bükülmez, gövde ve boyun yumuşak geçer. Yeniden çalıştırılabilir: köşe verisi aynı kalır.
 */
import { builder, readAccessor, readGlb } from './glb.mjs';
import { withMantle } from './crane_mantle.mjs';

const PATH = new URL('../../public/models/koruyucu/cliff-crane.glb', import.meta.url);
const PART = { trunk: 0, head: 1, wing: [2, 3], tail: 4, legs: 5 };
/** Kemik: ad, ana, dinlenme yeri (dünya). `_n` eksi x yanı, `_p` artı x yanı. */
const BONES = [
  ['govde', null, [0, 6.2, 0]], ['gogus', 'govde', [0, 6.7, -1.1]],
  ['boyun1', 'gogus', [0, 7.9, -1.75]], ['boyun2', 'boyun1', [0, 9.3, -1.6]], ['boyun3', 'boyun2', [0, 10.7, -0.95]], ['bas', 'boyun3', [0, 11.75, -1.25]],
  ['serit1', 'bas', [0, 11.9, 0.2]], ['serit2', 'serit1', [0, 11.8, 4]],
  ['kuyruk1', 'govde', [0, 6, 0.9]], ['kuyruk2', 'kuyruk1', [0, 4.2, 4.4]],
  ...[['n', -1], ['p', 1]].flatMap(([k, s]) => [
    [`kanat_${k}`, 'gogus', [0.62 * s, 6.6, 0]], [`dirsek_${k}`, `kanat_${k}`, [3.9 * s, 8.5, 0]], [`bilek_${k}`, `dirsek_${k}`, [6.7 * s, 10.95, -0.1]], [`uc_${k}`, `bilek_${k}`, [8.8 * s, 11.5, 0.1]],
    [`but_${k}`, 'govde', [0.52 * s, 5.55, 0.32]], [`diz_${k}`, `but_${k}`, [0.52 * s, 3.42, 0.5]], [`ayak_${k}`, `diz_${k}`, [0.75 * s, 0.4, -0.18]],
  ]),
];
const ID = new Map(BONES.map(([n], i) => [n, i]));
const RED = (r, g, b) => r > 2.2 * g && r > 2.2 * b;

const { json, bin } = readGlb(PATH), source = { json, bin };
const prim = json.meshes[0].primitives[0], take = (n) => readAccessor(source, prim.attributes[n]);
const raw = { at: take('POSITION'), normal: take('NORMAL'), uv: take('TEXCOORD_0'), color: take('COLOR_0'), index: readAccessor(source, prim.indices) };
/** İlk üretimin köşe ve dizin sayısı: yeniden çalışınca eski sırt tüyleri atılır. */
const bare = json.meshes[0].extras?.yalin ?? [raw.at.length / 3, raw.index.length];
for (const [k, n] of [['at', 3], ['normal', 3], ['uv', 2], ['color', 4]]) raw[k] = raw[k].subarray(0, bare[0] * n);
raw.index = raw.index.subarray(0, bare[1]);
const { at, normal, uv, color, index } = withMantle(raw), count = at.length / 3;

/** Aynı yerdeki köşeler ve üçgenler parçaları birbirine bağlar. */
const parent = Int32Array.from({ length: count }, (_, i) => i);
const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
const join = (a, b) => { parent[find(a)] = find(b); };
for (let i = 0; i < index.length; i += 3) { join(index[i], index[i + 1]); join(index[i], index[i + 2]); }
const seen = new Map();
for (let i = 0; i < count; i++) {
  const key = `${uv[i * 2]}|${at[i * 3].toFixed(4)}|${at[i * 3 + 1].toFixed(4)}|${at[i * 3 + 2].toFixed(4)}`;
  if (seen.has(key)) join(i, seen.get(key)); else seen.set(key, i);
}
const parts = new Map();
for (let i = 0; i < count; i++) { const r = find(i); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(i); }

const joints = new Uint8Array(count * 4), weights = new Float32Array(count * 4);
const step = (v, a, b) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function bind(i, pairs) {
  const best = pairs.filter(([, w]) => w > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((n, [, w]) => n + w, 0);
  best.forEach(([name, w], k) => { joints[i * 4 + k] = ID.get(name); weights[i * 4 + k] = w / sum; });
}
/** Sıralı kemikler arasında `v` boyunca yumuşak geçiş; `ends[k]` k ile k+1 arasındaki [başlangıç, bitiş]. */
function chain(names, ends, v) {
  let left = 1;
  const out = [];
  ends.forEach(([a, b], k) => { const go = step(v, a, b); out.push([names[k], left * (1 - go)]); left *= go; });
  out.push([names.at(-1), left]);
  return out;
}
const reach = (list, axis, pick) => list.reduce((a, b) => (pick(at[b * 3 + axis], at[a * 3 + axis]) ? b : a));
const more = (a, b) => a > b, less = (a, b) => a < b;
const NECK = [['govde', 'gogus', 'boyun1', 'boyun2', 'boyun3', 'bas'], [[5.6, 7.1], [7.3, 8.3], [8.8, 9.9], [10.2, 11.1], [11.2, 11.9]]];
const neck = (i) => (at[i * 3 + 2] > 0.6 ? [['govde', 1]] : chain(...NECK, at[i * 3 + 1]));
const wing = (k, x) => chain(['gogus', `kanat_${k}`, `dirsek_${k}`, `bilek_${k}`, `uc_${k}`], [[0.3, 0.95], [3.3, 4.5], [6.1, 7.3], [8.3, 9.4]], x);
const leg = (k, y) => chain([`ayak_${k}`, `diz_${k}`, `but_${k}`, 'govde'], [[0.3, 0.55], [3.2, 3.65], [5.4, 5.9]], y);
/** Bundan çok köşe yumuşak gövdedir, azı tüy; bundan uzun kanat parçası koldur, m. */
const LARGE = 170, SPAN = 6;

let tally = {};
for (const list of parts.values()) {
  const part = Math.round(uv[list[0] * 2]), outer = at[reach(list, 0, (a, b) => Math.abs(a) > Math.abs(b)) * 3], wide = Math.abs(outer), side = outer < 0 ? 'n' : 'p';
  const top = reach(list, 1, more), front = reach(list, 2, less), c = list[0] * 4, red = RED(color[c], color[c + 1], color[c + 2]);
  tally[part] = (tally[part] ?? 0) + 1;
  for (const i of list) {
    const [x, y, z] = [Math.abs(at[i * 3]), at[i * 3 + 1], at[i * 3 + 2]];
    if (part === PART.trunk) bind(i, neck(list.length > LARGE ? i : top));
    else if (part === PART.head) bind(i, [['bas', 1]]);
    else if (PART.wing.includes(part)) { const inner = Math.abs(at[reach(list, 0, (a, b) => Math.abs(a) < Math.abs(b)) * 3]); bind(i, wing(side, wide - inner > SPAN && !red ? x : inner)); }
    else if (part === PART.legs) bind(i, leg(side, y));
    // Kurdele: ikisi başın arkasından, ikisi göğüsteki kuşaktan çıkar
    else if (list.length > 60 && at[top * 3 + 1] > 10) bind(i, chain(['bas', 'serit1', 'serit2'], [[-0.6, 1.6], [3, 5.2]], z));
    else if (list.length > 60) bind(i, chain(['gogus', 'kuyruk1', 'kuyruk2'], [[-0.8, 1.4], [3, 5.6]], z));
    else bind(i, chain(['kuyruk1', 'kuyruk2'], [[1.1, 2.2]], at[front * 3 + 2]));
  }
}
console.log('parça', parts.size, tally);


const out = builder(json), bones = BONES.map(([, , p]) => p), inverse = new Float32Array(BONES.length * 16);
bones.forEach(([x, y, z], i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16));
const low = [0, 1, 2].map((k) => at.reduce((m, v, i) => (i % 3 === k ? Math.min(m, v) : m), Infinity)), high = [0, 1, 2].map((k) => at.reduce((m, v, i) => (i % 3 === k ? Math.max(m, v) : m), -Infinity));
const paint = new Uint16Array(color.map((v) => Math.round(v * 65535))), widths = new Uint8Array(count * 4);
for (let i = 0; i < count; i++) {
  let rest = 255;
  for (let k = 3; k > 0; k--) { widths[i * 4 + k] = Math.round(weights[i * 4 + k] * 255); rest -= widths[i * 4 + k]; }
  widths[i * 4] = rest;
}
json.meshes = [{ name: 'turna', extras: { yalin: bare }, primitives: [{
  attributes: {
    POSITION: out.add(Float32Array.from(at), 'VEC3', { min: low, max: high }), NORMAL: out.add(Float32Array.from(normal), 'VEC3'), TEXCOORD_0: out.add(Float32Array.from(uv), 'VEC2'),
    COLOR_0: out.add(paint, 'VEC4', { normalized: true }), JOINTS_0: out.add(joints, 'VEC4'), WEIGHTS_0: out.add(widths, 'VEC4', { normalized: true }),
  },
  indices: out.add(count > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 'SCALAR'),
  ...(prim.material === undefined ? {} : { material: prim.material }),
}] }];
const FIRST = 1;
json.nodes = [{ name: 'turna', mesh: 0, skin: 0 }, ...BONES.map(([name, up, p]) => {
  const base = up ? bones[ID.get(up)] : [0, 0, 0], children = BONES.flatMap(([, q], i) => (q === name ? [i + FIRST] : []));
  return { name, translation: p.map((v, k) => v - base[k]), ...(children.length ? { children } : {}) };
})];
json.scenes = [{ nodes: [0, FIRST] }];
json.scene = 0;
json.skins = [{ joints: BONES.map((_, i) => i + FIRST), inverseBindMatrices: out.add(inverse, 'MAT4') }];
console.log('yazıldı', out.write(PATH), 'bayt', BONES.length, 'kemik');
