/** Toplayan yel: büyü dağılınca hava geri emilir, düşmanları bir araya getirir. Son biçimde ortada altın telli bir sütun kalır, kopardığı yaprağı göğe taşır. */
import * as THREE from 'three';
import { sashSpec } from '../../../fx/brush/sash';
import type { Stage } from '../../act';
import { MOTE, TAU, motes, ramp } from '../../kit';
import { amber, burst, groundPaint, jade, jadeFunnel } from '../brushes';
import { hubOf, wideOf } from './common';

/** Büyünün kendi itişi bitince çekmeye başlar, sn */
const FROM = 0.45;
const PULLS = [0, 0.28, 0.56] as const;
const PULL = 9;
/** Çekiş büyünün ardından daha geniş bir yeri tutar */
const REACH = 1.35;
const SWIRL = 7;
const COLUMN = { high: 8.5, foot: 0.5, mouth: 3, lasts: 2.6 } as const;
const COIL = sashSpec({ face: 0.7, draw: 0.42, hold: 0.02, fade: 0.45, dry: 0.3, flow: 0.6, open: 0.7, wrap: true });
const RIB = sashSpec({ face: -0.6, draw: 0.6, hold: 0.25, fade: 0.7, dry: 0.35, wrap: true });
const PETAL = new THREE.Color('#ffd9c8');

