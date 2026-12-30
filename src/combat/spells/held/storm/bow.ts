/** Gök Dikişi: ok toprağı ufka dek yarar, ardındaki örülü yıldırım ipliği yarığın iki yakasını dev kemerlerle diker; iplik gerilince kemerler ufuktan geriye tek tek iner. */
import * as THREE from 'three';
import type { Quality } from '../../../../contracts';
import { arrowSpec, ArrowRain } from '../../../../fx/brush/arrow-rain';
import { glintSpec } from '../../../../fx/brush/glints';
import { sashSpec } from '../../../../fx/brush/sash';
import { BROODING, StormSky } from '../../../../fx/brush/storm-sky';
import type { Act, Frame, Stage } from '../../../act';
import type { HeldTier } from '../../../balance';
import { MOTE, TAU, debris, motes, part, ramp } from '../../../kit';
import { aim, across } from '../../bow';
import { burst, glints, golden, violet } from '../../brushes';
import { BOW_STORM } from '../../storm/bow';
import { grand } from '../grand';
import { loose } from '../loose';
import { STRAW } from '../waves';
import { Stitch, type Arc } from './stitch';

/** Kemer sayısı; ilkinin uzaklığı, aralığın büyümesi; ilkinde ve 100 m ötesinde boy ve yarım en, ipliğin kalınlığı, yarığın yarım eni, m */
interface Seam { arcs: number; first: number; step: number; grow: number; tall: readonly [number, number]; half: readonly [number, number]; width: number; gash: number }
const SEAM: Record<HeldTier, Seam> = { 1: { arcs: 6, first: 4.5, step: 3, grow: 1.12, tall: [1.5, 6], half: [1.6, 5], width: 0.13, gash: 0.6 }, 2: { arcs: 12, first: 5, step: 3.6, grow: 1.22, tall: [4.8, 20], half: [4.8, 13], width: 0.32, gash: 2.1 } };
const STRANDS: Record<Quality, number> = { low: 2, mid: 3, high: 4, ultra: 4 };
/** Kemerin doğuşu: ilki yavaş, sonrakiler hızlanır; ipliğin gerilişi ve kemerlerin inişi vuruştan sonra, sn */
const LACE = { slow: 0.17, quick: 0.05, draw: 0.2 } as const;
const PULL = { starts: 1.4, gap: 0.042 } as const;
/** Yarığın ilerleyişi, m/sn; oku tutan elin yeri, m */
const RUN = 190;
const GRIP = { ahead: 0.6, right: 0.55, up: 1.5 } as const;
/** Uçan okun boyu; kuyruğu elden önde başlar ki göze girmesin, m */
const FLETCH = 9;
const BELOW = 2.6;
/** Dikişin yolu yerden bu yükseklikte aranır, m */
const OVER = 2.2;
const EARTH = new THREE.Color('#5d4636');
const LIGHT = new THREE.Color(0.68, 0.52, 0.95);
const UP = new THREE.Vector3(0, 1, 0);

const NEEDLE = arrowSpec({});
const SPARK = glintSpec({ ease: 0.2 });
const WHIP = sashSpec({ face: 1, draw: 0.1, hold: 0.05, fade: 0.5, dry: 0.4, wobble: 0.15 });
const ARC: Arc = { left: new THREE.Vector3(), right: new THREE.Vector3(), tall: 0, born: 0, falls: 0, width: 0 };
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

