/** Tek Çizgi: ok gökteki girdaptan yüklenir, hedefe iner, ufka tek altın çizgi çeker; çizgi hedeften göğe sıçrar ve gök mor kuyruklu oklarla yanıt verir. */
import * as THREE from 'three';
import { arrowSpec, ArrowRain } from '../../../fx/brush/arrow-rain';
import { glintSpec } from '../../../fx/brush/glints';
import { LightTree, type LineShape } from '../../../fx/brush/light-tree';
import { Maelstrom } from '../../../fx/brush/maelstrom';
import { INK, sashSpec, Sashes } from '../../../fx/brush/sash';
import { BROODING, StormSky } from '../../../fx/brush/storm-sky';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, motes, part, ramp } from '../../kit';
import { across, aim } from '../bow';
import { burst, glints, golden, groundPaint, inky, violet } from '../brushes';
import { wings, type WingFrame } from '../wings';

/** Yayın kabzası, kahramana göre: öne, sağa, yukarı */
const GRIP = { ahead: 0.6, right: 0.55, up: 1.5 } as const;
/** Ok önce göğe bakar, bu anlar arasında hedefe iner, sn */
const LOWERS = { from: 0.46, to: 0.55 } as const;
/** Kanatlar hedefi örtmesin diye okla birlikte bu kadar döner */
const LIMBS_FOLLOW = 0.3;
/** Göğe bakışta sağa ve yukarı pay, yayın yana yatışı (rad) */
const SKYWARD = { right: 0.5, up: 0.85, roll: 0.75 } as const;
const HELD = { long: 4.2, width: 0.72 } as const;
/** Tutulan okun ucu kabzadan bu kadar ileride: kuyruk kahramanı örtmez */
const TIP_AHEAD = HELD.long * 1.02;
/** Girdabın kahramana göre yeri, m */
const EYE = { ahead: 27, right: 9, high: 11.5 } as const;
const SWIRL = { radius: 36, lift: 4 } as const;
/** Çizgi hedeften göğe bu sürede çıkar */
const LEAP = { delay: 0.05, lasts: 0.24 } as const;
/** Göğün yanıtı: vuruştan sonra başlama, süre; küçük ve büyük ok sayısı */
const REPLY = { starts: 0.34, lasts: 1.5, small: 130, big: 9 } as const;
const GLASS = { gap: 5, reach: 45 } as const;
const LINE_STANDS = 0.3;
const LIGHT = new THREE.Color(0.68, 0.52, 0.95);
const PUFF_VIOLET = new THREE.Color(0.62, 0.32, 1.15);
const PUFF_GOLD = new THREE.Color(1.9, 1.05, 0.5);
const UP = new THREE.Vector3(0, 1, 0);
const LOCAL: WingFrame = { grip: new THREE.Vector3(), flat: new THREE.Vector3(1, 0, 0), top: new THREE.Vector3(0, 1, 0), side: new THREE.Vector3(0, 0, 1) };

