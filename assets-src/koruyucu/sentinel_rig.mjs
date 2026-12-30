/**
 * Taş Nöbetçi'ye dövüş bedeni: kale modelini (nobetci/sentinel.glb) parça parça yeni iskelete taşır, eklemleri aralayıp
 * araya kor koyar; elleri dev yumruğa, kafesi iki kanada çevirir. Dönen halkanın taşları kemiksiz ağlardır.
 */
import { builder, readAccessor, readGlb } from './glb.mjs';
import { add, partsOf, sub } from './dragon_path.mjs';
import { arch, blob, block, hash, Mesh } from './sentinel_blocks.mjs';

const SOURCE = new URL('../../public/models/nobetci/sentinel.glb', import.meta.url), OUT = new URL('../../public/models/koruyucu/stone-sentinel.glb', import.meta.url);

// ── İskelet: eski kemik → yeni kemik, eski ve yeni eklem yeri, büyüme ───────────────────────────────────────
const MOVE = {
  pelvis: ['legen', [0, 4.8, 0], [0, 5.2, 0], 1.12], keep: ['kale', [0, 5.22, 0], [0, 6.55, 0], 1.12], watch: ['gozcu', [0, 9.77, 0], [0, 11.6, 0], 1.12], core_bell: ['can', [0, 8.65, -1.38], [0, 10.4, -1.05], 1.12],
  arm: ['kol', [3.24, 8.65, 0], [4.35, 10.6, 0], 1.15], elbow: ['dirsek', [3.24, 5.62, 0], [4.35, 6.2, 0], 1.22], seam_wrist: ['muhur', [3.24, 3.07, 0], [4.35, 3.06, 0], 1.3],
  thigh: ['but', [1.39, 4.8, 0], [1.85, 5.15, 0], 1.1], shin: ['diz', [1.39, 2.8, 0], [1.85, 2.85, 0], 1.08], foot: ['ayak', [1.39, 0.8, 0], [1.85, 0.96, 0], 1.2],
};
const WRIST = [4.35, 2.78, 0], HINGE = [1.34, 8.6, -2.1];
const BONES = [['legen', null, [0, 5.2, 0]], ['kale', 'legen', [0, 6.3, 0]], ['gozcu', 'kale', [0, 11.6, 0]], ['can', 'kale', [0, 10.4, -1.05]]];
for (const [k, s] of [['n', -1], ['p', 1]]) {
  const m = ([x, y, z]) => [x * s, y, z];
  BONES.push([`kol_${k}`, 'kale', m([3.75, 10.9, 0])], [`dirsek_${k}`, `kol_${k}`, m([4.35, 7.35, 0])], [`el_${k}`, `dirsek_${k}`, m(WRIST)], [`muhur_${k}`, `dirsek_${k}`, m(MOVE.seam_wrist[2])], [`kafes_${k}`, 'kale', m(HINGE)]);
  BONES.push([`but_${k}`, 'legen', m([1.85, 5.15, 0])], [`diz_${k}`, `but_${k}`, m([1.85, 3.05, 0])], [`ayak_${k}`, `diz_${k}`, m([1.85, 0.96, 0])]);
}
const ID = new Map(BONES.map(([n], i) => [n, i]));

// ── Eski parçalar ───────────────────────────────────────────────────────────────────────────────────────────
const g = readGlb(SOURCE), prim = g.json.meshes[0].primitives[0], a = prim.attributes, NAMES = g.json.skins[0].joints.map((n) => g.json.nodes[n].name);
const P = readAccessor(g, a.POSITION), N = readAccessor(g, a.NORMAL), C = readAccessor(g, a.COLOR_0), J = readAccessor(g, a.JOINTS_0), index = [...readAccessor(g, prim.indices)], WELD = 500;
const seen = new Map(), weld = Array.from({ length: P.length / 3 }, (_, i) => { const k = `${J[i * 4]}:${[0, 1, 2].map((d) => Math.round(P[i * 3 + d] * WELD)).join()}`; if (!seen.has(k)) seen.set(k, i); return seen.get(k); });
const partOf = new Int32Array(P.length / 3), parts = partsOf([...P], index.map((i) => weld[i])).filter((l) => l.length > 2);
parts.forEach((l, k) => { for (const i of l) partOf[i] = k; });
for (let i = 0; i < weld.length; i++) partOf[i] = partOf[weld[i]];
const read = (A, i, n = 3) => Array.from({ length: n }, (_, d) => A[i * (A === C ? 4 : 3) + d]);
const boxes = parts.map((l) => [0, 1, 2].map((d) => l.reduce(([lo, hi], i) => [Math.min(lo, P[i * 3 + d]), Math.max(hi, P[i * 3 + d])], [Infinity, -Infinity])));