interface Foot { at: THREE.Vector3; d: number; half: number; tall: number; born: number; falls: number }
interface Course { from: THREE.Vector3; way: THREE.Vector3; side: THREE.Vector3; reach: number; to: THREE.Vector3; feet: Foot[]; floor: (d: number, side: number, out: THREE.Vector3) => THREE.Vector3; stitch: Stitch }
/** Okun yolunu, kemerlerin yerini ve anını kurar; dikiş `open` anında döşenir. */
const course = (a: Act, tier: HeldTier, open: number): Course => {
  const s = SEAM[tier], shot = aim(a), way = shot.way.clone().setY(shot.way.y * 0.12).normalize(), side = new THREE.Vector3(), reach = a.reach(shot.from, way, a.num.range), stitch = a.take(`stitch-${tier}`, () => new Stitch(s.arcs + 1, STRANDS[a.ctx.quality])), feet: Foot[] = []; across(way, side, p[0]); let born = 0.05;
  const floor = (d: number, out: number, v: THREE.Vector3): THREE.Vector3 => { v.copy(shot.from).addScaledVector(way, d).addScaledVector(side, out); v.y = Math.max(a.ground(v.x, v.z), v.y - BELOW); return v; };
  const clear = (d: number, step: number): boolean => { floor(d, 0, p[1]).y += OVER; floor(d + step, 0, p[2]).y += OVER; const far = p[2].distanceTo(p[1]); return a.reach(p[1], p[2].sub(p[1]).divideScalar(far), far) > far - 0.5; }; // dikiş tümseği aşar, duvarda durur
  for (let i = 0, d = s.first, step = s.step; i < s.arcs && (i < 2 || clear(d - step, step)); i++, d += step, step *= s.grow) {
    const k = i / (s.arcs - 1), far = (d - s.first) / 100; feet.push({ at: floor(d, 0, new THREE.Vector3()), d, half: THREE.MathUtils.lerp(s.half[0], s.half[1], far) * a.rng.range(0.94, 1.1), tall: THREE.MathUtils.lerp(s.tall[0], s.tall[1], far) * a.rng.range(0.94, 1.1), born, falls: PULL.starts + (s.arcs - 1 - i) * PULL.gap }); born += THREE.MathUtils.lerp(LACE.slow, LACE.quick, k);
  }
  a.at(open, () => {
    stitch.begin(p[0].copy(way).setY(0).normalize(), LACE.draw, PULL.starts, a.cast.seed); const last = feet[feet.length - 1]!.d + 6;
    feet.forEach((f, i) => { const flip = i % 2 ? -1 : 1; floor(f.d - f.half * 0.12, -f.half * flip, ARC.left).y -= 0.25; floor(f.d + f.half * 0.12, f.half * flip, ARC.right).y -= 0.25; stitch.arc(Object.assign(ARC, { tall: f.tall, born: f.born, falls: f.falls, width: s.width * (1 + f.d * 0.028) }), a.rng); });
    stitch.lay((share, o) => { const d = 1.6 + (last - 1.6) * share ** 1.5, v = floor(d, 0, p[1]), low = v.y - a.ground(v.x, v.z); o.x = v.x; o.y = v.y + 0.07; o.z = v.z; o.sx = side.x; o.sz = side.z; o.half = low > 0.6 ? 0 : s.gash * (1 + d * 0.02) * (0.75 + 0.3 * Math.sin(d * 0.7)) * ramp(d, 1.6, 4) * (1 - ramp(share, 0.9, 1)); o.opens = d / RUN; o.shuts = PULL.starts + (1 - share) * s.arcs * PULL.gap; o.run = d; });
  });
  return { from: shot.from, to: shot.to, way, side, reach, feet, floor, stitch };
};
const settle = (s: Stitch, age: number, last: number): void => { s.cool = ramp(age, last + 0.1, last + 0.9); s.fade = 1 - ramp(age, last + 0.5, last + 1.5); s.power = 0.95 + 0.35 * Math.exp(-Math.abs(age - PULL.starts) * 9); };

