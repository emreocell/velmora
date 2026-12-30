/**
 * Kök Ana'ya dövüş bedeni: mother.py heykelini alır, başı ve kolları büyütür, beli, boynu, çeneyi, parmakları
 * ve iki yana açılan göğsü kemiğe bağlar. Heykelin üstüne BİR kez çalışır; `shots/` içindeki yedeği varsa ondan başlar.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { builder, readAccessor, readGlb } from './glb.mjs';

const PATH = new URL('../../public/models/koruyucu/root-mother.glb', import.meta.url), KEEP = new URL('../../shots/root-mother-heykel.glb', import.meta.url);
if (!existsSync(KEEP)) copyFileSync(PATH, KEEP);
const source = readGlb(KEEP), { json } = source;
if (json.skins[0].joints.length !== 14) throw new Error('önce mother.py: bu dosya zaten kemikli');

const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const length = (a) => Math.sqrt(dot(a, a)), step = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ── Ölçüler ─────────────────────────────────────────────────────────────────────────────────────────────────
const HEAD = { at: [0, 10.5, -1.0], size: 2.1, crown: [0, 12.25, -0.9], far: 1.3 };
const SHOULDER = { grow: 0.42, from: 4.2, to: 8.6 };
/** Kolun boyu ve kalınlığı; üst çift dövüşen dev kollar, alt çift ince kökler. */
const ARM = [{ long: 1.55, thick: 2.5 }, { long: 1.3, thick: 1.55 }];
const PATHS = [
  [[1.1, 9.75, 0.1], [1.9, 9.55, -0.55], [3.0, 8.75, -1.15], [4.2, 8.10, -1.45], [5.42, 8.38, -1.64], [6.4, 8.95, -1.95], [7.05, 9.15, -2.25]],
  [[1.3, 8.45, -0.3], [2.2, 8.0, -1.05], [3.3, 6.9, -1.75], [4.4, 5.95, -2.1], [5.5, 5.55, -2.5], [6.4, 5.25, -3.0], [6.95, 4.85, -3.35]],
];
const HAND = [[0.52, 0.75, -0.25], [0.30, -0.75, -0.45]], KNUCKLE = 0.62;
const DOOR = { at: [2.05, 7.9, -1.75], low: [5.0, 6.3], high: [9.5, 10.4], side: [0.9, 2.4], front: -0.8 };
const FACE = { at: [0, 11.55, -1.42], pitch: -0.16, lip: -0.48, jaw: [0, -0.30, 0.0] };
const CORE = { part: 210, low: 6.9, high: 9.8, depth: -0.25 };

const widen = (y) => 1 + SHOULDER.grow * step(SHOULDER.from, SHOULDER.to, y) * (1 - 0.3 * step(9.6, 11.4, y));
const torso = ([x, y, z]) => [x * widen(y), y, z * widen(y)];
const head = (p) => add(HEAD.at, sub(p, HEAD.at), HEAD.size);
const crown = (p) => { const q = sub(p, HEAD.crown); return add(head(HEAD.crown), q, HEAD.size + (HEAD.far - HEAD.size) * step(0.8, 3, length(q))); };
const arms = [0, 1, 2, 3].map((i) => { const s = i % 2 ? 1 : -1, j = i >> 1; return { ...ARM[j], s, path: PATHS[j].map(([x, y, z]) => [x * s, y, z]), hand: HAND[j].map((v, k) => (k ? v : v * s)) }; });
/** Kol ekseninde en yakın yer: [nokta, baştan uzaklık]. */
function nearest(path, p) {
  let best = Infinity, out = null, gone = 0;
  for (let k = 0; k + 1 < path.length; k++) {
    const d = sub(path[k + 1], path[k]), l = length(d), t = Math.min(1, Math.max(0, dot(sub(p, path[k]), d) / (l * l))), c = add(path[k], d, t), far = length(sub(p, c));
    if (far < best) { best = far; out = [c, gone + t * l]; }
    gone += l;
  }
  return out;
}
const along = (a, c) => add(torso(a.path[0]), sub(c, a.path[0]), a.long);
const limb = (a, p) => { const [c] = nearest(a.path, p); return add(along(a, c), sub(p, c), a.thick); };
const facing = (p) => { const q = sub(p, FACE.at), c = Math.cos(FACE.pitch), s = Math.sin(FACE.pitch); return [q[0], q[1] * c + q[2] * s, -q[1] * s + q[2] * c]; };
const unface = ([x, y, z]) => { const c = Math.cos(FACE.pitch), s = Math.sin(FACE.pitch); return add(FACE.at, [x, y * c - z * s, y * s + z * c]); };

