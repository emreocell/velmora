/** Yaprak Dönüşü: tek dönüşte ardı ardına kalkan yeşil hilaller, kılıçtan çıkan geniş savuruş, çimde iç içe halkalar. */
import * as THREE from 'three';
import { sashSpec, type SashSpec } from '../../../fx/brush/sash';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, motes, ramp } from '../../kit';
import { airAround, groundPaint, leaf } from '../brushes';

const UP = new THREE.Vector3(0, 1, 0);
const TICKS = [0, 0.13, 0.26, 0.4] as const;
/** Hilallerin öne göre açısı, doğduğu an ve boyu: soldan sağa */
const CRESCENTS = [{ turn: -1.5, at: 0.05, size: 0.9 }, { turn: -0.98, at: 0.1, size: 1 }, { turn: -0.48, at: 0.16, size: 1.08 }, { turn: 0.02, at: 0.22, size: 1.15 }] as const;
const REACH = 4.1;
const BLADE = sashSpec({ draw: 0.11, hold: 0.2, fade: 0.5, dry: 0.12, heat: 1 });
const DRAWBACK = sashSpec({ face: 0.75, sweep: 1.5, width: 0.3, draw: 0.1, fade: 0.2, heat: 0.7 });
/** Sağa açılıp tepeden geri kıvrılan büyük savuruş; merkezi öne, sağa ve yukarı kayık */
const LOOP = sashSpec({ face: 0.8, from: -2.5, sweep: 4.1, draw: 0.2, hold: 0.18, fade: 0.55, dry: 0.12 });
const LOOP_AT = { ahead: 1.1, right: 2.5, up: 1.9 } as const;
const LOOPS = [ // koyu alt, ana gövde, iç ve dış teller
  { r0: 1.7, r1: 2.3, width: 1.15, tone: -0.62, heat: 0.1, delay: 0.26 }, { r0: 1.75, r1: 2, width: 1, tone: -0.5, heat: 0.75, delay: 0.24 }, { r0: 1.6, r1: 1.8, width: 0.4, tone: -0.1, heat: 1.1, delay: 0.25 },
  { r0: 1.2, r1: 1.4, width: 0.2, tone: 0.2, heat: 0.6, delay: 0.28 }, { r0: 2.3, r1: 2.9, width: 0.22, tone: 0.1, heat: 0.7, delay: 0.3 }, { r0: 2.5, r1: 2.7, width: 0.1, tone: -0.5, heat: 0.4, delay: 0.33 },
] as const;
const WISP = sashSpec({ face: -0.3, flow: 1, draw: 0.34, hold: -0.04, fade: 0.5, dry: 0.55, wobble: 0.22, heat: 0.2 });
const PETAL_COLOR = new THREE.Color('#ffd6d2');

