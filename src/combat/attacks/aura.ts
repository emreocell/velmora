/** Yüklemenin ortak ışığı: bedeni saran kuşaklar, yerde tebeşir halkası, kalkan taş ve kıvılcım. Kademeyle büyür, oyuncuyla yürür. */
import * as THREE from 'three';
import type { Weapon } from '../../contracts';
import { particleSpec } from '../../fx/particles/particles';
import { CELL } from '../../fx/particles/atlas';
import type { Act, Frame } from '../act';
import { loadOf } from '../hold';
import { TAU, motes, ramp } from '../kit';
import { floaters } from './floaters';
import { Grip } from './grip';
import { orb } from './orb';
import { toneOf } from './palette';
import { ribbonSpec, ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP } from './strike';

const p = new THREE.Vector3();
const flat = new THREE.Vector3();

/** Bedeni saran kuşaklar; uzunluklar m, açılar rad. `lean` arka yanı kaldırır: ön yay dizden, arka yay başın üstünden geçer. */
interface Hoop { tier: 0 | 1 | 2; r: number; high: number; lean: number; tilt: number; sweep: number; wide: number; heat: number; ink: number; life: number; gap: number; turn: number; flat: number }
const HOOPS: readonly Hoop[] = [
  { tier: 0, r: 1.05, high: 0.85, lean: 0.12, tilt: 0.1, sweep: 4.4, wide: 0.17, heat: 0.75, ink: 0.25, life: 0.62, gap: 0.42, turn: 2.6, flat: 0 },
  { tier: 0, r: 1.45, high: 0.5, lean: 0.1, tilt: -0.12, sweep: 3.7, wide: 0.24, heat: 0.6, ink: 0.5, life: 0.7, gap: 0.5, turn: 0.3, flat: 0.2 },
  { tier: 0, r: 1.75, high: 1.45, lean: 0.62, tilt: 0.22, sweep: 4.1, wide: 0.34, heat: 0.55, ink: 0.8, life: 0.85, gap: 0.6, turn: 6.6, flat: 0.15 },
  { tier: 1, r: 2.15, high: 1.7, lean: 0.75, tilt: -0.24, sweep: 4.5, wide: 0.62, heat: 0.5, ink: 1, life: 1, gap: 0.62, turn: 5.6, flat: 0.15 },
  { tier: 1, r: 1.95, high: 0.9, lean: 0.2, tilt: 0.3, sweep: 2.6, wide: 0.3, heat: 0.7, ink: 0.7, life: 0.75, gap: 0.42, turn: 5.4, flat: 0 },
  { tier: 2, r: 2.35, high: 2, lean: 0.8, tilt: 0.24, sweep: 4.7, wide: 0.75, heat: 0.6, ink: 1, life: 0.95, gap: 0.5, turn: 7.1, flat: 0.2 },
  { tier: 2, r: 1.3, high: 1.05, lean: 0.24, tilt: -0.3, sweep: 4.8, wide: 0.24, heat: 1, ink: 0.2, life: 0.5, gap: 0.3, turn: 1.2, flat: 0 },
];
/** Yayda kamera omuzdadır: göz önünden geçen geniş kuşaklar ve taşlar çizilmez, yalnız dizde ve belde dönenler kalır. */
const NEAR_EYE = 1.6;
const HOOP = ribbonSpec({ draw: 0.24, hold: 0.12, spin: 1.1 });
/** Bedenin iki yanında kopup dağılan kısa kavisler */
const SHRED = ribbonSpec({ draw: 0.13, hold: 0.05, fade: 0.26, spin: 1.6, heat: 0.8, ink: 0.35, belly: 0.5 });
const SHRED_GAP = 0.075;
const BLADE = ribbonSpec({ draw: 0.02, hold: 0.05, fade: 0.1, belly: 0.35 });
const BLADE_GAP = 0.05;
const COIL = ribbonSpec({ draw: 0.14, hold: 0.03, fade: 0.16, heat: 0.9, ink: 0.15 });
const POP = ribbonSpec({ draw: 0.1, hold: 0.02, fade: 0.32, heat: 1, ink: 0.3, spin: 2 });