// ── Kemikler: ad, ana, dinlenme yeri ────────────────────────────────────────────────────────────────────────
const BONES = [['govde', null, [0, 3, 0]], ['bel', 'govde', [0, 5.4, 0.2]], ['gogus', 'bel', [0, 7.9, 0]], ['boyun', 'gogus', [0, 10.1, -0.7]], ['bas', 'boyun', [0, 11.2, -1.0]], ['cene', 'bas', head(unface(FACE.jaw))], ['yarik', 'gogus', torso([0, 8.2, -2.55])]];
for (const [k, s] of [['n', -1], ['p', 1]]) BONES.push([`kaburga_${k}`, 'gogus', torso([DOOR.at[0] * s, DOOR.at[1], DOOR.at[2]])]);
arms.forEach((a, i) => {
  const side = a.s < 0 ? 'n' : 'p', b = i > 1 ? 'b' : '', wrist = a.path[6], n = length(a.hand);
  BONES.push([`kol${b}_${side}`, 'gogus', along(a, a.path[1])], [`dirsek${b}_${side}`, `kol${b}_${side}`, along(a, a.path[3])], [`el${b}_${side}`, `dirsek${b}_${side}`, along(a, wrist)]);
  BONES.push([`par${b}_${side}`, `el${b}_${side}`, add(along(a, wrist), a.hand, KNUCKLE * a.thick / n)]);
});
const ID = new Map(BONES.map(([n], i) => [n, i]));
const spine = (y) => { const a = step(3.6, 6.2, y), b = step(6.4, 8.8, y); return [['govde', 1 - a], ['bel', a * (1 - b)], ['gogus', a * b]]; };

/** Bağlı parçalar: her dal, yaprak ve kitap ayrı ayrıdır. */
function partsOf(at, index) {
  const n = at.length / 3, up = Int32Array.from({ length: n }, (_, i) => i), find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, seen = new Map(), parts = new Map();
  for (let i = 0; i < index.length; i += 3) { up[find(index[i])] = find(index[i + 1]); up[find(index[i])] = find(index[i + 2]); }
  for (let i = 0; i < n; i++) { const k = `${at[i * 3].toFixed(3)}|${at[i * 3 + 1].toFixed(3)}|${at[i * 3 + 2].toFixed(3)}`; if (seen.has(k)) up[find(i)] = find(seen.get(k)); else seen.set(k, i); }
  for (let i = 0; i < n; i++) { const r = find(i); if (!parts.has(r)) parts.set(r, []); parts.get(r).push(i); }
  return [...parts.values()];
}
const bell = (v, w) => Math.exp(-((v / w) ** 2));
/** Kabuk yüz: çatık kaş kemeri, alından yanağa inen lifler, kemerli burun; yüz uzayında öne itme (+). */
function carved([x, y, z]) {
  const a = Math.abs(x), front = 1 - step(-0.45, 0.05, z), eye = bell(a - 0.25, 0.17) * bell(y - 0.03, 0.09), lip = bell(x, 0.2) * bell(y + 0.49, 0.09), fan = x * (1 + 0.35 * (y - 0.1));
  const grain = (0.5 + 0.5 * Math.sin(fan * 58 + 1.4 * Math.sin(y * 5) + 0.8 * Math.sin(x * 21))) ** 1.6 + 0.5 * Math.sin(fan * 113 + 2 * Math.sin(y * 9)), calm = 1 - Math.min(1, eye + lip);
  const brow = bell(y - 0.075 - 0.42 * a, 0.055) * (1 - step(0.42, 0.56, a)) * (0.55 + 0.45 * bell(a - 0.12, 0.14)), frown = bell(a - 0.045, 0.02) * bell(y - 0.24, 0.12);
  return { push: front * (0.17 * brow + 0.03 * bell(x, 0.16) * (bell(y + 0.43, 0.025) + bell(y + 0.545, 0.03)) - 0.03 * bell(x, 0.17) * bell(y + 0.487, 0.016) - 0.03 * frown + 0.05 * bell(x, 0.06) * bell(y - 0.02, 0.16) + 0.026 * grain * calm - 0.03 * bell(a - 0.36, 0.07) * bell(y + 0.36, 0.16)), shade: 0.40 + front * (0.09 * grain * calm + 0.05 * brow - 0.16 * eye - 0.2 * frown - 0.22 * bell(x, 0.17) * bell(y + 0.487, 0.022)) };
}
/** Yüzün dokusu gövdeyle aynı kabuk; lifler boydan iner. */
const BARK = { u: 0.03, v: 0.3, perX: 0.17, perY: 0.2 };
/** Yontulan yüzün normalini ve doku yerini yeniler. */
function dress(index, rigged, fields) {
  const { at, face } = rigged, inside = new Map(face.map((i) => [i, [0, 0, 0]])), weld = new Map(), P = (i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
  for (let k = 0; k < index.length; k += 3) {
    const [a, b, c] = [index[k], index[k + 1], index[k + 2]];
    if (!inside.has(a)) continue;
    const u = sub(P(b), P(a)), v = sub(P(c), P(a)), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) { const s = P(i).map((q) => q.toFixed(3)).join('|'); weld.set(s, add(weld.get(s) ?? [0, 0, 0], n)); }
  }
  for (const i of face) {
    const n = weld.get(P(i).map((q) => q.toFixed(3)).join('|')), l = length(n) || 1, f = rigged.carve.get(i);
    fields.NORMAL.data.set(n.map((v) => v / l), i * 3);
    fields.TEXCOORD_0.data.set([BARK.u + (f.at[0] + 0.7) * BARK.perX, BARK.v + (f.at[1] + 1.1) * BARK.perY], i * 2);
    const size = fields.COLOR_0.data.length / fields.COLOR_0.count;
    fields.COLOR_0.data.set([f.shade, f.shade * 0.95, f.shade * 0.88], i * size);
  }
}
/** Heykelin kemikleri: 0 gövde, 1 baş, 2+i kol, 6+2i dirsek, 7+2i el. */
const armOf = (bone) => (bone < 2 ? -1 : bone < 6 ? bone - 2 : (bone - 6) >> 1);