/** Eklemlerdeki kor: yer (sağ yan), yarıçaplar, kemik. */
const CORES = [['legen', [0, 6.32, 0], [2.0, 0.5, 1.75]], ['kol', [3.2, 10.55, 0], [0.85, 1.15, 0.9]], ['dirsek', [4.35, 7.3, 0], [1.05, 0.62, 0.95]], ['el', [4.35, 2.75, 0], [0.95, 0.4, 0.9]], ['but', [1.75, 5.25, 0], [0.75, 0.6, 0.8]], ['diz', [1.85, 3.4, 0.1], [0.9, 0.55, 0.85]], ['ayak', [1.85, 1.35, 0], [0.8, 0.35, 0.75]]];
const WASH = { reach: 0.62, power: 0.42 }, BRONZE = [0.34, 0.17, 0.045], BELL_GLOW = 0.27;
/** Kor yakınındaki taşa vuran sıcaklık. */
const heat = ([x, y, z]) => CORES.reduce((best, [, c, r]) => { const k = Math.hypot((Math.abs(x) - c[0]) / (r[0] + WASH.reach), (y - c[1]) / (r[1] + WASH.reach), (z - c[2]) / (r[2] + WASH.reach)); return Math.max(best, WASH.power * Math.max(0, 1.15 - k) / 0.5); }, 0);

const body = new Mesh(), extras = { kule: new Mesh(), sutun: new Mesh(), kemer: new Mesh(), tas: new Mesh() }, copied = new Map();
const isEmber = ([r, green]) => r > 0.96 && green < 0.16, isStraw = ([r, green, b]) => r > 0.45 && green > 0.22 && b < 0.18 * r;
/** Eski köşeyi yeni ağa bir kez yazar. */
function carry(mesh, i, move, side, bone) {
  const key = `${mesh === body ? 0 : 1}:${i}`;
  if (copied.has(key)) return copied.get(key);
  const m = ([x, y, z]) => [x * side, y, z], [from, to, size] = move, at = add(m(to), sub(read(P, i), m(from)), size), color = read(C, i), box = boxes[partOf[i]], thin = box.filter(([lo, hi]) => hi - lo < 0.3).length > 1;
  const ember = isEmber(color), straw = !ember && thin && isStraw(color);
  const bell = bone === ID.get('can') && mesh === body && !ember;
  const id = mesh.vertex(at, read(N, i), ember ? [0.98, 0.1, 0.0] : bell ? color.map((v, d) => v * 0.4 + BRONZE[d]) : color, [ember ? 1 : bell ? BELL_GLOW : mesh === body ? heat(at) : 0, straw ? 2.2 * (P[i * 3 + 1] - box[1][0]) : 0, 0, 0], bone);
  copied.set(key, id);
  return id;
}
const CENTRED = { watch: ['kule', [-0.08, 10.95, -0.31], 1.25], column: ['sutun', [0, 0, 0], 1.45] };
for (let t = 0; t < index.length; t += 3) {
  const tri = index.slice(t, t + 3), name = NAMES[J[tri[0] * 4]], [, stem, tail] = /^(.*?)(_[lr])?$/.exec(name), move = MOVE[stem], side = tail === '_l' ? -1 : 1;
  if (CENTRED[name]) { const [part, centre, size] = CENTRED[name]; extras[part].index.push(...tri.map((i) => carry(extras[part], i, [centre, [0, 0, 0], size], 1, 0))); }
  if (move) body.index.push(...tri.map((i) => carry(body, i, move.slice(1), side, ID.get(move[0] + (tail ? (side < 0 ? '_n' : '_p') : '')))));
}