const SPARK = particleSpec({ cell: CELL.ember, gravity: -1.6, drag: 0.8, glow: 1, drift: 0.5, size: 0.075, endSize: 0.02, stretch: 0.03 });
const CLOD = particleSpec({ cell: CELL.fleck, color: new THREE.Color('#5d3d2c'), gravity: 5, drag: 0.7, size: 0.09, endSize: 0.06, alpha: 1 });
const SPARK_GAP = 0.03;

/** Yerdeki halkaların kademeye göre açıklığı (0..1) ve ışığı */
const CHALK = { radius: 3.4, open: [0.52, 0.76, 1], light: [0.7, 0.85, 1] } as const;
/** Kademe atlayınca açılan ateşli halka: yarıçap (m), hız (1/sn), sönme (1/sn) */
const PULSE = { radius: 4, reach: [2.6, 3.9], rate: 6, fade: 4.5, light: 0.8 } as const;
/** Halkanın araziye yeniden oturtulmadan kayabileceği yol, m */
const SLIP = 0.35;
/** Otun yatırıldığı aralık (sn) ve yarıçap (m) */
const LAY = { gap: 0.3, radius: 2.5, amount: 0.95 } as const;
const HALO = { size: [1.5, 1.9, 2.3], light: [0.32, 0.42, 0.5], back: -0.9, high: 1.05 } as const;
/** Lamba bedenin önündedir: arkadan bakan göze yalnız altın kenar ışığı kalır, m */
const LAMP = { base: [5, 9, 13], flash: 10, ahead: 0.75, side: 0.6, high: 1.15 } as const;
/** Sesler ve kamera tepkisi: `charge.ts` */
export type TierUp = (tier: 0 | 1, at: THREE.Vector3) => void;

/** Kuşakların görünüşü. `stones`: kalkan taşlar; `sparse`: kuşak aralarının katı; `ground`: yerdeki halkanın ışığı; `snug`: kuşakların bedene yakınlığı; `glare`: uçtaki parıltının gücü. */
export interface AuraLook { stones: boolean; sparse: number; ground: number; snug: number; glare: number }
const FULL: AuraLook = { stones: true, sparse: 1, ground: 1, snug: 1, glare: 1 };

export interface Aura { grip: Grip; frame: Frame }
/** Yatay bakış ve sağı; `cast.dir` her kare değişebilir. */
export const facing = (a: Act): void => { flat.copy(a.cast.dir).setY(0).normalize(); a.right.set(-flat.z, 0, flat.x); a.dir.copy(flat); };