function rig(prim) {
  const read = (n) => readAccessor(source, prim.attributes[n]), at = read('POSITION'), index = readAccessor(source, prim.indices), old = read('JOINTS_0'), share = read('WEIGHTS_0'), glow = read('_AUX'), n = at.length / 3;
  const out = new Float32Array(n * 3), joints = new Uint8Array(n * 4), weights = new Uint8Array(n * 4), mask = [], carve = new Map(), P = (i) => [at[i * 3], at[i * 3 + 1], at[i * 3 + 2]];
  function put(i, p, pairs) {
    const best = pairs.filter(([, w]) => w > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((s, [, w]) => s + w, 0);
    let rest = 255;
    best.forEach(([name, w], k) => { joints[i * 4 + k] = ID.get(name); if (k) { weights[i * 4 + k] = Math.round(w / sum * 255); rest -= weights[i * 4 + k]; } });
    weights[i * 4] = rest;
    out.set(p, i * 3);
  }
  for (const list of partsOf(at, index)) {
    const share1 = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (old[i * 4 + k] === 1) w += share[i * 4 + k]; return w; };
    const lead = list[0], arm = Math.max(...list.map((i) => armOf(old[i * 4]))), pure = list.every((i) => share1(i) > 0.99), face = list.length > 2000, seam = Math.max(...list.map((i) => glow[i * 4])) > 0.9;
    const mid = list.reduce((s, i) => add(s, P(i), 1 / list.length), [0, 0, 0]), wide = Math.max(...[0, 1, 2].map((k) => Math.max(...list.map((i) => at[i * 3 + k])) - Math.min(...list.map((i) => at[i * 3 + k])))), rigid = wide < 1.4;
    const front = list.filter((i) => at[i * 3 + 1] > 5 && at[i * 3 + 2] < -1), side = (front.length ? front.reduce((s, i) => s + at[i * 3], 0) : mid[0]) < 0 ? 'n' : 'p';
    for (const i of list) {
      const p = P(i), q = rigid ? mid : p;
      if (arm >= 0) { bindArm(i, p, P(lead), arm, list.length < 40); continue; }
      if (face) { const f = facing(p), jaw = (1 - step(FACE.lip - 0.03, FACE.lip + 0.01, f[1])) * (1 - step(-0.35, 0.1, f[2])); const cut = carved(f); mask.push(i); carve.set(i, { at: f, shade: cut.shade }); put(i, head(unface([f[0], f[1], f[2] - cut.push])), [['cene', jaw], ['bas', 1 - jaw]]); continue; }
      if (pure) { put(i, rigid && list.length < 40 ? add(crown(mid), sub(p, mid), 1.35) : crown(p), [['bas', 1]]); continue; }
      const up = share1(i), stay = add(rigid ? torso(mid) : torso(p), rigid ? sub(p, mid) : [0, 0, 0]);
      if (seam) { put(i, stay, [['yarik', 1]]); continue; }
      if (list.length === CORE.part && p[2] < -0.2 && p[1] > CORE.low && p[1] < CORE.high) stay[2] = CORE.depth;
      const door = list.length === CORE.part ? 0 : step(...DOOR.low, q[1]) * (1 - step(...DOOR.high, q[1])) * (1 - step(...DOOR.side, Math.abs(q[0]))) * (q[2] < DOOR.front ? 1 : 0), neck = step(9.7, 10.6, q[1]) * 0.6;
      put(i, mix(stay, head(p), up), [['bas', up], [`kaburga_${side}`, door * (1 - up)], ['boyun', neck * (1 - up) * (1 - door)], ...spine(q[1]).map(([b, w]) => [b, w * (1 - up) * (1 - door) * (1 - neck)])]);
    }
  }
  function bindArm(i, p, first, arm, loose) {
    const a = arms[arm], tail = `${arm > 1 ? 'b' : ''}_${a.s < 0 ? 'n' : 'p'}`, [, gone] = nearest(a.path, p), root = 1 - step(0.1, 1.1, gone), q = loose ? add(limb(a, first), sub(p, first), 1.5) : limb(a, p), pairs = [['gogus', root]];
    for (let k = 0; k < 4; k++) if (share[i * 4 + k]) { const b = old[i * 4 + k], w = share[i * 4 + k] * (1 - root); pairs.push([b < 2 ? 'gogus' : b < 6 ? `kol${tail}` : (b - 6) % 2 ? `el${tail}` : `dirsek${tail}`, w]); }
    const hand = step(KNUCKLE * 0.75, KNUCKLE * 1.35, dot(sub(p, a.path[6]), a.hand) / length(a.hand));
    if (hand > 0) { const el = pairs.find(([b]) => b === `el${tail}`); if (el) { pairs.push([`par${tail}`, el[1] * hand]); el[1] *= 1 - hand; } }
    put(i, q, pairs);
  }
  return { at: out, joints, weights, face: mask, carve };
}