export const gathering = (last: boolean): Stage => (a) => {
  const air = jade(a), dust = motes(a), swirl = groundPaint(a, 'swirl', SWIRL, '#d8f0a8', 0.6), glow = a.lamp('#cfe8b0'), gold = last ? amber(a) : null, column = last ? jadeFunnel(a) : null;
  const { rng } = a, { at, grounded } = hubOf(a), wide = wideOf(a) * REACH, close = FROM + PULLS.at(-1)!; a.end = last ? close + COLUMN.lasts + 1.6 : close + 2.4;
  /** Kenardan ortaya dolanan kuşak. */
  const coil = (into: typeof air, delay: number, width: number, tone: number): void => {
    const s = rng.range(0, TAU), r = wide * rng.range(0.85, 1.15); COIL.center.copy(at).setY(at.y + rng.range(0.25, 1.1)); COIL.x.set(Math.cos(s), rng.range(-0.08, 0.12), Math.sin(s)).normalize(); COIL.y.set(-Math.sin(s), rng.range(-0.08, 0.12), Math.cos(s)).normalize();
    into.add(Object.assign(COIL, { r0: r, r1: rng.range(0.4, 0.9), from: 0, sweep: rng.range(3.4, 5.4), rise: rng.range(0.1, 0.9), width, spin: 1.2, delay, tone, heat: rng.range(0.4, 1), wobble: 0.1, seed: rng.range(0, 9), floor: at.y - 0.3 }));
  };
  a.at(0, () => {
    swirl.place(a.ctx.terrain, at.x, at.z, a.cast.seed); a.sound('sword_wind_cast', at, 0.6, FROM, 0.8);
    for (let i = 0; i < a.count(26); i++) { const big = i % 4 === 0; coil(gold && i % 3 === 1 ? gold : air, FROM - 0.15 + rng.range(0, 0.6), big ? rng.range(0.7, 1.15) : rng.range(0.1, 0.32), big ? -0.3 : rng.range(-0.2, 0.7)); }
    for (let i = 0; i < a.count(last ? 110 : 64); i++) { // yaprak ve toz ortaya akar
      const s = rng.range(0, TAU), r = wide * rng.range(0.6, 1.1), v = rng.range(4, 8), c = Math.cos(s), e = Math.sin(s), m = i % 4 === 3 ? MOTE.dust : MOTE.leaf; m.roll = s; if (m === MOTE.leaf) { m.size = rng.range(0.12, 0.28); m.spin = rng.range(-8, 8); if (i % 5) m.color.setHSL(rng.range(0.16, 0.28), rng.range(0.45, 0.7), rng.range(0.34, 0.55)); else m.color.copy(PETAL); }
      dust.fling(m, at.x + c * r, at.y + rng.range(0.1, 1), at.z + e * r, (-c * 0.9 - e * 0.7) * v, rng.range(0.4, 2), (-e * 0.9 + c * 0.7) * v, rng.range(0.7, 1.5), FROM + rng.range(-0.1, 0.5));
    }
    MOTE.leaf.color.set('#7f9440');
  });
  PULLS.forEach((d, i) => a.at(FROM + d, () => { a.ctx.atmosphere.impulse(at.x, at.z, wide * 1.6, -1.5, 0.35); a.blast(at, wide, i === PULLS.length - 1 ? 0.6 : 0.2, -PULL); }));
  a.at(close, () => {
    a.sound('sword_wind_hit', at, 0.6, 0, 1.15); burst(a, air, at, { n: 16, long: [0.9, 2.4], width: [0.08, 0.26], up: [0.5, 1], twist: 0.8, heat: 0.8 });
    if (grounded) a.mark({ kind: 'cut', x: at.x, z: at.z, radius: wide * (last ? 0.7 : 0.45), strength: last ? 1 : 0.7, angle: rng.range(0, TAU) });
    if (!gold) return;
    for (let i = 0; i < a.count(18); i++) { // sütunu saran kaburgalar
      const k = i / 18, low = k * COLUMN.high * 0.7, r = COLUMN.foot + (COLUMN.mouth - COLUMN.foot) * k; RIB.center.copy(at).setY(at.y + low); RIB.x.set(1, rng.range(-0.1, 0.1), 0).normalize(); RIB.y.set(0, rng.range(-0.1, 0.1), 1).normalize();
      (i % 2 ? gold : air).add(Object.assign(RIB, { r0: r + 0.15, r1: r + rng.range(0.5, 1.2), from: rng.range(0, TAU), sweep: rng.range(3, 5.5), rise: rng.range(0.8, 1.9), width: i % 2 ? rng.range(0.14, 0.3) : rng.range(0.4, 0.85), spin: rng.range(2, 3.4), delay: rng.range(0, COLUMN.lasts * 0.5), tone: rng.range(-0.3, 0.6), heat: 0.9, seed: rng.range(0, 9) }));
    }
    for (let i = 0; i < a.count(46); i++) { MOTE.leaf.size = rng.range(0.1, 0.26); MOTE.leaf.color.setHSL(rng.range(0.12, 0.27), 0.6, rng.range(0.4, 0.58)); dust.orbit(MOTE.leaf, at.x, at.y + 0.2, at.z, rng.range(0, TAU), rng.range(0.5, 1.4), rng.range(0.2, 0.7), rng.range(1.4, 3.2), rng.range(2.5, 5), rng.range(1.2, 2.2), rng.range(0, COLUMN.lasts * 0.6)); }
    MOTE.leaf.color.set('#7f9440');
  });
  return (t) => {
    if (grounded) { swirl.grow = Math.min(1, wide / SWIRL) * ramp(t, FROM - 0.2, close); swirl.glow = 0.4 * ramp(t, FROM, close) * (1 - ramp(t, close, close + 1)); swirl.fade = 1 - ramp(t, a.end - 1.4, a.end); }
    const up = ramp(t, FROM, close) * (1 - ramp(t, close + 0.3, close + 1.2)); glow.position.copy(at).setY(at.y + 1.6); glow.intensity = (last ? 16 : 9) * up;
    if (!column) return;
    const k = ramp(t, close - 0.25, close + 0.25), gone = ramp(t, close + COLUMN.lasts - 0.6, close + COLUMN.lasts + 0.4); column.object.position.copy(at); column.shape(COLUMN.high, COLUMN.foot, COLUMN.mouth, 0.3); column.grow = k; column.fade = 0.8 * k * (1 - gone);
  };
};
