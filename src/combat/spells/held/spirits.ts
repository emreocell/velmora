/** Dolarken silahta uyanan element: köz ve alev dilleri, kırağı ve kristal, içeri çekilen yaprak, gezen ark. */
import * as THREE from 'three';
import type { Element, Weapon } from '../../../contracts';
import type { TreeStyle } from '../../../fx/bolt/path';
import { crystalSpec } from '../../../fx/crystals';
import { tongueSpec } from '../../../fx/tongues';
import type { Act } from '../../act';
import type { Grip } from '../../attacks/grip';
import type { Load } from '../../hold';
import { MOTE, TAU, bolt, crystals, motes, tongues } from '../../kit';
import { LEAF, SPARK_LOOK, STRAW, leafTint } from './waves';

export type Spirit = (t: number, grip: Grip, load: Load) => void;

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const e = new THREE.Vector3();
const FLAME = tongueSpec({ drag: 3 });
const NEEDLE = crystalSpec({ grow: 0.08 });
/** Silah boyunca elemanın doğduğu dilim, 0 el, 1 uç. Yayda yalnız uç: göz önünde alev durmaz. */
const ALONG: Record<Weapon, readonly [number, number]> = { sword: [0.15, 1], staff: [0.78, 1.08], bow: [0.8, 1.05] };
/** Boylar yayda küçülür, omuz kamerasını kapatmasın */
const BULK: Record<Weapon, number> = { sword: 1, staff: 1.25, bow: 0.5 };
/** Buz iğnesinin boyu ve eni; atılışta kamera kılıcın iğneleri arasından geçer, ince kalırlar */
const NEEDLES: Record<Weapon, readonly [number, number]> = { sword: [0.5, 0.11], staff: [1.25, 0.21], bow: [0.5, 0.21] };
/** Doğuş aralıkları, sn */
const GAP = { flame: 0.022, ember: 0.04, needle: 0.03, spike: 0.09, flake: 0.04, leaf: 0.022, arc: 0.055 } as const;
/** Yaprakların çekildiği halka, m; yayda dar, gözün önünden geçmesin */
const PULL = { from: { sword: 3.4, staff: 3.4, bow: 2 } as Record<Weapon, number>, seconds: 0.75, turn: 5.5 } as const;
const ARC: TreeStyle = { width: 0.028, rough: 0.16, strands: 2, branches: [3, 1, 0], reach: 0.42, lean: 0 };

/** Dolumun gücü, 0.35..1.6 */
const vigor = (load: Load): number => (0.35 + 0.65 * load.share + 0.3 * load.tier) * (load.stalled ? 0.5 : 1);
const onWeapon = (a: Act, grip: Grip, [from, to]: readonly [number, number], out: THREE.Vector3): THREE.Vector3 => out.lerpVectors(grip.hand, grip.tip, a.rng.range(from, to));

const fire = (a: Act, weapon: Weapon): Spirit => {
  const flames = tongues(a), dust = motes(a), { rng } = a, bulk = BULK[weapon]; let flame = 0, ember = 0;
  return (t, grip, load) => {
    const k = vigor(load);
    for (; flame <= t; flame += GAP.flame) { onWeapon(a, grip, ALONG[weapon], p); q.set(rng.range(-0.5, 0.5), 1, rng.range(-0.5, 0.5)).addScaledVector(a.dir, -0.35).normalize(); flames.add(Object.assign(FLAME, { x: p.x, y: p.y - 0.04, z: p.z, vx: 0, vy: 0.7, vz: 0, dx: q.x, dy: q.y, dz: q.z, length: bulk * k * rng.range(0.22, 0.62), width: bulk * k * rng.range(0.1, 0.22), delay: 0, life: rng.range(0.18, 0.34), curl: rng.range(-1.6, 1.6), heat: rng.range(0.7, 1.35) })); }
    for (; ember <= t; ember += GAP.ember) { onWeapon(a, grip, ALONG[weapon], p); MOTE.ember.size = rng.range(0.03, 0.07); dust.fling(MOTE.ember, p.x, p.y, p.z, rng.range(-0.8, 0.8), rng.range(0.4, 1.8) * k, rng.range(-0.8, 0.8), rng.range(0.4, 1)); }
  };
};