const sewn: Stage = (a) => {
  const { rng, ctx } = a, hit = a.num.impactAt, lane = course(a, 2, hit), { from, to, way, side, reach, feet, floor, stitch } = lane, clouds = a.take('sky-brooding', () => new StormSky(BROODING)), rain = a.take('arrow-rain', () => new ArrowRain(220)), gold = golden(a, 'near', 170), sky = violet(a), dust = motes(a), stars = glints(a), chunks = debris(a), glow = a.lamp('#ffc26a'), rim = a.lamp('#a06cff'), release = loose(a, 'bow-storm', 2), grip = a.spot(GRIP.ahead, GRIP.right, new THREE.Vector3()), at = new THREE.Vector3(), last = feet[0]!.falls; let nocked = 0, run = 3; grip.y = a.origin.y + GRIP.up; a.end = hit + last + 2;
  const sparkle = (n: number, v: THREE.Vector3, wide: number, up: number, size: number): void => { for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = rng.range(0.2, 1) * wide; SPARK.at.copy(v).addScaledVector(UP, 0.2); SPARK.velocity.set(Math.cos(s) * r, rng.range(0.2, up), Math.sin(s) * r); stars.add(Object.assign(SPARK, { size: rng.range(0.4, 1) * size, tall: rng.range(1, 2), life: rng.range(0.4, 1.3), delay: 0 })); } };
  const splash = (v: THREE.Vector3, k: number, n: number): void => { burst(a, gold, v, { n: n * 2, long: [0.7 * k, 2.4 * k], width: [0.05 * k, 0.14 * k], up: [0.3, 0.98], twist: 0.15, tone: 0.8, heat: 0.7, fade: 0.4 }); burst(a, sky, v, { n, long: [0.9 * k, 2.2 * k], width: [0.1 * k, 0.22 * k], up: [0.1, 0.5], twist: 0.4, tone: -0.25, heat: 0, fade: 0.5 }); };
  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_storm_cast', a.origin, 1, 0.1, 0.85); ctx.cameraFx.punch(4, hit); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -1.4, hit); clouds.open(p[0].copy(way).addScaledVector(UP, 0.45).normalize(), a.cast.seed);
    NEEDLE.from.copy(grip).addScaledVector(way, 4); NEEDLE.to.copy(NEEDLE.from).add(way); nocked = rain.add(Object.assign(NEEDLE, { long: 4.2, width: 0.62, delay: 0, hang: hit, flight: 0.05, stuck: 0, tone: 0.4, seed: 2 }));
    for (let i = 0; i < 10; i++) { const s = rng.range(0, TAU), r = rng.range(1.2, 2.6); p[0].copy(grip).addScaledVector(side, Math.cos(s) * r).addScaledVector(UP, Math.sin(s) * r * 0.7 + 0.4).addScaledVector(way, -0.6); p[3].copy(grip).addScaledVector(way, rng.range(0.6, 3.4)); p[1].copy(p[0]).addScaledVector(way, 1.2).addScaledVector(side, -Math.sin(s) * 0.7); p[2].copy(p[3]).addScaledVector(side, Math.cos(s) * 0.35).addScaledVector(UP, Math.sin(s) * 0.35); (i % 2 ? gold : sky).curve(Object.assign(WHIP, { width: rng.range(0.05, 0.16), delay: rng.range(0, 0.25), draw: 0.2, tone: i % 2 ? 0.7 : -0.2, heat: 0.4, seed: rng.range(0, 9) }), ...p); } // ışık ipliğe sarılır
  });
  a.at(hit - 0.16, () => ctx.audio.duck(0.85, 0.2));
  a.at(hit, () => { // iğne geçer, toprak yarılır
    a.sound('bow_storm_hit', to); a.sound('bow_loose', a.origin, 0.8, 0, 0.8); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.3); ctx.cameraFx.punch(-5, 0.3); ctx.cameraFx.shake(0.45, 0.3); a.kick(way, -0.02, 0.3); a.impact(to);
    p[3].copy(from).addScaledVector(way, reach); NEEDLE.from.copy(grip).addScaledVector(way, FLETCH); NEEDLE.to.copy(p[3]); rain.add(Object.assign(NEEDLE, { long: FLETCH, width: 1.9, hang: 0, flight: reach / 300, stuck: 0, tone: 0.1, seed: 5 })); a.along(from, p[3], a.num.radius, (u) => a.hurt(u, 1, way.x, way.z));
    floor(to.distanceTo(from), 0, at); splash(at, 1.7, 9); sparkle(20, at, 6, 5, 0.2);
    for (let i = 0; i < a.count(34); i++) { const d = rng.range(2, 30), s = i % 2 ? 1 : -1, v = rng.range(2, 6); floor(d, s * 0.8, at); chunks.throw(ctx.terrain, at.x, at.y + 0.2, at.z, side.x * s * v, rng.range(3, 8), side.z * s * v, rng.range(0.08, 0.26), EARTH, rng); }
    for (let i = 0; i < a.count(90); i++) { const d = 1.5 + 45 * rng.next() ** 1.6, s = i % 2 ? 1 : -1, v = rng.range(2, 8), m = i % 3 ? STRAW : MOTE.dust; floor(d, s * 0.9, at); m.roll = rng.range(0, TAU); dust.fling(m, at.x, at.y + 0.3, at.z, side.x * s * v + way.x * 3, rng.range(2, 8), side.z * s * v + way.z * 3, rng.range(0.9, 2.2), d / RUN); }
  });
  for (const [i, f] of feet.entries()) {
    const flip = i % 2 ? -1 : 1;
    a.at(hit + f.born + LACE.draw * 0.9, () => { floor(f.d + f.half * 0.12, f.half * flip, at); splash(at, 0.8 + f.d * 0.025, 3); if (i < 6) { a.sound('staff_hit', at, 0.5 - i * 0.05, 0, 0.9 + i * 0.09); ctx.cameraFx.shake(0.14, 0.1); a.mark({ kind: 'scorch', x: at.x, z: at.z, radius: 1.2, strength: 0.7 }); } });
    a.at(hit + f.falls + 0.14, () => { // kemer iner, yaka kapanır
      splash(f.at, 1.1 + f.d * 0.03, 5); sparkle(6, f.at, f.half, 5 + f.d * 0.06, 0.16 + f.d * 0.004); if (i > 5) return; a.sound('staff_hit', f.at, 0.6, 0, 1.25 - i * 0.07); a.kick(way, -0.006, 0.12); ctx.cameraFx.shake(0.2 + 0.05 * (5 - i), 0.2); ctx.atmosphere.impulse(f.at.x, f.at.z, 9, 2.4, 0.9);
      for (let n = 0; n < a.count(12); n++) { const s = rng.range(-1, 1); floor(f.d + rng.range(-1.5, 1.5), s, at); STRAW.roll = rng.range(0, TAU); dust.fling(STRAW, at.x, at.y + 0.3, at.z, side.x * s * 6, rng.range(3, 8), side.z * s * 6, rng.range(1, 2.2), 0); }
    });
  }
  a.at(hit + PULL.starts - 0.2, () => { ctx.audio.duck(0.7, 0.2); ctx.cameraFx.punch(5, 0.35); a.sound('bow_draw', a.origin, 0.9, 0, 0.7); });
  a.at(hit + PULL.starts, () => { ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.22); a.sound('thunder_far', to, 0.8); a.kick(way, -0.02, 0.4); });
  a.at(hit + last + 0.14, () => { a.sound('staff_storm_hit', to, 0.8, 0, 1.1); ctx.cameraFx.shake(0.5, 0.35); ctx.atmosphere.impulse(to.x, to.z, 22, 2.2, 1.3); });
  return (t, dt) => {
    release(t, dt); const age = t - hit, calm = 1 - ramp(age, last + 0.3, last + 1.7), world = ramp(t, 0, hit * 0.8) * calm, beat = age < 0 ? 0 : Math.exp(-age * 6), snap = Math.exp(-Math.abs(age - last - 0.1) * 7);
    if (age < 0) { NEEDLE.from.copy(grip).addScaledVector(way, 4.3 - 0.9 * ramp(t, 0, hit)); NEEDLE.to.copy(NEEDLE.from).add(way); rain.aim(nocked, Object.assign(NEEDLE, { long: 4.2, width: 0.62, hang: hit, flight: 0.05 }), t / hit); } else settle(stitch, age, last);
    for (; run < Math.min(feet[feet.length - 1]!.d, 70) && run <= age * RUN; run += 5) { floor(run, 0, at); ctx.atmosphere.impulse(at.x, at.z, 7, 2.4, 1.2); if (at.y - a.ground(at.x, at.z) < 0.6) { a.mark({ kind: 'cut', x: at.x, z: at.z, radius: 3.4, strength: 0.9, angle: Math.atan2(way.z, way.x) }); a.mark({ kind: 'scorch', x: at.x, z: at.z, radius: 1.6, strength: 0.6 }); } }
    clouds.grow = 0.1 + ramp(t, 0, hit + 0.3); clouds.fade = world; clouds.pulse = 0.15 * world + 0.8 * beat + 0.6 * snap; a.dim(0.66 * world); a.tint(LIGHT, world);
    glow.position.copy(age < 0 ? grip : to).addScaledVector(UP, age < 0 ? 0.5 : 2.4); glow.intensity = age < 0 ? 16 * ramp(t, 0, hit) : (150 * beat + 60 * part(age, 0, 0.3) + 120 * snap) * calm; rim.position.copy(a.origin).addScaledVector(way, 3).addScaledVector(UP, 3.4); rim.intensity = 18 * world * (1 + beat + 2 * snap);
  };
};
const tacked: Stage = (a): Frame => { const base = grand('bow-storm', 1, BOW_STORM.stage)(a), { stitch, feet } = course(a, 1, a.num.impactAt); return (t, dt) => { base(t, dt); settle(stitch, t - a.num.impactAt, feet[0]!.falls); }; };

export const BOW_STORM_HELD: Record<HeldTier, Stage> = { 1: tacked, 2: sewn };
