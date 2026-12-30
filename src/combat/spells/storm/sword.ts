/** Çakım: kahraman ışığa döner, hedefin ardında kılıcı yere saplar; saplandığı yerden göğe altın bir şimşek ağacı fışkırır. */
import * as THREE from 'three';
import { glintSpec } from '../../../fx/brush/glints';
import { LightTree, type LineShape, type TreeShape } from '../../../fx/brush/light-tree';
import { sashSpec } from '../../../fx/brush/sash';
import { BROODING, StormSky } from '../../../fx/brush/storm-sky';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp } from '../../kit';
import { burst, floatRocks, glints, golden, groundPaint, inky, violet } from '../brushes';

const CHEST = 1.15;
const UP = new THREE.Vector3(0, 1, 0);
const SECOND = 0.07;
/** Ağacın yeniden çizildiği anlar, vuruştan sonra sn */
const REGROWS = [0, 0.07, 0.2, 0.36] as const;
const TREE: TreeShape = { long: 2.5, width: 0.85, levels: 5, spread: 0.85, rough: 0.34, violet: 0.07 };
const STAND = 0.5;
const FADES = 0.95;
const EARTH = new THREE.Color('#5d4636');
const LIGHT = new THREE.Color(0.66, 0.5, 0.95);

const PATH = sashSpec({ face: 1, draw: 0.06, hold: 0.05, fade: 0.42, dry: 0.3, heat: 1, wobble: 0.06 });
const HOOP = sashSpec({ face: 0.35, flow: 0, dry: 0.3, wrap: true, wobble: 0.1 });
const VINE = sashSpec({ face: -0.2, draw: 0.22, hold: 0.1, fade: 0.6, dry: 0.4, wobble: 0.35 });
const SLASH = sashSpec({ draw: 0.05, hold: 0.04, fade: 0.22, dry: 0.3, heat: 0.4 });
const IN = sashSpec({ face: -0.4, draw: 0.09, hold: 0, fade: 0.12, flow: 1, dry: 0.4, heat: 1.1 });
const RAY: LineShape = { width: 0.16, end: 0, rough: 0.05, tone: 0 };
const SPARK = glintSpec({ ease: 0.2 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const flashCut: Stage = (a) => {
  const tree = a.take('light-tree', () => new LightTree()), clouds = a.take('sky-brooding', () => new StormSky(BROODING)), sky = violet(a), gold = golden(a, 'near', 170), ink = inky(a), dust = motes(a), stars = glints(a), chunks = debris(a), rocks = floatRocks(a), crack = groundPaint(a, 'star', 6, '#ffb03c', 1.6), glow = a.lamp('#ffc26a'), rim = a.lamp('#a06cff');
  const { rng, ctx } = a, hit = a.num.impactAt, from = a.origin.clone().setY(a.origin.y + CHEST), gap = Math.min(a.num.range, Math.hypot(a.target.x - a.origin.x, a.target.z - a.origin.z));
  const at = a.spot(gap, 0, new THREE.Vector3()), beyond = a.spot(a.reach(from, a.dir, gap + 1.4), 0, new THREE.Vector3()), root = a.spot(0.35, 0.5, new THREE.Vector3(), beyond), grow = new THREE.Vector3(); a.end = 4.2;
  const plant = (i: number): void => { // her çakışta yeni biçim
    tree.begin(); p[0].copy(root).setY(root.y - 0.1); grow.copy(UP).addScaledVector(a.right, rng.range(-0.12, 0.22)).normalize(); tree.tree(p[0], grow, TREE, rng);
    for (let k = 0; k < a.count(9); k++) { const s = rng.range(0, TAU), r = rng.range(1.2, 3.6); p[1].set(root.x + Math.cos(s) * r, 0, root.z + Math.sin(s) * r); p[1].y = a.ground(p[1].x, p[1].z) + rng.range(0, 1.6); tree.line(p[0], p[1], Object.assign(RAY, { width: rng.range(0.07, 0.2), end: 0, tone: k % 3 ? 0 : 1, from: 0, to: 0.4 }), rng); }
    if (i < 2) { p[1].copy(from); p[2].copy(root).setY(root.y + CHEST); tree.line(p[1], p[2], Object.assign(RAY, { width: 0.3, end: 0.2, rough: 0.07, tone: 0, from: 0, to: 0.1 }), rng); }
    tree.commit();
  };
  a.at(0, () => {
    a.sound('sword_storm_cast'); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 5, -1.4, 0.12); crack.place(ctx.terrain, root.x, root.z, a.cast.seed); clouds.open(grow.copy(a.dir).addScaledVector(UP, 0.62).normalize(), a.cast.seed);
    for (let i = 0; i < a.count(16); i++) { IN.center.copy(from); IN.center.y += rng.range(-0.8, 0.8); IN.x.copy(a.right); IN.y.copy(a.dir).addScaledVector(UP, rng.range(-0.4, 0.4)); (i % 2 ? sky : gold).add(Object.assign(IN, { r0: rng.range(1.4, 2.4), r1: 0.35, from: rng.range(0, TAU), sweep: rng.range(1.6, 3), width: rng.range(0.05, 0.16), delay: rng.range(0, 0.05), seed: rng.range(0, 9), tone: rng.next() })); }
  });
  a.at(hit, () => {
    ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.35); a.sound('sword_storm_hit', at); ctx.cameraFx.punch(6, 0.22); ctx.cameraFx.shake(0.45, 0.3); ctx.atmosphere.impulse(at.x, at.z, 4, 1.4, 0.4); ctx.atmosphere.impulse(root.x, root.z, 11, 2, 0.8);
    a.impact(at, { kind: 'glass', x: root.x, z: root.z, radius: 1.3, strength: 0.8 }, { kind: 'scorch', x: root.x, z: root.z, radius: 2.4, strength: 0.7 });
    for (let i = 0; i < a.count(16); i++) { // bedenin geçtiği yolda asılı kalan kalın vuruşlar
      const lane = rng.range(-0.5, 0.5), s = rng.range(0, 0.7) * gap, l = Math.min(gap - s + 1, rng.range(2, 4.5)), y = rng.range(0.15, 1.75); a.spot(s, lane, p[0]).y += y; a.spot(s + l * 0.33, lane + rng.range(-0.3, 0.3), p[1]).y += y; a.spot(s + l * 0.66, lane + rng.range(-0.3, 0.3), p[2]).y += y; a.spot(s + l, lane * 0.6, p[3]).y += y;
      (i % 4 === 0 ? ink : i % 3 ? sky : gold).curve(Object.assign(PATH, { width: i % 4 === 1 ? 0.42 : rng.range(0.06, 0.2), delay: rng.range(0, 0.03), seed: rng.range(0, 9), tone: rng.range(-0.3, 0.2) }), ...p);
    }
    for (let i = 0; i < 2; i++) for (const [into, wide] of [[ink, 0.5], [sky, 0.4], [gold, 0.18]] as const) { // hedefte çapraz iki kesik
      const s = i ? 1 : -1, d = i * SECOND; a.spot(gap - 0.5, -2.3 * s, p[0]).y += 0.3; a.spot(gap - 0.9, -0.8 * s, p[1]).y += 1; a.spot(gap - 0.9, 0.9 * s, p[2]).y += 1.7; a.spot(gap - 0.4, 2.5 * s, p[3]).y += 2.7; into.curve(Object.assign(SLASH, { width: wide, delay: d, seed: rng.range(0, 9), tone: 0 }), ...p);
    }
    for (let i = 0; i < a.count(7); i++) { // ağacın çevresinde eğik halkalar
      const lean = rng.range(-0.3, 0.3), r = rng.range(2.4, 4.4), o = { r0: r, r1: r * rng.range(0.9, 1.25), from: rng.range(0, TAU), sweep: rng.range(3.4, 5.2), rise: rng.range(-0.2, 0.5), delay: 0.02 + i * 0.035, draw: 0.26, hold: rng.range(0.25, 0.5), fade: 0.7, spin: rng.range(1.6, 2.6), seed: rng.range(0, 9) };
      HOOP.center.copy(root).setY(root.y + rng.range(0.7, 3)); HOOP.x.copy(a.right).addScaledVector(UP, lean).normalize(); HOOP.y.copy(a.dir).addScaledVector(UP, rng.range(-0.1, 0.3)).normalize(); ink.add(Object.assign(HOOP, o, { width: 0.34, tone: 0, heat: 0.2 })); sky.add(Object.assign(HOOP, { width: 0.28, tone: -0.2, heat: -0.35 })); gold.add(Object.assign(HOOP, { r0: o.r0 - 0.14, r1: o.r1 - 0.14, width: 0.09, heat: 1.2 }));
    }
    for (let i = 0; i < 6; i++) { // gövdeden kopup dalların ardında savrulan uzun mor kuşaklar
      const s = i % 2 ? 1 : -1, w = rng.range(2.6, 5) * s, h = rng.range(3.4, 6.5), back = rng.range(0.4, 1); a.spot(back, -0.5 * s, p[0], root).y = root.y + rng.range(0.6, 1.8); a.spot(back, 1.5 * s, p[1], root).y = root.y + h * 0.5; a.spot(back, w * 0.2, p[2], root).y = root.y + h * 1.15; a.spot(back, w, p[3], root).y = root.y + h * rng.range(0.75, 1.05);
      for (let k = 0; k < 2; k++) sky.curve(Object.assign(VINE, { width: k ? 0.16 : rng.range(0.5, 0.8), delay: 0.02 + i * 0.03 + k * 0.04, seed: rng.range(0, 9), tone: k ? 0.2 : -0.42, heat: k ? 0.2 : -0.5 }), ...p);
    }
    burst(a, ink, root, { n: 10, long: [1.6, 3.4], width: [0.15, 0.35], up: [0.1, 0.4], twist: 0.2, heat: 0.2 }); burst(a, gold, root, { n: 44, long: [0.9, 3.8], width: [0.03, 0.11], up: [0.08, 0.8], twist: 0.05, tone: 0.8, heat: 0.5, fade: 0.3 });
    for (let i = 0; i < a.count(18); i++) { const s = rng.range(0, TAU), v = rng.range(2, 6.5); chunks.throw(ctx.terrain, root.x + Math.cos(s) * 0.6, root.y + 0.2, root.z + Math.sin(s) * 0.6, Math.cos(s) * v, rng.range(3, 7.5), Math.sin(s) * v, rng.range(0.07, 0.24), EARTH, rng); }
    rocks.center.copy(root); for (let i = 0; i < a.count(12); i++) rocks.add({ angle: rng.range(0, TAU), r0: rng.range(1.5, 3.8), dr: 0.3, y: rng.range(0.1, 0.5), climb: rng.range(0.6, 2), speed: rng.range(0.15, 0.6), size: rng.range(0.12, 0.34), life: 1.5, turn: rng.range(1, 3), bob: 0.08, delay: rng.range(0, 0.12) }, EARTH);
    a.blast(at, a.num.radius, 0.6, 1);
  });
  REGROWS.forEach((d, i) => a.at(hit + d, () => plant(i)));
  a.at(hit + SECOND, () => {
    a.blast(at, a.num.radius, 0.4);
    for (let i = 0; i < a.count(70); i++) { const s = rng.range(0, TAU), r = 4.5 * Math.sqrt(rng.next()); SPARK.at.set(root.x + Math.cos(s) * r, root.y + rng.range(0.1, 3.6), root.z + Math.sin(s) * r); SPARK.velocity.set(Math.cos(s) * rng.range(0.2, 2), rng.range(0.2, 2.6), Math.sin(s) * rng.range(0.2, 2)); stars.add(Object.assign(SPARK, { size: rng.range(0.05, 0.2), tall: rng.range(1.2, 2.2), life: rng.range(0.4, 1.8), delay: rng.range(0, 0.6) })); }
    for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), v = rng.range(2, 7), m = i % 2 ? MOTE.dust : MOTE.ember; m.roll = s; dust.fling(m, root.x + Math.cos(s) * 0.7, root.y + 0.2, root.z + Math.sin(s) * 0.7, Math.cos(s) * v, rng.range(0.5, 3), Math.sin(s) * v, rng.range(0.7, 1.7), rng.range(0, 0.2)); }
  });
  a.at(hit + 1.45, () => rocks.release((q, vx, vz, size) => chunks.throw(ctx.terrain, q.x, q.y, q.z, vx, 0, vz, size, EARTH, rng)));
  return (t) => {
    const age = t - hit; if (t < hit + 0.2) a.carry(beyond, age >= 0 ? 1 : 0);
    let near = 9; for (const d of REGROWS) if (age >= d) near = age - d; // son çakıştan beri
    tree.reveal = age < 0 ? 0 : age < REGROWS[1] ? part(age, -0.02, 0.05) : 1; tree.power = 0.8 + 0.55 * Math.exp(-near * 18); tree.wide = 0.9 + 0.25 * Math.exp(-near * 20) - 0.45 * ramp(age, STAND, FADES); tree.fade = 1 - ramp(age, STAND, FADES);
    crack.grow = part(age, 0, 0.16); crack.glow = 1.5 * Math.exp(-Math.max(0, age) * 0.9) * ramp(age, 0, 0.03); crack.fade = 1 - ramp(age, 2.8, a.end - hit);
    clouds.grow = 0.05 + ramp(t, 0.02, hit + 0.1); clouds.fade = ramp(t, 0, hit) * (1 - ramp(age, 0.9, 2)); clouds.pulse = age < 0 ? 0.2 : 1.1 * Math.exp(-near * 7);
    const world = ramp(t, 0, hit) * (1 - ramp(age, 0.9, 2)); a.dim(0.6 * world); a.tint(LIGHT, world);
    glow.position.copy(root).setY(root.y + 1.5); glow.intensity = age < 0 ? 0 : (50 + 70 * Math.exp(-near * 16)) * tree.fade + 16 * Math.exp(-age) * (1 - tree.fade); rim.position.copy(at).setY(at.y + 3.4); rim.intensity = age < 0 ? 0 : 60 * tree.fade;
  };
};
export const SWORD_STORM = spell('sword-storm', SPELLS['sword-storm'], { tr: 'Çakım', en: 'Flashcut' }, flashCut);