const COIL = sashSpec({ face: -0.3, dry: 0.35, wrap: true, wobble: 0.1 });
const HOOP = sashSpec({ face: 0.5, dry: 0.4, wobble: 0.08, draw: 0.08, hold: 0.05, fade: 0.5, spin: 1.6 });
const TRAIL = sashSpec({ face: 1, dry: 0.4, fade: 0.6 });
const BEAM: LineShape = { width: 1, end: 1, rough: 0.02, tone: 0 };
const SPARK = glintSpec({ ease: 0.25 });
const DART = arrowSpec({});
const NOCKED = arrowSpec({});
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const singleLine: Stage = (a) => {
  const swirl = a.take('maelstrom', () => new Maelstrom(SWIRL.radius, SWIRL.lift)), clouds = a.take('sky-brooding', () => new StormSky(BROODING)), rain = a.take('arrow-rain', () => new ArrowRain(220)), beam = a.take('light-tree', () => new LightTree()), limbs = golden(a, 'wings', 130), dark = a.take('sash-ink-wings', () => new Sashes(INK, 30));
  const sky = violet(a), gold = golden(a, 'near', 170), ink = inky(a), dust = motes(a), stars = glints(a), halo = groundPaint(a, 'star', 6, '#ffb03c', 1.6), glow = a.lamp('#ffc26a'), rim = a.lamp('#a77dff');
  const { rng, ctx } = a, hit = a.num.impactAt, shot = aim(a), flat = shot.way.clone().setY(shot.way.y * 0.12).normalize(), side = new THREE.Vector3(), top = new THREE.Vector3(), far = new THREE.Vector3(), eye = a.spot(EYE.ahead, EYE.right, new THREE.Vector3()), grip = a.spot(GRIP.ahead, GRIP.right, new THREE.Vector3()), foot = shot.to.clone();
  const lift = a.dir.clone().addScaledVector(a.right, SKYWARD.right).addScaledVector(UP, SKYWARD.up).normalize(), way = lift.clone(), basis = new THREE.Matrix4(), x = new THREE.Vector3(), y = new THREE.Vector3(); let nocked = 0; a.end = 4.6;
  across(flat, side, top); grip.y = a.origin.y + GRIP.up; eye.y = Math.max(eye.y, a.origin.y) + EYE.high; foot.y = a.ground(foot.x, foot.z);

  /** Oku saran mor kuşak, altın teli ve mürekkep kenarıyla */
  const coil = (from: THREE.Vector3, to: THREE.Vector3, r: number, turns: number, delay: number, hold: number): void => {
    COIL.y.subVectors(to, from); const high = COIL.y.length(); COIL.y.divideScalar(high); COIL.x.crossVectors(COIL.y, a.dir).normalize(); COIL.y.crossVectors(COIL.x, COIL.y).negate(); COIL.center.copy(from);
    for (let k = 0; k < turns; k++) {
      const o = { r0: r * rng.range(0.55, 0.8), r1: r * rng.range(1, 1.5), from: rng.range(0, TAU), sweep: rng.range(3.6, 5.6), rise: high * rng.range(0.25, 0.5), delay: delay + k * 0.05, draw: 0.2, hold, fade: 0.45, spin: 2.4, seed: rng.range(0, 9) }; COIL.center.copy(from).addScaledVector(p[3].subVectors(to, from), (k / turns) * 0.7);
      ink.add(Object.assign(COIL, o, { width: r * 0.24, tone: 0, heat: 0.2 })); sky.add(Object.assign(COIL, { width: r * 0.22, tone: -0.4, heat: -0.35 })); gold.add(Object.assign(COIL, { r1: o.r1 * 0.93, width: r * 0.05, tone: 0.8, heat: 0.8 }));
    }
  };
  const sparkle = (n: number, at: THREE.Vector3, wide: number, up: number, size: number): void => { for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), v = rng.range(0.2, 1) * wide; SPARK.at.copy(at).addScaledVector(UP, 0.2); SPARK.velocity.set(Math.cos(s) * v, rng.range(0.2, up), Math.sin(s) * v); stars.add(Object.assign(SPARK, { size: rng.range(0.4, 1) * size, tall: rng.range(1.2, 2.4), life: rng.range(0.4, 1.3), delay: 0 })); } };
  /** Mor-altın çiçek: dik altın ışınlar, yana yatan mor yapraklar, boyalı toz */
  const bloom = (at: THREE.Vector3, k: number): void => {
    burst(a, ink, at, { n: 4 * k, long: [1.4 * k, 2.8 * k], width: [0.1 * k, 0.2 * k], up: [0.1, 0.5], twist: 0.35, heat: 0 }); burst(a, sky, at, { n: 7 * k, long: [1.2 * k, 3 * k], width: [0.12 * k, 0.32 * k], up: [0.08, 0.6], twist: 0.4, tone: -0.25, heat: 0, fade: 0.55 }); burst(a, gold, at, { n: 13 * k, long: [0.9 * k, 3.2 * k], width: [0.05 * k, 0.17 * k], up: [0.25, 0.98], twist: 0.12, tone: 0.8, heat: 0.7, fade: 0.45 });
    SPARK.at.copy(at).addScaledVector(UP, 0.5 * k); SPARK.velocity.set(0, 0, 0); for (let i = 0; i < 2; i++) stars.add(Object.assign(SPARK, { size: (1.25 - 0.55 * i) * k, tall: 1.9 - i, roll: i * 0.7, life: 0.3, delay: 0 })); SPARK.roll = 0;
    const m = MOTE.steam; m.alpha = 0.5; m.drag = 2; m.gravity = -0.2; for (let i = 0; i < a.count(16 * k); i++) { const s = rng.range(0, TAU), v = rng.range(2, 6) * k; m.roll = s; m.size = rng.range(0.4, 0.8) * k; m.endSize = m.size * 2.4; m.color.lerpColors(PUFF_VIOLET, PUFF_GOLD, rng.next() ** 2); dust.fling(m, at.x, at.y + 0.25, at.z, Math.cos(s) * v, rng.range(0.3, 1.8), Math.sin(s) * v, rng.range(0.6, 1.15), 0); }
    sparkle(12 * k, at, 5 * k, 5 * k, 0.16);
  };
  const fall = (to: THREE.Vector3, long: number, width: number, delay: number, flight: number): void => { DART.to.copy(to); DART.from.set(eye.x + (to.x - eye.x) * 0.55 + rng.range(-3, 3), eye.y + rng.range(0, 2.5), eye.z + (to.z - eye.z) * 0.55 + rng.range(-3, 3)); rain.add(Object.assign(DART, { long, width, delay, flight, hang: 0.12, stuck: 0.16, tone: rng.range(0.55, 1), seed: rng.range(0, 9) })); };

  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_storm_cast', a.origin, 1, 0.1); ctx.cameraFx.punch(4, hit); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -1.2, hit);
    swirl.place(eye, a.cast.seed); clouds.open(p[0].subVectors(eye, a.origin).normalize(), a.cast.seed); halo.place(ctx.terrain, foot.x, foot.z, a.cast.seed); wings(a, limbs, dark, LOCAL, hit - 0.1, 1.15, 0.45);
    NOCKED.from.copy(grip).addScaledVector(lift, TIP_AHEAD); NOCKED.to.copy(NOCKED.from).add(lift); nocked = rain.add(Object.assign(NOCKED, HELD, { hang: hit, flight: 0.05, stuck: 0, tone: 0.75, seed: 2 }));
    p[0].copy(grip).addScaledVector(lift, 0.5); p[1].copy(grip).addScaledVector(lift, HELD.long); coil(p[0], p[1], 0.95, 3, 0.04, 0.12);
    for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), r = rng.range(0.8, 2); SPARK.at.copy(grip).addScaledVector(side, Math.cos(s) * r).addScaledVector(top, Math.sin(s) * r); SPARK.velocity.subVectors(grip, SPARK.at).multiplyScalar(2.6); stars.add(Object.assign(SPARK, { size: rng.range(0.04, 0.12), life: 0.35, delay: rng.range(0, 0.2) })); }
    for (let i = 0; i < 4; i++) { p[0].copy(eye); p[3].copy(grip).addScaledVector(lift, HELD.long); for (const k of [1, 2] as const) p[k].lerpVectors(eye, p[3], k / 3).addScaledVector(a.right, rng.range(-3, 3)).addScaledVector(UP, rng.range(-1, 2)); (i % 2 ? gold : sky).curve(Object.assign(TRAIL, { width: i % 2 ? 0.08 : 0.2, tone: i % 2 ? 0.8 : -0.2, heat: 0.4, delay: 0.1 + i * 0.03, draw: 0.2, hold: 0.02, fade: 0.25, seed: rng.range(0, 9) }), ...p); } // gökten oka inen ışık
  });
  a.at(hit - 0.2, () => ctx.audio.duck(0.9, 0.24));
  a.at(hit, () => {
    const reach = a.reach(shot.from, flat, a.num.range); far.copy(shot.from).addScaledVector(flat, reach); a.sound('bow_storm_hit', shot.to); a.sound('thunder_far', far, 0.6, 0.45);
    beam.begin(); for (let i = 0; i < 7; i++) { p[0].copy(grip); p[1].copy(far); beam.line(p[0], p[1], Object.assign(BEAM, { width: i ? 0.07 : 0.3, end: i ? 0.8 : 2.4, rough: i ? 0.004 + i * 0.0016 : 0.0008, tone: i % 2, from: 0, to: 0.6 }), rng); } beam.commit();
    DART.from.copy(grip); DART.to.copy(far); rain.add(Object.assign(DART, { long: 9, width: 2, flight: reach / 420, stuck: 0, tone: 0.1, seed: 5 })); // çizgiyi çeken ok
    for (let d = 2.4, i = 0; d < Math.min(reach, 70); d = d * 1.32 + 0.6, i++) for (let k = 0; k < 3; k++) { const r = (0.65 + d * 0.035) * rng.range(0.85, 1.25); HOOP.center.copy(grip).addScaledVector(p[3].subVectors(far, grip), d / reach); HOOP.x.copy(side); HOOP.y.copy(top); (k === 2 ? gold : k ? ink : sky).add(Object.assign(HOOP, { r0: r * 0.8, r1: r, from: rng.range(0, TAU), sweep: rng.range(2.4, 4.6), rise: rng.range(0.4, 1.4), width: (0.05 + d * 0.006) * (k === 2 ? 0.6 : 1.7), delay: i * 0.012 + k * 0.02, tone: k === 2 ? 0.8 : -0.25, heat: k === 2 ? 0.7 : 0, seed: rng.range(0, 9) })); }
    burst(a, gold, a.origin, { n: 16, long: [1, 2.8], width: [0.03, 0.1], up: [0.08, 0.5], twist: 0.3, tone: 0.8, heat: 0.4, fade: 0.5 });
    bloom(foot, 1.8); for (let i = 0; i < a.count(50); i++) { const d = Math.min(reach, 50) * rng.next(); p[0].copy(shot.from).addScaledVector(flat, d); SPARK.at.copy(p[0]); SPARK.velocity.set(side.x * rng.range(-2, 2), rng.range(-0.5, 1.6), side.z * rng.range(-2, 2)); stars.add(Object.assign(SPARK, { size: rng.range(0.05, 0.16), life: rng.range(0.3, 1), delay: rng.range(0, 0.15) })); }
    ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.35); ctx.cameraFx.punch(-5, 0.3); ctx.cameraFx.shake(0.4, 0.22); a.impact(shot.to);
    for (let d = 3; d < Math.min(reach, GLASS.reach); d += GLASS.gap) { p[0].copy(shot.from).addScaledVector(flat, d); ctx.atmosphere.impulse(p[0].x, p[0].z, 5, 1.2, 0.5); if (p[0].y - a.ground(p[0].x, p[0].z) < 2) { a.mark({ kind: 'glass', x: p[0].x, z: p[0].z, radius: 0.55, strength: 0.7 }); a.mark({ kind: 'cut', x: p[0].x, z: p[0].z, radius: 2.7, strength: 0.7, angle: Math.atan2(flat.z, flat.x) }); } }
    a.along(shot.from, far, a.num.radius, (u) => a.hurt(u, 1, flat.x, flat.z));
    DART.from.copy(foot); DART.to.copy(eye); rain.add(Object.assign(DART, { long: 8.5, width: 2.1, delay: LEAP.delay, flight: LEAP.lasts, hang: 0, stuck: 0.12, tone: 0.1, seed: 7 })); coil(foot, eye, 1.7, 4, LEAP.delay, 0.25); // çizgi göğe sıçrar
    for (let i = 0; i < 5; i++) { p[0].copy(foot); p[3].copy(eye); for (const k of [1, 2] as const) p[k].lerpVectors(foot, eye, k / 3).addScaledVector(a.right, i ? rng.range(-0.8, 0.8) : 0); (i % 2 ? sky : gold).curve(Object.assign(TRAIL, { width: i ? 0.14 : 0.5, tone: i % 2 ? -0.2 : 0.8, heat: i ? 0.2 : 0.9, delay: LEAP.delay, draw: LEAP.lasts, hold: 0.05, seed: rng.range(0, 9) }), ...p); }
  });
  a.at(hit + REPLY.starts - 0.12, () => {
    a.sound('thunder_far', eye, 0.5); ctx.atmosphere.impulse(foot.x, foot.z, 24, 1.2, 1.4);
    for (let i = 0; i < a.count(REPLY.small); i++) fall(a.spot(rng.range(9, 48), rng.range(-14, 30), p[0]), rng.range(2.6, 4.6), rng.range(0.34, 0.62), REPLY.lasts * rng.next(), rng.range(0.5, 0.8));
  });
  for (let i = 0; i < REPLY.big; i++) {
    const s = i * 2.39996 + 0.6, r = 3.5 + 9 * Math.sqrt((i + 0.5) / REPLY.big), at = a.spot(Math.sin(s) * r + 5, Math.cos(s) * r * 1.35 + 2, new THREE.Vector3(), foot), lands = hit + REPLY.starts + 0.3 + (i / REPLY.big) * REPLY.lasts, flight = 0.38;
    a.at(lands - flight - 0.12, () => fall(at, rng.range(5.5, 7.5), rng.range(1, 1.35), 0, flight));
    a.at(lands, () => { a.sound('staff_hit', at, 0.4); ctx.cameraFx.shake(0.16, 0.14); ctx.atmosphere.impulse(at.x, at.z, 6, 1.4, 0.6); bloom(at, 1.5); });
  }
  return (t) => {
    const age = t - hit, calm = 1 - ramp(age, 2.1, 3.6), world = ramp(t, 0.02, 0.34) * calm, beat = age < 0 ? 0 : Math.exp(-age * 7), answer = age < 0 ? 0 : Math.exp(-Math.abs(age - LEAP.delay - LEAP.lasts) * 7);
    const low = ramp(t, LOWERS.from, LOWERS.to); way.lerpVectors(lift, flat, low * LIMBS_FOLLOW).normalize(); x.crossVectors(way, UP).normalize(); y.crossVectors(x, way); const c = Math.cos(SKYWARD.roll), e = Math.sin(SKYWARD.roll); p[0].copy(y).multiplyScalar(c).addScaledVector(x, -e); p[1].copy(x).multiplyScalar(c).addScaledVector(y, e); basis.makeBasis(way, p[0], p[1]);
    for (const part_ of [limbs, dark]) { part_.object.position.copy(grip); part_.object.quaternion.setFromRotationMatrix(basis); }
    limbs.fade = dark.fade = 1 - ramp(age, 0, 0.22);
    if (age < 0) { way.lerpVectors(lift, flat, low).normalize(); NOCKED.from.copy(grip).addScaledVector(way, TIP_AHEAD); NOCKED.to.copy(NOCKED.from).add(way); rain.aim(nocked, Object.assign(NOCKED, { hang: hit, flight: 0.05 }), t / hit); }
    swirl.grow = ramp(t, -0.2, 0.75); swirl.eye = 0.3 + 0.25 * ramp(t, 0.1, hit) + 0.4 * answer; swirl.fade = ramp(t, 0, 0.25) * calm; swirl.heat = 0.12 * ramp(t, 0.1, hit) + 0.6 * answer;
    clouds.grow = 0.1 + ramp(t, -0.1, 0.6); clouds.fade = ramp(t, 0, 0.25) * calm; clouds.pulse = 0.2 * world + 0.8 * beat + 0.7 * answer;
    beam.reveal = part(age, -0.02, 0.05); beam.power = 0.75 + 0.5 * beat; beam.wide = 1.2 - 0.9 * ramp(age, 0.08, 0.6); beam.fade = 1 - ramp(age, LINE_STANDS, 0.7);
    halo.grow = 0.8 * part(age, 0, 0.18); halo.glow = age < 0 ? 0 : 1.2 * Math.exp(-age * 0.9); halo.fade = 1 - ramp(age, 2.6, a.end - hit);
    a.dim(0.8 * world); a.tint(LIGHT, world);
    glow.position.copy(age < 0 ? grip : foot).addScaledVector(UP, age < 0 ? 0.5 : 2.2); glow.intensity = age < 0 ? 16 * ramp(t, 0.05, hit) : 170 * beat + 26 * calm; rim.position.copy(a.origin).addScaledVector(a.dir, 2.2).addScaledVector(UP, 3); rim.intensity = 14 * world * (1 + 2 * beat + answer);
  };
};
export const BOW_STORM = spell('bow-storm', SPELLS['bow-storm'], { tr: 'Tek Çizgi', en: 'Single Line' }, singleLine);
