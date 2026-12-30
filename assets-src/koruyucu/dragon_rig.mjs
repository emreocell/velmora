/**
 * Son Koruyucu'ya dövüş bedeni: dragon.py'nin oturan heykelini ayağa kaldırır, pençeleri büyütür; bacağı, çeneyi ve
 * iki yana açılan göğüs plakalarını kemiğe bağlar. Heykelin üstüne BİR kez çalışır; `shots/` içindeki yedeği varsa ondan başlar.
 */
import { copyFileSync, existsSync } from 'node:fs';
import { builder, readAccessor, readGlb } from './glb.mjs';
import { add, along, mean, partsOf, spread, step, sub, turned } from './dragon_path.mjs';
import { jawOf, lining, splitJaw, toHead } from './dragon_jaw.mjs';

const PATH = new URL('../../public/models/koruyucu/last-guardian.glb', import.meta.url), KEEP = new URL('../../shots/last-guardian-heykel.glb', import.meta.url);
if (!existsSync(KEEP)) copyFileSync(PATH, KEEP);
const source = readGlb(KEEP), { json } = source, OLD = json.skins[0].joints.map((n) => json.nodes[n].name);
if (OLD.length !== 26) throw new Error(`önce dragon.py: bu dosya zaten kemikli (${OLD.length})`);

// ── Ölçüler: eski (oturan) ve yeni (dikilen) uzuv eksenleri ─────────────────────────────────────────────────
const LIFT = 2.2, HEAD = { at: [0, 14.5, -4.5], size: 1.16 };
const ARM = { from: [[2.2, 7.4, -1.6], [3.3, 6.2, -1.9], [3.95, 4.2, -1.9], [3.95, 2.5, -2.4], [3.75, 1.3, -3.6], [3.65, .95, -5], [3.6, .75, -6]], to: [[2.3, 9.7, -1.5], [3.9, 8.5, -1.5], [4.9, 5.7, -.5], [4.95, 3.2, -2.1], [4.75, 1.75, -4.0], [4.6, 1.35, -5.7], [4.55, 1.05, -6.9]], r: [1.6, 1.82, 1.47, 1.2, 1.15, 1.1, .95], thick: 1.24 };
const THIGH = { from: [[2.6, 4.6, 8.4], [4, 4.4, 6.6], [4.7, 3.3, 4.2], [4.75, 2.1, 2.6], [4.7, 1.5, 2]], to: [[2.7, 6.9, 8.2], [4.2, 6.5, 6.8], [5.1, 5.2, 5.0], [5.2, 4.0, 4.1], [5.2, 3.4, 3.8]], r: [1.5, 2, 1.85, 1.3, .85], thick: 1.12 };
const FOOT = { from: [[4.5, 1.2, 6.2], [4.8, 1, 3.6], [4.9, .8, 1.4], [4.9, .6, .3]], to: [[5.2, 3.9, 4.3], [5.25, 1.75, 5.9], [5.2, 1.05, 3.8], [5.15, .8, 2.6]], r: [.9, 1.03, 1, .85], thick: 1.2 };
const PAWS = [{ from: [3.6, 0, -6.05], to: [4.55, 0, -6.95], size: 1.42, z: [-9, -5.0], y: 1.9 }, { from: [4.9, 0, .3], to: [5.15, 0, 2.55], size: 1.3, z: [-1.5, 1.0], y: 1.65 }];
const BODY = { path: [[0, 2.7, 11], [0, 3.6, 7.6], [0, 4.4, 3.8], [0, 5.4, .3], [0, 7.2, -2.3], [0, 9, -3.7]], r: [1.6, 2.62, 2.55, 2.92, 2.77, 2.1] };
const TAIL = [[0, 2.8, 9.2], [-1, 2.4, 13], [-4.6, 1.8, 16], [-9.4, 1.45, 17], [-13.8, 1.15, 14.4], [-16.4, .92, 9.2], [-16.6, .72, 3.4], [-14.8, .5, -1.4], [-11.6, .25, -4.6]];
/** Göğüs plakalarının atlastaki yeri ve açılan bölgenin boyu; menteşe yanlardadır. */
const SCUTE = { u: [0.5, 0.75], v: [960 / 2048, 1216 / 2048] }, DOOR = { low: [4.2, 5.2], high: [8.0, 8.9], hinge: [2.35, 6.7, -4.0] };

