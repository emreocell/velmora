/** Güz Fırtınası: çevredeki bütün güz tek dalga olup kahramanın etrafında kalkar, tepeleri kıvrılır, yaprak yağmuru olup dağılır. */
import * as THREE from 'three';
import { sashSpec } from '../../../../fx/brush/sash';
import type { Quality } from '../../../../contracts';
import type { Act, Frame, Stage } from '../../../act';
import type { HeldTier } from '../../../balance';
import { TAU, ramp } from '../../../kit';
import { groundPaint } from '../../brushes';
import { SWORD_WIND } from '../../wind/sword';
import { grand } from '../grand';
import { loose } from '../loose';
import { autumn, dustRing, scatter } from './autumn';
import { Crest } from './crest';

const COLUMNS: Record<Quality, number> = { low: 72, mid: 110, high: 156, ultra: 156 };
const TICKS = [0, 0.13, 0.26, 0.4] as const;
/** Dalganın doğduğu yarıçap ve arkadan başlayıp çevreyi dolanma süresi */
const BIRTH = 1.9;
const ROUND = 0.2;
interface Swell { tall: number; far: number; peaks: number; rise: number; stay: number; fall: number; curl: number }
const SWELL: Record<HeldTier, Swell> = { 1: { tall: 2.1, far: 2.8, peaks: 5, rise: 0.24, stay: 0.1, fall: 0.6, curl: 1.05 }, 2: { tall: 5.2, far: 4.1, peaks: 6, rise: 0.36, stay: 0.34, fall: 0.95, curl: 0.95 } };
/** Gözün durduğu arka yay alçaktır: kahraman hep görünür; rad ve kalan boy */
const REAR = { from: 1.75, to: 2.6, left: 0.16 } as const;
/** Tam önde dalga bel verir: hedef iki tepenin arasından görünür */
const GATE = { from: 0.12, to: 0.55, left: 0.22 } as const;
/** Yerden bundan yüksekteyken dalga ayağın bu kadar altından kalkar, m */
const ALOFT = 1.6;
const HOVER = 1.3;

/** Yaprak dalgasını kahramanın çevresine kurar. */
const swell = (a: Act, tier: HeldTier): void => {
  const crest = a.take(`crest-leaves-${tier}`, () => new Crest('leaves', COLUMNS[a.ctx.quality])), s = SWELL[tier], { rng } = a, foot = a.origin, phase = rng.range(0, 1);
  const aloft = foot.y - a.ground(foot.x, foot.z) > ALOFT, floor = (x: number, z: number): number => (aloft ? foot.y - HOVER : a.ground(x, z));
  a.at(0, () => {
    crest.rise = s.rise; crest.stay = s.stay; crest.fall = s.fall; crest.far = s.far; crest.curl = s.curl; crest.speed = 3.4;
    crest.lay(floor, a.cast.seed, (share, o) => {
      const s0 = (share * 2 - 1) * Math.PI, c = Math.cos(s0), e = Math.sin(s0); o.ox = a.dir.x * c + a.right.x * e; o.oz = a.dir.z * c + a.right.z * e; o.x = foot.x + o.ox * BIRTH; o.z = foot.z + o.oz * BIRTH;
      const saw = (share * s.peaks + phase) % 1, peak = saw < 0.72 ? (saw / 0.72) ** 1.4 : 1 - ((saw - 0.72) / 0.28) ** 1.6; // bir yanı uzun, bir yanı dik tepe
      o.tall = s.tall * (0.5 + 0.5 * peak) * THREE.MathUtils.lerp(1, REAR.left, ramp(Math.abs(s0), REAR.from, REAR.to)) * THREE.MathUtils.lerp(GATE.left, 1, ramp(Math.abs(s0), GATE.from, GATE.to)); o.delay = 0.02 + ROUND * share; o.run = share * TAU * (BIRTH + s.far); o.curl = 1; o.sweep = 0.5 + 0.35 * peak;
    });
  });
};