const leafTurn: Stage = (a) => {
  const blade = leaf(a), dust = motes(a), rings = groundPaint(a, 'mown', 7, '#d9f59a', 0.5), glow = a.lamp('#c9ff8a'), { rng } = a, hit = a.num.impactAt, foot = a.origin;
  const out = new THREE.Vector3(), side = new THREE.Vector3(), p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3]; a.end = 4.6;
  const crescent = (turn: number, delay: number, size: number): void => {
    out.copy(a.dir).multiplyScalar(Math.cos(turn)).addScaledVector(a.right, Math.sin(turn)); side.crossVectors(out, UP);
    const lay = (shift: number, length: number, o: Partial<SashSpec>): void => {
      const base = REACH - 0.5 + shift * 0.5, set = (v: THREE.Vector3, along: number, tall: number, inward: number): void => { v.copy(foot).addScaledVector(out, base - inward).addScaledVector(side, along * size * length - 0.7); v.y += tall * size * length; };
      set(p[0], -0.25 + shift * 0.2, 0, 0); p[0].y = a.ground(p[0].x, p[0].z) - 0.1; set(p[1], -0.1 + shift * 0.25, 1.75 + shift * 0.2, 0.1); set(p[2], 0.75 + shift * 0.2, 2.85 + shift * 0.3, 0.3); set(p[3], 2.7 + shift * 0.3, 3.35 + shift * 0.55, 0.9);
      blade.curve(Object.assign(BLADE, { seed: rng.range(0, 9), wobble: 0, delay, tone: 0, heat: 1, dry: 0.12 }, o), ...p);
    };
    lay(-0.35, 0.95, { width: 1.05 * size, tone: -1, heat: 0.15, delay: delay + 0.015 }); // koyu yeşil alt vuruş
    lay(0, 1, { width: 0.95 * size, tone: -0.4, heat: 1.15 });
    for (let i = 0; i < a.count(6); i++) lay(rng.range(-0.8, 0.8), rng.range(0.7, 1.15), { width: rng.range(0.06, 0.2), delay: delay + rng.range(0, 0.06), tone: rng.range(-0.8, 0.3), dry: 0.4, wobble: 0.1 });
  };
  const scatter = (n: number, late: number): void => {
    for (let i = 0; i < n; i++) {
      const s = rng.range(0, TAU), c = Math.cos(s), e = Math.sin(s), r = rng.range(0.8, 3), v = rng.range(5, 12), loose = rng.range(0.15, 0.6), m = i % 5 ? MOTE.leaf : MOTE.straw; m.roll = s; m.spin = rng.range(-9, 9);
      if (m === MOTE.leaf) { m.size = rng.range(0.12, 0.3); if (i % 5 === 1) m.color.copy(PETAL_COLOR); else m.color.setHSL(rng.range(0.17, 0.28), rng.range(0.5, 0.75), rng.range(0.34, 0.55)); }
      dust.fling(m, foot.x + c * r, foot.y + rng.range(0.1, 1.5), foot.z + e * r, (c * loose - e) * v, rng.range(0.8, 4.6), (e * loose + c) * v, rng.range(1, 2.3), late + rng.range(0, 0.2));
    }
  };
  a.at(0, () => {
    a.sound('sword_wind_cast'); a.ctx.atmosphere.impulse(foot.x, foot.z, 6, -1.2, 0.16); rings.place(a.ctx.terrain, foot.x, foot.z, a.cast.seed); airAround(a, blade, 10, 0.5, 1.2);
    DRAWBACK.center.copy(foot).setY(foot.y + 0.9); DRAWBACK.x.copy(a.right); DRAWBACK.y.copy(a.dir).addScaledVector(UP, 0.3); blade.add(Object.assign(DRAWBACK, { from: -2.2, r0: 1.2, r1: 1.9 }));
    for (const c of CRESCENTS) crescent(c.turn, c.at, c.size);
    a.spot(LOOP_AT.ahead, LOOP_AT.right, LOOP.center).y = foot.y + LOOP_AT.up; LOOP.x.copy(a.right).addScaledVector(a.dir, 0.25).normalize(); LOOP.y.copy(a.dir).multiplyScalar(0.55).addScaledVector(UP, 0.72); for (const o of LOOPS) blade.add(Object.assign(LOOP, o, { seed: rng.range(0, 9) }));
    for (let i = 0; i < a.count(18); i++) { // ayaktan omuza dolanan ak hava
      WISP.center.copy(foot).setY(foot.y + rng.range(0.1, 1.9)); const s = rng.range(0, TAU), k = rng.range(0, 0.3); WISP.x.set(a.right.x, Math.cos(s) * k, a.right.z); WISP.y.set(a.dir.x, Math.sin(s) * k, a.dir.z);
      blade.add(Object.assign(WISP, { r0: rng.range(1.6, 3), r1: rng.range(2.6, 4.2), from: rng.range(0, TAU), sweep: -rng.range(2, 4.2), rise: rng.range(-0.3, 0.7), width: rng.range(0.04, 0.14), spin: -1.6, delay: rng.range(0.05, 0.6), floor: foot.y - 0.2, tone: rng.range(0, 0.35), seed: rng.range(0, 9) }));
    }
    scatter(a.count(90), 0.05);
    for (let i = 0; i < a.count(20); i++) { const s = rng.range(0, TAU); MOTE.dust.roll = s; dust.fling(MOTE.dust, foot.x + Math.cos(s) * 0.4, foot.y + 0.1, foot.z + Math.sin(s) * 0.4, Math.cos(s) * 2.4 - a.dir.x * 2, rng.range(0.6, 2.4), Math.sin(s) * 2.4 - a.dir.z * 2, rng.range(0.5, 1.1), rng.range(0, 0.15)); }
  });
  TICKS.forEach((d, i) => a.at(hit + d, () => {
    const last = i === TICKS.length - 1, s = Math.atan2(a.dir.z, a.dir.x) - 1 + i * 0.9;
    if (!i) { a.sound('sword_wind_hit'); a.impact(p[0].copy(foot)); a.ctx.cameraFx.shake(0.16, 0.5); a.ctx.cameraFx.punch(4, 0.35); }
    else a.mark({ kind: 'cut', x: foot.x + Math.cos(s) * 2.6, z: foot.z + Math.sin(s) * 2.6, radius: 1.5, strength: 0.8, angle: s + Math.PI / 2 });
    a.ctx.atmosphere.impulse(foot.x, foot.z, 7 + i * 2.5, 1.2 + i * 0.2, 0.5); a.blast(foot, a.num.radius, 1 / TICKS.length, last ? a.num.push : 1);
    for (let k = 0; k < a.count(12); k++) { const u = rng.range(0, TAU), v = rng.range(4, 9); MOTE.dust.roll = u; dust.fling(MOTE.dust, foot.x + Math.cos(u) * 1.5, foot.y + 0.2, foot.z + Math.sin(u) * 1.5, (Math.cos(u) - Math.sin(u)) * v, rng.range(0.3, 1), (Math.sin(u) + Math.cos(u)) * v, rng.range(0.6, 1.2)); }
  }));
  a.at(hit + 0.5, () => scatter(a.count(34), 0));
  return (t) => {
    rings.grow = ramp(t, 0.04, hit + 0.42); rings.glow = 0.35 * Math.exp(-Math.max(0, t - hit) * 2.5) * ramp(t, 0, hit); rings.fade = 1 - ramp(t, 3, a.end);
    const s = -1.3 + 7 * ramp(t, 0.03, 0.6); glow.position.copy(foot).addScaledVector(a.dir, Math.cos(s) * 2).addScaledVector(a.right, Math.sin(s) * 2); glow.position.y += 2.4; glow.intensity = 14 * ramp(t, 0.02, hit) * (1 - ramp(t, 0.5, 1));
  };
};
export const SWORD_WIND = spell('sword-wind', SPELLS['sword-wind'], { tr: 'Yaprak Dönüşü', en: 'Leaf Turn' }, leafTurn);