const up = ([x, y, z], k = 1) => [x, y + LIFT * k, z];
const crown = (p) => up(add(HEAD.at, sub(p, HEAD.at), HEAD.size));
const JAW = crown(toHead.back([0, -0.42, -0.95]));
const BONES = [['govde', null, [0, 3.5 + LIFT, 5]], ['gogus', 'govde', [0, 4 + LIFT, 2.5]], ['boyun1', 'gogus', up([0, 8.2, -3.2])], ['boyun2', 'boyun1', up([0, 10.5, -4.2])], ['boyun3', 'boyun2', up([0, 12.6, -4.5])], ['bas', 'boyun3', up(HEAD.at)], ['cene', 'bas', JAW],
  ['kuyruk1', 'govde', up([0, 2.9, 9.5])], ['kuyruk2', 'kuyruk1', [-4.6, 1.9, 15.6]], ['kuyruk3', 'kuyruk2', [-13.4, 1.3, 14.6]], ['kuyruk4', 'kuyruk3', [-16.2, .9, 6.2]]];
for (const [k, s] of [['n', -1], ['p', 1]]) {
  const m = ([x, y, z]) => [x * s, y, z], wrist = up([7.6, 17.3, -.4]);
  BONES.push([`kapak_${k}`, 'bas', crown(m([.96, 13.53, -6.79]))], [`kanat_${k}`, 'gogus', m(up([2.2, 8.2, -.2]))], [`dirsek_${k}`, `kanat_${k}`, m(up([5.6, 11.2, 3.4]))], [`bilek_${k}`, `dirsek_${k}`, m(wrist)]);
  for (let i = 0; i < 4; i++) BONES.push([`parmak${i}_${k}`, `bilek_${k}`, m(wrist)]);
  BONES.push([`kol_${k}`, 'gogus', m(ARM.to[1])], [`onkol_${k}`, `kol_${k}`, m(ARM.to[2])], [`pence_${k}`, `onkol_${k}`, m([4.72, 1.7, -4.1])], [`tirnak_${k}`, `pence_${k}`, m([4.55, 1.0, -6.9])]);
  BONES.push([`but_${k}`, 'govde', m(THIGH.to[1])], [`diz_${k}`, `but_${k}`, m([5.2, 3.8, 4.1])], [`ayak_${k}`, `diz_${k}`, m([5.25, 1.75, 5.7])]);
  BONES.push([`kaburga_${k}`, 'gogus', m(up(DOOR.hinge))]);
}
const ID = new Map(BONES.map(([n], i) => [n, i]));

/** Uzvun ekseninden uzaklık, yarıçapın katı. */
function near(limb, p) {
  const { u, far } = along(limb.from, p), i = Math.min(limb.r.length - 2, Math.floor(u)), t = u - i;
  return { u, k: far / (limb.r[i] * (1 - t) + limb.r[i + 1] * t) };
}
const chain = (names, ends, u) => { let left = 1; const out = ends.map(([a, b], i) => { const go = step(a, b, u), w = left * (1 - go); left *= go; return [names[i], w]; }); return [...out, [names.at(-1), left]]; };