const GUST = sashSpec({ face: -0.45, draw: 0.3, hold: 0.04, fade: 0.55, spin: 1.4, dry: 0.4 });
const GUSTS = 16;
const gale: Stage = (a) => {
  const belts = autumn(a), rings = groundPaint(a, 'mown', 9, '#f2c878', 0.45), glow = a.lamp('#ffb060'), release = loose(a, 'sword-wind', 2), { rng } = a, hit = a.num.impactAt, foot = a.origin, spot = new THREE.Vector3(); a.end = 5.2; swell(a, 2);
  a.at(0, () => {
    a.sound('sword_wind_cast', foot, 1, 0, 0.8); a.ctx.atmosphere.impulse(foot.x, foot.z, 8, -1.6, 0.16); rings.place(a.ctx.terrain, foot.x, foot.z, a.cast.seed);
    for (let i = 0; i < a.count(GUSTS); i++) {
      const k = i / GUSTS, r = rng.range(1.6, 3.2); GUST.center.copy(foot).setY(foot.y + rng.range(0.1, 0.6)); GUST.x.copy(a.dir); GUST.y.copy(a.right);
      belts.add(Object.assign(GUST, { r0: r, r1: r + rng.range(1.6, 3.2), from: rng.range(0, TAU), sweep: rng.range(1.6, 3.4), rise: rng.range(0.2, 2.4), width: rng.range(0.06, i % 4 ? 0.2 : 0.42), delay: 0.03 + k * 0.42, tone: rng.next(), heat: rng.range(0.3, 0.9), wobble: 0.12, floor: foot.y - 0.2, seed: rng.range(0, 9) }));
    }
    scatter(a, foot, { n: 150, out: [1.2, 3.4], high: 1.6, away: 5, round: 7, up: [1.5, 7], life: [1.2, 2.6], within: 0.35 });
  });
  TICKS.forEach((d, i) => a.at(hit + d, () => {
    const last = i === TICKS.length - 1, s = Math.atan2(a.dir.z, a.dir.x) - 1.1 + i * 0.75;
    if (!i) { a.sound('sword_wind_hit', foot, 1, 0, 0.85); a.impact(foot.clone()); a.ctx.cameraFx.punch(7, 0.5); } else a.mark({ kind: 'cut', x: foot.x + Math.cos(s) * 3.4, z: foot.z + Math.sin(s) * 3.4, radius: 2.1, strength: 0.85, angle: s + Math.PI / 2 });
    a.ctx.cameraFx.shake(0.14 + 0.05 * i, 0.4); if (last) { a.kick(a.dir, 0.018, 0.3); a.sound('sword_wind_hit', foot, 0.8, 0, 0.6); }
    a.ctx.atmosphere.impulse(foot.x, foot.z, 8 + i * 4, 1.5 + i * 0.3, 0.7); a.blast(foot, a.num.radius, 1 / TICKS.length, last ? a.num.push : 1); dustRing(a, foot, 16, 2 + i, 9);
  }));
  a.at(hit + 0.62, () => scatter(a, foot, { n: 130, out: [3.5, 7.5], high: 5, away: 2.4, round: 3.4, up: [0.5, 3.2], life: [1.8, 3.4], within: 0.5 })); // yaprak yağmuru
  return (t, dt) => {
    release(t, dt); rings.grow = ramp(t, 0.03, hit + 0.5); rings.glow = 0.3 * Math.exp(-Math.max(0, t - hit) * 2.5); rings.fade = 1 - ramp(t, 3.4, a.end);
    glow.position.copy(a.spot(2.2, 0, spot)); glow.position.y += 2.2; glow.intensity = 16 * ramp(t, 0.02, hit + 0.1) * (1 - ramp(t, 0.7, 1.4));
  };
};
const gust: Stage = (a): Frame => { const base = grand('sword-wind', 1, SWORD_WIND.stage)(a); swell(a, 1); return base; };

export const SWORD_WIND_HELD: Record<HeldTier, Stage> = { 1: gust, 2: gale };