const frost = (a: Act, weapon: Weapon): Spirit => {
  const ice = crystals(a), dust = motes(a), { rng, cast } = a, bulk = BULK[weapon], [long, slim] = NEEDLES[weapon], pace = GAP.needle * Math.min(1, long); let needle = 0, spike = 0, flake = 0;
  return (t, grip, load) => {
    const k = vigor(load);
    for (; needle <= t; needle += pace) { // silahta sürekli yenilenen iğneler
      onWeapon(a, grip, ALONG[weapon], p); e.subVectors(grip.tip, grip.hand).normalize(); q.set(rng.range(-1, 1), rng.range(-0.4, 1), rng.range(-1, 1)).normalize().addScaledVector(e, 0.9).normalize(); const tall = long * k * rng.range(0.12, 0.36);
      ice.add(Object.assign(NEEDLE, { x: p.x, y: p.y, z: p.z, dx: q.x, dy: q.y, dz: q.z, length: tall, width: tall * slim * rng.range(0.76, 1.24), delay: 0, stay: 0.06, clear: 0.12 }));
    }
    for (; spike <= t; spike += GAP.spike) if (load.time > 0.3 && cast.origin.y - a.ground(cast.origin.x, cast.origin.z) < 0.6) { // ayağın çevresinde kademeyle dikilen buz
      const s = rng.range(0, TAU), r = rng.range(0.9, 1.35 + 0.45 * load.tier); q.set(Math.cos(s) * 0.7, rng.range(0.6, 1.2), Math.sin(s) * 0.7).normalize(); const x = cast.origin.x + Math.cos(s) * r, z = cast.origin.z + Math.sin(s) * r, tall = rng.range(0.14, 0.3) + 0.2 * load.tier * rng.next();
      ice.add(Object.assign(NEEDLE, { x, y: a.ground(x, z) - 0.04, z, dx: q.x, dy: q.y, dz: q.z, length: tall, width: tall * 0.2, delay: 0, stay: rng.range(0.4, 0.8), clear: 0.4 }));
    }
    for (; flake <= t; flake += GAP.flake) { onWeapon(a, grip, ALONG[weapon], p); const mist = rng.next() < 0.2, m = mist ? MOTE.rime : MOTE.flake; if (mist) Object.assign(m, { size: 0.12 * bulk, endSize: 0.6 * bulk, alpha: 0.22 }); else m.size = rng.range(0.03, 0.08); m.roll = t * 9; dust.fling(m, p.x, p.y, p.z, rng.range(-0.5, 0.5), rng.range(-0.7, 0.3), rng.range(-0.5, 0.5), rng.range(0.5, 1.1)); }
  };
};

const wind = (a: Act, weapon: Weapon): Spirit => {
  const dust = motes(a), { rng, cast } = a; let leaf = 0;
  return (t, grip, load) => {
    const k = vigor(load);
    for (; leaf <= t; leaf += GAP.leaf / Math.max(0.3, a.rate)) { // geniş halkada doğar, silaha varırken söner
      const m = rng.next() < 0.82 ? LEAF : STRAW, s = rng.range(0, TAU), r = PULL.from[weapon] * rng.range(0.55, 1) * (0.8 + 0.2 * k), life = PULL.seconds * rng.range(0.8, 1.2), low = a.ground(cast.origin.x, cast.origin.z); m.roll = s;
      if (m === LEAF) { m.size = rng.range(0.08, 0.18); m.spin = rng.range(-7, 7); leafTint(rng); } else m.size = rng.range(0.12, 0.24);
      const from = Math.max(low + 0.1, cast.origin.y + rng.range(0.05, weapon === 'bow' ? 0.7 : 1.1)), to = grip.tip.y; dust.orbit(m, grip.tip.x, from, grip.tip.z, s, r, (0.12 - r) / life, (to - from) / life, PULL.turn * rng.range(0.7, 1.2), life);
    }
  };
};

const storm = (a: Act, weapon: Weapon): Spirit => {
  const arc = bolt(a, 'hold-arc', SPARK_LOOK, 700), dust = motes(a), { rng } = a, bulk = BULK[weapon]; let next = 0, power = 0;
  return (t, grip, load) => {
    const k = vigor(load);
    if (t >= next) {
      next = t + GAP.arc * rng.range(0.7, 1.8); const [from, to] = ALONG[weapon], bare = weapon !== 'sword', s = rng.range(0, TAU);
      if (bare) { p.lerpVectors(grip.hand, grip.tip, from); q.set(Math.cos(s), rng.range(-0.8, 0.9), Math.sin(s)).multiplyScalar(0.42 * bulk * k).add(grip.tip); } else { const low = rng.range(from, 0.5); p.lerpVectors(grip.hand, grip.tip, low); q.lerpVectors(grip.hand, grip.tip, Math.min(to, low + rng.range(0.35, 0.8))); }
      arc.strike(p, q, ARC, rng); power = rng.range(0.6, 1.25);
      if (rng.next() < 0.5 * k) { MOTE.spark.size = rng.range(0.03, 0.06); dust.fling(MOTE.spark, q.x, q.y, q.z, rng.range(-2.4, 2.4), rng.range(0, 2.6), rng.range(-2.4, 2.4), rng.range(0.15, 0.4)); }
    } else power *= 0.86;
    arc.set(power * Math.min(1, k), 0.8 + 0.5 * k);
  };
};

export const SPIRITS: Record<Element, (a: Act, weapon: Weapon) => Spirit> = { fire, frost, wind, storm };