const mesh = Object.fromEntries(json.meshes.map((m) => [m.name, m])), WIDE = { POSITION: 3, NORMAL: 3, TEXCOORD_0: 2 };
/** Ağın alanları düz dizi olarak; satır boyu `wide`. */
function open(prim) {
  const fields = {};
  for (const [name, a] of Object.entries(prim.attributes)) { const data = [...readAccessor(source, a)]; fields[name] = { data, wide: WIDE[name] ?? data.length / json.accessors[a].count, kind: json.accessors[a].componentType, type: json.accessors[a].type, normalized: json.accessors[a].normalized ?? false }; }
  return { fields, index: [...readAccessor(source, prim.indices)] };
}
/** Köşe başına ağırlık listesi; en ağır dördü yazılır. */
const bind = (pairs) => { const best = pairs.filter(([, w]) => w > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = best.reduce((s, [, w]) => s + w, 0); return best.map(([n, w]) => [ID.get(n), w / sum]); };

function body(g) {
  const { POSITION: P, NORMAL: N, TEXCOORD_0: UV, JOINTS_0: J, WEIGHTS_0: W } = g.fields, at = (i) => P.data.slice(i * 3, i * 3 + 3), skin = [];
  const old = (i) => { const out = []; for (let k = 0; k < 4; k++) if (W.data[i * 4 + k]) out.push([OLD[J.data[i * 4 + k]], W.data[i * 4 + k]]); return out; };
  const tally = {}, count = (n) => { tally[n] = (tally[n] ?? 0) + 1; };
  let door = 0;
  for (const list of partsOf(P.data, g.index)) {
    const mid = mean(list.map(at)), rigid = spread(list.map(at)) < 3.2 && list.length < 160, s = mid[0] < 0 ? -1 : 1, k = s < 0 ? 'n' : 'p', flip = ([x, y, z]) => [x * s, y, z], held = old(list[0]), trunk = held.every(([n]) => n === 'govde' || n === 'gogus' || n === 'kuyruk1'), face = held.every(([n]) => n === 'bas' || n.startsWith('kapak'));
    const paw = trunk && PAWS.find((q) => { const [x, y, z] = flip(mid); return z > q.z[0] && z < q.z[1] && y < q.y && x > 1.6 && list.every((i) => at(i)[1] < q.y + 0.7); });
    const put = (i, p, n, pairs) => { P.data.splice(i * 3, 3, ...p); if (n) N.data.splice(i * 3, 3, ...n); skin[i] = bind(pairs); };
    if (paw) {   // parmaklar ve tırnaklar
      count('pençe');
      const front = paw === PAWS[0];
      for (const i of list) { const q = flip(at(i)); put(i, flip([paw.to[0] + (q[0] - paw.from[0]) * paw.size, q[1] * paw.size, paw.to[2] + (q[2] - paw.from[2]) * paw.size]), null, front ? [[`tirnak_${k}`, 1]] : [[`ayak_${k}`, 1]]); }
      continue;
    }
    const sample = list.filter((_, i) => i % Math.ceil(list.length / 24) === 0).map((i) => flip(at(i))), score = (limb) => sample.reduce((a, p) => a + near(limb, p).k, 0) / sample.length;
    const limbs = trunk && mid[1] < 8.6 && Math.abs(mid[0]) > 1.7 ? [ARM, THIGH, FOOT].map((l) => [l, score(l)]).sort((a, b) => a[1] - b[1])[0] : null, own = score({ from: BODY.path, r: BODY.r });
    if (limbs && limbs[1] < Math.max(1.75, own) && (limbs[1] < own || Math.abs(mid[0]) > 3)) {
      const [limb] = limbs, c = rigid ? flip(mid) : null, name = limb === ARM ? 'kol' : limb === THIGH ? 'but' : 'ayak';
      count(name);
      for (const i of list) {
        const p = flip(at(i)), { u } = near(limb, c ?? p), m = turned(limb, u, sub(p, along.at(limb.from, u)), flip(N.data.slice(i * 3, i * 3 + 3)));
        const pairs = limb === ARM ? chain(['gogus', `kol_${k}`, `onkol_${k}`, `pence_${k}`], [[0.1, 1.0], [1.7, 2.4], [3.5, 4.2]], u) : limb === THIGH ? chain(['govde', `but_${k}`, `diz_${k}`], [[0.1, 0.9], [3.1, 3.9]], u) : chain([`diz_${k}`, `ayak_${k}`], [[0.7, 1.25]], u);
        put(i, flip(m.at), flip(m.normal), pairs);
      }
      continue;
    }
    if (face) {
      count('baş');
      const low = rigid && jawOf(mid);
      for (const i of list) put(i, crown(at(i)), null, low ? [['cene', 1]] : old(i));
      continue;
    }
    const uv = UV.data.slice(list[0] * 2, list[0] * 2 + 2), scute = rigid && uv[0] > SCUTE.u[0] && uv[0] < SCUTE.u[1] && uv[1] > SCUTE.v[0] && uv[1] < SCUTE.v[1], opens = scute ? step(...DOOR.low, mid[1]) * (1 - step(...DOOR.high, mid[1])) : 0;
    if (opens > 0) door++;
    const side = Math.abs(mid[0]) > 0.3 ? k : door % 2 ? 'n' : 'p';
    count(opens > 0 ? 'göğüs' : 'gövde');
    for (const i of list) {
      const own = old(i), tail = own.reduce((a, [n, w]) => a + (n.startsWith('kuyruk') ? w : 0), 0), sunk = tail ? tail * step(0.2, 2.6, along(TAIL, rigid ? mid : at(i)).u) : 0;
      put(i, up(at(i), 1 - sunk), null, opens > 0 ? [[`kaburga_${side}`, opens], ...own.map(([n, w]) => [n, w * (1 - opens)])] : own);
    }
  }
  console.log('parça', JSON.stringify(tally));
  return skin;
}

const jobs = Object.values(mesh).map((m) => ({ m, p: m.primitives[0], g: open(m.primitives[0]) }));
const out = builder(json), PACK = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5123: [Uint16Array, 65535], 5126: [Float32Array, 1] };
for (const { m, p, g } of jobs) {
  const { fields } = g;
  if (fields.JOINTS_0) {
    let skin;
    if (m.name === 'govde') {
      splitJaw(g);
      skin = body(g);
      const seam = splitJaw.edge;
      for (const i of seam.low) skin[i] = bind([['cene', jawOf.share(i, seam)], ['bas', 1 - jawOf.share(i, seam)]]);
      lining(g, seam, crown, (low) => skin.push(bind([[low ? 'cene' : 'bas', 1]])));
      console.log('üçgen', g.index.length / 3, 'köşe', skin.length);
    } else skin = Array.from({ length: fields.POSITION.data.length / 3 }, (_, i) => { const pairs = []; for (let k = 0; k < 4; k++) if (fields.WEIGHTS_0.data[i * 4 + k]) pairs.push([OLD[fields.JOINTS_0.data[i * 4 + k]], fields.WEIGHTS_0.data[i * 4 + k]]); fields.POSITION.data[i * 3 + 1] += LIFT; return bind(pairs); });
    const joints = new Uint8Array(skin.length * 4), weights = new Uint8Array(skin.length * 4);
    skin.forEach((list, i) => { let rest = 255; list.forEach(([b, w], k) => { joints[i * 4 + k] = b; if (k) { weights[i * 4 + k] = Math.round(w * 255); rest -= weights[i * 4 + k]; } }); weights[i * 4] = rest; });
    p.attributes = { JOINTS_0: out.add(joints, 'VEC4'), WEIGHTS_0: out.add(weights, 'VEC4', { normalized: true }) };
    delete fields.JOINTS_0; delete fields.WEIGHTS_0;
  } else p.attributes = {};
  for (const [name, f] of Object.entries(fields)) {
    const [A, full] = PACK[f.kind], n = f.wide, count = f.data.length / n, wide = A.BYTES_PER_ELEMENT * n % 4 ? 4 : n, packed = new A(count * wide);
    for (let i = 0; i < count; i++) for (let k = 0; k < n; k++) packed[i * wide + k] = f.normalized ? Math.round(f.data[i * n + k] * full) : f.data[i * n + k];
    const bound = (pick) => [0, 1, 2].map((k) => { let v = packed[k]; for (let i = k; i < packed.length; i += 3) v = pick(v, packed[i]); return v; });
    p.attributes[name] = out.add(packed, f.type, { ...(f.normalized ? { normalized: true } : {}), ...(name === 'POSITION' ? { min: bound(Math.min), max: bound(Math.max) } : {}) }, wide);
  }
  p.indices = out.add(fields.POSITION.data.length / 3 > 65535 ? Uint32Array.from(g.index) : Uint16Array.from(g.index), 'SCALAR');
}
const bones = BONES.map(([, , p]) => p), inverse = new Float32Array(BONES.length * 16);
bones.forEach(([x, y, z], i) => inverse.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1], i * 16));
const FIRST = 1, meshNodes = json.nodes.filter((n) => n.mesh !== undefined).map((n) => (n.skin === undefined ? n : { ...n, skin: 0 }));
json.nodes = [{ name: 'last-guardian', children: [FIRST, ...meshNodes.map((_, i) => FIRST + BONES.length + i)] }, ...BONES.map(([name, parent, p]) => {
  const children = BONES.flatMap(([, q], i) => (q === name ? [i + FIRST] : []));
  return { name, translation: parent ? sub(p, bones[ID.get(parent)]) : p, ...(children.length ? { children } : {}) };
}), ...meshNodes];
json.scenes = [{ nodes: [0] }]; json.scene = 0;
json.skins = [{ joints: BONES.map((_, i) => i + FIRST), skeleton: FIRST, inverseBindMatrices: out.add(inverse, 'MAT4') }];
for (const [n, , p] of BONES) if (!n.endsWith('_n')) console.log(n, p.map((v) => v.toFixed(2)).join(', '));
console.log('yazıldı', out.write(PATH), 'bayt', BONES.length, 'kemik');