const jobs = json.meshes.map((m) => {
  const [p] = m.primitives, skinned = p.attributes.JOINTS_0 !== undefined, take = (n) => (p.attributes[n] === undefined ? undefined : { data: readAccessor(source, p.attributes[n]), ...json.accessors[p.attributes[n]] });
  return { m, p, index: readAccessor(source, p.indices), fields: Object.fromEntries(Object.keys(p.attributes).map((n) => [n, take(n)])), rigged: skinned ? rig(p) : null };
});
const out = builder(json), bound = (a, pick) => [0, 1, 2].map((k) => { let v = a[k]; for (let i = k; i < a.length; i += 3) v = pick(v, a[i]); return v; });
const PACK = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5123: [Uint16Array, 65535], 5126: [Float32Array, 1] };
for (const { p, index, fields, rigged } of jobs) {
  if (rigged?.face.length) dress(index, rigged, fields);
  for (const [name, f] of Object.entries(fields)) {
    if (rigged && name === 'JOINTS_0') { p.attributes[name] = out.add(rigged.joints, 'VEC4'); continue; }
    if (rigged && name === 'WEIGHTS_0') { p.attributes[name] = out.add(rigged.weights, 'VEC4', { normalized: true }); continue; }
    const data = rigged && name === 'POSITION' ? rigged.at : f.data, [A, full] = PACK[f.componentType], n = f.data.length / f.count, wide = A.BYTES_PER_ELEMENT * n % 4 ? 4 : n, packed = new A(f.count * wide);
    for (let i = 0; i < f.count; i++) for (let k = 0; k < n; k++) packed[i * wide + k] = f.normalized ? Math.round(data[i * n + k] * full) : data[i * n + k];
    p.attributes[name] = out.add(packed, f.type, { ...(f.normalized ? { normalized: true } : {}), ...(name === 'POSITION' ? { min: bound(packed, Math.min), max: bound(packed, Math.max) } : {}) }, wide);
  }
  p.indices = out.add(Uint16Array.from(index), 'SCALAR');
}
const bones = BONES.map(([, , p]) => p), inverse = new Float32Array(BONES.length * 16);
bones.forEach(([x, y, z], i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16));
const FIRST = 1, meshNodes = json.nodes.filter((n) => n.mesh !== undefined).map((n) => (n.skin === undefined ? n : { ...n, skin: 0 }));
json.nodes = [{ name: 'root-mother', children: [FIRST, ...meshNodes.map((_, i) => FIRST + BONES.length + i)] }, ...BONES.map(([name, up, p]) => {
  const children = BONES.flatMap(([, q], i) => (q === name ? [i + FIRST] : []));
  return { name, translation: up ? sub(p, bones[ID.get(up)]) : p, ...(children.length ? { children } : {}) };
}), ...meshNodes];
json.skins = [{ joints: BONES.map((_, i) => i + FIRST), skeleton: FIRST, inverseBindMatrices: out.add(inverse, 'MAT4') }];
for (const [n, , p] of BONES) console.log(n, p.map((v) => v.toFixed(2)).join(', '));
console.log('yazıldı', out.write(PATH), 'bayt');