// ── Yeni taşlar ─────────────────────────────────────────────────────────────────────────────────────────────
const STONE = [0.235, 0.185, 0.128], DARK = [0.15, 0.118, 0.094], IRON = [0.05, 0.038, 0.034];
const stone = (seed, tone = STONE) => tone.map((v, d) => v * (0.82 + 0.42 * hash(seed, d === 2 ? 1 : 0)));
for (const [k, s] of [['n', -1], ['p', 1]]) {
  const el = ID.get(`el_${k}`), put = (bone, at, half, o = {}) => block(body, [at[0] * s, at[1], at[2]], half, { bone, heat, tone: stone(o.seed, o.tone), ...o, turn: [o.turn?.[0] ?? 0, (o.turn?.[1] ?? 0) * s, (o.turn?.[2] ?? 0) * s] });
  put(el, [4.35, 2.38, 0], [1.16, 0.24, 1.04], { seed: 3 });
  put(el, [4.37, 1.55, 0.16], [1.12, 0.72, 0.9], { seed: 8, tone: DARK, round: 0.2 });
  for (let f = 0; f < 4; f++) {   // dört parmak: boğum, orta ve içe kıvrılan uç
    const x = 3.46 + f * 0.6, lift = [0, 0.08, 0.05, -0.05][f];
    put(el, [x, 1.72 + lift, -0.98], [0.285, 0.44, 0.42], { seed: 11 + f * 3 + s, round: 0.13, turn: [0.12, 0, 0.03 * (f - 1.5)] });
    put(el, [x, 0.98 + lift * 0.5, -0.86], [0.275, 0.36, 0.5], { seed: 12 + f * 3 + s, round: 0.13, turn: [-0.16, 0.03 * (f - 1.5), 0] });
    put(el, [x, 0.74, 0.02], [0.27, 0.27, 0.46], { seed: 13 + f * 3 + s, round: 0.12, tone: DARK });
  }
  put(el, [3.02, 1.5, -0.62], [0.3, 0.42, 0.55], { seed: 31, round: 0.14, turn: [0.3, -0.35, 0.2] });
  put(el, [3.22, 1.02, -1.22], [0.42, 0.27, 0.3], { seed: 32, round: 0.13, turn: [0, 0.35, -0.2] });
  // eklemin çevresinde kopup asılı kalmış taşlar
  const LOOSE = [['dirsek', 5.75, 7.2, -0.5], ['dirsek', 3.05, 7.0, -0.95], ['dirsek', 5.45, 7.75, 0.7], ['dirsek', 4.4, 7.35, -1.35], ['kol', 2.95, 9.1, -1.25], ['kol', 3.1, 12.1, 0.5], ['diz', 2.95, 3.5, -0.75], ['diz', 0.85, 3.3, -1.0], ['but', 2.95, 4.95, 0.6]];
  LOOSE.forEach(([bone, x, y, z], i) => { const r = 0.16 + 0.2 * hash(i * 7 + 2, 0); put(ID.get(`${bone}_${k}`), [x, y, z], [r * 1.25, r, r * 0.95], { seed: 40 + i, round: r * 0.35, turn: [i, i * 1.7, i * 0.6], wash: 0.12 }); });
  for (const [bone, at, r] of CORES) if (at[0]) blob(body, [at[0] * s, at[1], at[2]], r, ID.get(`${bone}_${k}`), at[1] * 3 + s);
  // kafes: her kanatta üç demir ve iki kuşak
  const cage = ID.get(`kafes_${k}`);
  for (let i = 0; i < 3; i++) { const x = 0.24 + i * 0.47, top = 10.05 - 0.42 * i * i * 0.35; block(body, [x * s, (7.3 + top) / 2, -2.12], [0.052, (top - 7.3) / 2, 0.052], { bone: cage, tone: IRON, round: 0.03, turn: [0, 0.4, 0.012 * (i - 1) * s] }); }
  for (const y of [7.95, 9.2]) block(body, [0.68 * s, y, -2.12], [0.62, 0.05, 0.04], { bone: cage, tone: IRON, round: 0.025 });
}
const [, waist, girth] = CORES[0];
blob(body, waist, girth, ID.get('legen'), 5);
arch(extras.kemer, 3.1, 1.15, 5, (i) => stone(60 + i));
block(extras.tas, [0, 0, 0], [0.62, 0.45, 0.5], { bone: 0, tone: stone(71), round: 0.14, skew: 0.12 });
block(extras.tas, [0.5, -0.32, 0.2], [0.3, 0.26, 0.34], { bone: 0, tone: stone(72), round: 0.1, turn: [0.4, 0.5, 0.2] });