/** `tiers`: kademelerin sahne saatindeki anları; oyunda kademe tuşun dolumundan okunur. */
export const aura = (a: Act, weapon: Weapon, tiers: readonly [number, number], tierUp: TierUp, look: AuraLook = FULL): Aura => {
  const tone = toneOf(a), belts = ribbons(a), edge = ribbons(a), chalk = sigil(a, 'chalk', CHALK.radius), pulse = sigil(a, 'blaze', PULSE.radius), halo = orb(a, 'halo'), tip = orb(a, 'tip'), stones = floaters(a), dust = motes(a), lamp = a.lamp(tone.lamp), grip = new Grip(a, weapon), { rng, cast } = a, at = new THREE.Vector3(Infinity, 0, 0), along = new THREE.Vector3(), next = HOOPS.map((h, i) => (h.tier ? 0 : i * 0.07)), read = loadOf(a, tiers);
  let shred = 0, spark = 0, blade = 0, lay = 0, tier = 0, born = 0;
  const lift = (): number => Math.max(0, cast.origin.y - a.ground(cast.origin.x, cast.origin.z));
  const hoop = (h: Hoop, grown: number): void => { // merkez başlangıca göredir, `shift` oyuncunun yürüdüğü yolu ekler
    HOOP.center.copy(a.origin); HOOP.center.y += h.high + rng.range(-0.08, 0.08); HOOP.x.copy(a.right).addScaledVector(UP, h.tilt + rng.range(-0.06, 0.06)).normalize(); HOOP.y.copy(a.dir).addScaledVector(UP, h.lean + rng.range(-0.06, 0.06)).normalize(); const r = h.r * grown * rng.range(0.94, 1.06);
    belts.add(Object.assign(HOOP, { r0: r * 0.92, r1: r * 1.05, from: h.turn + rng.range(-0.5, 0.5), sweep: h.sweep * rng.range(0.85, 1.05), width: h.wide * grown, heat: h.heat, ink: h.ink, fade: h.life - HOOP.draw - HOOP.hold, flat: h.flat }));
  };
  const burst = (i: 0 | 1): void => {
    tierUp(i, grip.tip); pulse.place(a.ctx.terrain, cast.origin.x, cast.origin.z, cast.seed + i);
    for (let k = 0; k < 3 + i * 2; k++) { POP.center.copy(a.origin); POP.center.y += 0.5 + k * 0.4; POP.x.copy(a.right).addScaledVector(UP, rng.range(-0.3, 0.3)).normalize(); POP.y.copy(a.dir).addScaledVector(UP, rng.range(0, 0.4)).normalize(); belts.add(Object.assign(POP, { r0: 0.8 + k * 0.1, r1: 1.9 + i * 0.7 + rng.range(0, 0.5), from: rng.range(0, TAU), sweep: rng.range(2.6, 4.4), width: rng.range(0.14, 0.3), delay: k * 0.015 })); }
    for (let k = 0; k < a.count(26 + 22 * i); k++) { const s = rng.range(0, TAU), v = rng.range(2, 6); SPARK.color.copy(rng.next() < 0.5 ? tone.core : tone.gold).multiplyScalar(1.6); dust.fling(SPARK, grip.tip.x, grip.tip.y, grip.tip.z, Math.cos(s) * v, rng.range(-1, 4), Math.sin(s) * v, rng.range(0.3, 0.8)); }
    a.ctx.atmosphere.impulse(cast.origin.x, cast.origin.z, LAY.radius + 1.2 + i, 1.7, 0.6);
  };
  if (look.stones && weapon !== 'bow') a.at(0, () => { stones.raise(rng, 0.05, tiers[1]); stones.until = Infinity; });

  const frame: Frame = (t, dt) => {
    facing(a); grip.update(dt); belts.keep(); edge.keep(); belts.shift.subVectors(cast.origin, a.origin); edge.shift.copy(belts.shift); const load = read(t), swell = load.share, { x, z } = cast.origin, low = lift() < 0.6 ? look.ground : 0;
    while (tier < load.tier) { burst(tier as 0 | 1); tier++; born = t; }
    HOOPS.forEach((h, i) => { if (!(weapon === 'bow' && h.r > NEAR_EYE) && h.tier <= tier && t >= next[i]!) { next[i] = t + h.gap * look.sparse * rng.range(0.85, 1.15); hoop(h, look.snug * (0.8 + 0.25 * swell)); } });
    for (; shred <= t; shred += SHRED_GAP * look.sparse * (weapon === 'bow' ? 3 : 1)) {
      const s = rng.range(0, TAU), far = rng.range(1, 1.7 + 0.5 * tier), r = rng.range(0.28, 0.6 + 0.12 * tier); SHRED.center.copy(a.origin).addScaledVector(a.right, Math.cos(s) * far).addScaledVector(a.dir, Math.sin(s) * far); SHRED.center.y += rng.range(0.35, 2.1); SHRED.x.copy(a.right); SHRED.y.copy(UP).addScaledVector(a.dir, rng.range(-0.5, 0.5)).normalize();
      belts.add(Object.assign(SHRED, { r0: r, r1: r * rng.range(0.8, 1.3), from: (Math.cos(s) > 0 ? 0 : Math.PI) + rng.range(-1, 0.2), sweep: rng.range(1.4, 2.6), width: r * rng.range(0.12, 0.26) }));
    }
    for (; blade <= t; blade += BLADE_GAP) hone(tier);
    for (; spark <= t; spark += SPARK_GAP) for (let i = 0; i < a.count(1 + tier); i++) {
      const s = rng.range(0, TAU), r = CHALK.radius * 0.8 * CHALK.open[tier]! * rng.range(0.25, 1.02), y = a.ground(x + Math.cos(s) * r, z + Math.sin(s) * r) + 0.05, clod = rng.next() < 0.22, m = clod ? CLOD : SPARK, v = rng.range(0.5, 2.6); if (!clod) SPARK.color.copy(rng.next() < 0.35 ? tone.core : tone.gold).multiplyScalar(1.5); m.size = rng.range(0.04, 0.1);
      dust.fling(m, x + Math.cos(s) * r, y, z + Math.sin(s) * r, -Math.sin(s) * v, rng.range(0.8, 2.4) * (1 + 0.4 * tier), Math.cos(s) * v, rng.range(0.4, 1.1));
    }
    if (low && lay <= t) { lay = t + LAY.gap; a.ctx.atmosphere.impulse(x, z, LAY.radius + 0.5 * tier, LAY.amount * (0.7 + 0.3 * tier), LAY.gap * 2.4); }
    if (Math.hypot(x - at.x, z - at.z) > SLIP) { at.set(x, 0, z); chalk.place(a.ctx.terrain, x, z, cast.seed); }
    const since = t - born, step = ramp(since, 0, 0.18), grow = (row: readonly number[]): number => row[Math.max(0, tier - 1)]! + (row[tier]! - row[Math.max(0, tier - 1)]!) * step, flash = tier ? Math.exp(-since * 7) : 0, breath = 1 + 0.06 * Math.sin(t * 17) + 0.05 * Math.sin(t * 29);
    chalk.show(grow(CHALK.open) * ramp(t, 0, 0.22), low * (grow(CHALK.light) + flash * 0.7) * breath); if (tier) pulse.show(PULSE.reach[tier - 1]! * (1 - Math.exp(-since * PULSE.rate)), low * PULSE.light * Math.exp(-since * PULSE.fade));
    p.copy(cast.origin); p.y += HALO.high; halo.show(p, grow(HALO.size), look.glare * (grow(HALO.light) + flash * 0.6) * ramp(t, 0, 0.2) * breath, { pull: HALO.back }); tip.show(grip.tip, 0.34 + 0.2 * tier + flash * 0.9, look.glare * (0.65 + 0.25 * tier + flash * 0.5) * breath, { spin: t * 1.4, pull: 0.12 });
    stones.center.copy(cast.origin); lamp.position.copy(cast.origin).addScaledVector(a.right, LAMP.side).addScaledVector(a.dir, LAMP.ahead); lamp.position.y += LAMP.high; lamp.intensity = look.glare * (grow(LAMP.base) + flash * LAMP.flash) * ramp(t, 0, 0.2) * breath;
  };

  /** Ağız ak sıcak: silah boyunca parlak öz, çevresinde alev kını; kademe arttıkça dolanan halka. */
  const hone = (tier: number): void => {
    along.subVectors(grip.tip, grip.hand); const long = along.length(); along.divideScalar(Math.max(long, 1e-3));
    if (weapon === 'sword') for (const [wide, heat, ink] of [[0.34 + 0.12 * tier, 0.15 + 0.12 * tier, 0.4], [0.1 + 0.02 * tier, 1.2, 0]] as const) { BLADE.center.copy(grip.hand).sub(edge.shift).addScaledVector(along, 0.12); BLADE.x.copy(along); BLADE.y.copy(UP); edge.add(Object.assign(BLADE, { r0: long * (ink ? 1.05 : 0.95), r1: rng.range(-0.04, 0.04) * ink, width: wide * rng.range(0.85, 1.15), heat, ink })); }
    if (rng.next() > 0.3 + 0.2 * tier) return; COIL.center.copy(grip.tip).sub(edge.shift); if (weapon === 'sword') COIL.center.addScaledVector(along, -long * rng.range(0.1, 0.7)); COIL.x.copy(a.right).addScaledVector(along, -a.right.dot(along)).normalize(); COIL.y.crossVectors(along, COIL.x);
    const r = rng.range(0.2, 0.34 + 0.08 * tier); edge.add(Object.assign(COIL, { r0: r * 1.3, r1: r * 0.8, from: rng.range(0, TAU), sweep: rng.range(3, 5), rise: rng.range(0.1, 0.35), width: rng.range(0.05, 0.1) }));
  };
  return { grip, frame };
};