// ── Yazım ───────────────────────────────────────────────────────────────────────────────────────────────────
const json = { asset: { version: '2.0', generator: 'sentinel_rig' }, materials: [{ name: 'tas' }], meshes: [], nodes: [], scenes: [{ nodes: [0] }], scene: 0 }, out = builder(json);
function write(name, m, skinned) {
  const count = m.at.length / 3, bound = (pick) => [0, 1, 2].map((d) => { let v = m.at[d]; for (let i = d; i < m.at.length; i += 3) v = pick(v, m.at[i]); return v; });
  const rgba = new Uint16Array(count * 4).fill(65535), at = Float32Array.from(m.at), normal = Float32Array.from(m.normal);
  for (let i = 0; i < count; i++) for (let d = 0; d < 3; d++) rgba[i * 4 + d] = Math.round(65535 * Math.min(1, Math.max(0, m.color[i * 3 + d])));
  const attributes = { POSITION: out.add(at, 'VEC3', { min: bound(Math.min), max: bound(Math.max) }), NORMAL: out.add(normal, 'VEC3'), COLOR_0: out.add(rgba, 'VEC4', { normalized: true }), _AUX: out.add(Float32Array.from(m.aux), 'VEC4') };
  if (skinned) {
    const joints = new Uint8Array(count * 4), weights = new Uint8Array(count * 4);
    m.bone.forEach((b, i) => { joints[i * 4] = b; weights[i * 4] = 255; });
    Object.assign(attributes, { JOINTS_0: out.add(joints, 'VEC4'), WEIGHTS_0: out.add(weights, 'VEC4', { normalized: true }) });
  }
  json.meshes.push({ name, primitives: [{ attributes, indices: out.add(count > 65535 ? Uint32Array.from(m.index) : Uint16Array.from(m.index), 'SCALAR'), material: 0 }] });
  console.log(name, m.index.length / 3, 'üçgen', count, 'köşe');
}
write('govde', body, true);
for (const [name, m] of Object.entries(extras)) write(name, m, false);
const inverse = new Float32Array(BONES.length * 16);
BONES.forEach(([, , [x, y, z]], i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16));
json.nodes = [{ name: 'stone-sentinel', children: [1, ...json.meshes.map((_, i) => 1 + BONES.length + i)] }, ...BONES.map(([name, parent, p]) => {
  const children = BONES.flatMap(([, q], i) => (q === name ? [i + 1] : []));
  return { name, translation: parent ? sub(p, BONES[ID.get(parent)][2]) : p, ...(children.length ? { children } : {}) };
}), ...json.meshes.map((m, i) => ({ name: m.name, mesh: i, ...(i ? {} : { skin: 0 }) }))];
json.skins = [{ joints: BONES.map((_, i) => i + 1), skeleton: 1, inverseBindMatrices: out.add(inverse, 'MAT4') }];
console.log('yazıldı', out.write(OUT), 'bayt', BONES.length, 'kemik');
