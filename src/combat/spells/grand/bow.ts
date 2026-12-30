/** Yıldız Delen (yay): ok alacakaranlığı deler, delikten gece açılır; yıldızlar ışıktan bir okçuya bağlanır, oklar gökte asılı bekler, sonra hepsi iner. */
import * as THREE from 'three';
import { arrowSpec, ArrowRain } from '../../../fx/brush/arrow-rain';
import { glintSpec } from '../../../fx/brush/glints';
import { InkBeast } from '../../../fx/brush/ink-beast';
import { Night, type NightLook } from '../../../fx/brush/night';
import { sashSpec, type Sashes } from '../../../fx/brush/sash';
import { spell, type Stage } from '../../act';
import { SEALS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp } from '../../kit';
import { airAround, amber, burst, glints, golden, groundPaint, inky } from '../brushes';
import { ARCHER_FILL, ARCHER_LINES, ARCHER_STARS, bent } from './star-archer';

const LEAVES = 0.62;
/** Okun geceyi açtığı yer: hedefin ötesi ve yüksekliği, m */
const PIERCE = { beyond: 40, high: 34, climb: 0.45 } as const;
/** Okçunun dört parça hâlinde bağlandığı anlar, sn */
const OPENS = [1.12, 1.38, 1.66, 1.98] as const;
const BINDS = 0.55;
const TWINKLE = 2.7;
const HUSH = 3.3;
const DIVE = 0.24;
/** Okçu: kahramandan ileri, sağa, çizime göre boy; yanıp dağılma süresi */
const ARCHER = { ahead: 25, right: -12.5, size: 1, burns: 2 } as const;
/** Asılı oklar hedefe hep aynı eğimle iner: sağa, yukarı, ileri */
const SLANT = { right: -0.42, up: 0.74, ahead: 0.5 } as const;
/** Oklar bu aralıkta, en çok bu kadar sonra düşer */
const RAIN = { small: 110, far: 90, big: 9, starts: 0.12, lasts: 1.75, reach: 9 } as const;
const SOUND_LEAD = 1.7;
const DUSK: NightLook = { zenith: '#0b0a3a', low: '#40266e', haze: '#e0683a', shade: '#33205e', cloud: '#84507e', lit: '#ff9c5c', cover: 1, wisps: 0.3 };
const LIGHT = new THREE.Color(1, 0.72, 0.66);
const EARTH = new THREE.Color('#6b4c36');
const POPPY = new THREE.Color(0.95, 0.1, 0.05);
const CORNFLOWER = new THREE.Color(0.2, 0.25, 0.95);
const PUFF_GOLD = new THREE.Color(2.4, 1.25, 0.42);
const PUFF_DUSK = new THREE.Color(0.62, 0.36, 0.6);
const UP = new THREE.Vector3(0, 1, 0);

const LIMB = sashSpec({ draw: 0.2, fade: 0.4, wobble: 0.04, dry: 0.3 });
const RIBBON = sashSpec({ face: 0.1, dry: 0.4, wobble: 0.12, draw: 0.6, hold: 0.5, fade: 0.8, spin: 0.5 });
const DRIFT = sashSpec({ flow: 1, hold: -0.1, dry: 0.45, heat: 0.6, wobble: 0.15 });
const TRAIL = sashSpec({ draw: DIVE, hold: 0.04, fade: 0.5, dry: 0.35 });
const SPARK = glintSpec({ ease: 0.25 });
const DART = arrowSpec({});
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
/** Yayın üst kolunun kıvrımları: öne, yukarı */
const LIMBS = [[0.42, -0.05, 0.85, 0.75, 0.55, 1.5, -0.35, 1.95], [0.34, 0.1, 0.66, 0.85, 0.3, 1.3, -0.2, 1.65], [-0.1, 1.8, -0.5, 1.95, -0.75, 2.2, -0.7, 2.6], [0.56, 0.4, 0.95, 0.8, 0.95, 1.35, 0.6, 1.95], [0.3, 1.5, 0.2, 1.8, 0.05, 2.1, -0.15, 2.45]] as const;

const starPiercer: Stage = (a) => {
  const night = a.take('night-dusk', () => new Night(DUSK)), archer = a.take('star-archer', () => new InkBeast(ARCHER_LINES, ARCHER_FILL, true)), rain = a.take('arrow-rain', () => new ArrowRain(220)), gold = golden(a, 'near', 170), flows = golden(a, 'rings', 90, 72), lick = amber(a), ink = inky(a), stars = glints(a), dust = motes(a), rocks = debris(a), halo = groundPaint(a, 'halo', 12, '#ffb040', 1.4), glow = a.lamp('#ffc070'), rim = a.lamp('#ffa050');
  const { rng, ctx } = a, hit = a.num.impactAt, hub = a.target.clone(); a.end = 9.5; hub.y = a.ground(hub.x, hub.z);
  const stand = a.spot(ARCHER.ahead, ARCHER.right, new THREE.Vector3()), eye = a.spot(-5, 0, new THREE.Vector3()), plane = new THREE.Vector3(), grip = a.spot(0.35, 0.55, new THREE.Vector3()), high = new THREE.Vector3(), slant = new THREE.Vector3(), bow = a.right.clone().multiplyScalar(0.85).addScaledVector(a.dir, 0.5); stand.y = a.origin.y; grip.y = a.origin.y + 1.35;
  eye.sub(stand); plane.set(eye.z, 0, -eye.x).normalize(); high.copy(hub).addScaledVector(a.dir, PIERCE.beyond).setY(hub.y + PIERCE.high); slant.copy(a.right).multiplyScalar(SLANT.right).addScaledVector(UP, SLANT.up).addScaledVector(a.dir, SLANT.ahead).normalize();
  const sheet = (x: number, y: number, out: THREE.Vector3): THREE.Vector3 => { const [right, up] = bent(x, y); return out.copy(stand).addScaledVector(plane, right * ARCHER.size).setY(stand.y + up * ARCHER.size); };
  const tip = sheet(1200, 130, new THREE.Vector3());

  const sparkle = (n: number, at: THREE.Vector3, wide: number, up: number): void => { for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = wide * Math.sqrt(rng.next()); SPARK.at.set(at.x + Math.cos(s) * r, at.y + rng.range(0.2, 2.5), at.z + Math.sin(s) * r); SPARK.velocity.set(Math.cos(s) * rng.range(0, 2), rng.range(0.3, up), Math.sin(s) * rng.range(0, 2)); stars.add(Object.assign(SPARK, { size: rng.range(0.06, 0.24), tall: rng.range(1.2, 1.9), life: rng.range(0.6, 1.8), delay: rng.range(0, 0.4) })); } };
  const petals = (n: number, wide: number, speed: number, up: number): void => { const m = MOTE.leaf; for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = wide * Math.sqrt(rng.next()), v = speed * rng.range(0.4, 1); m.color.copy(i % 4 ? POPPY : CORNFLOWER); m.size = rng.range(0.1, 0.24); m.endSize = m.size; m.roll = s; dust.fling(m, hub.x + Math.cos(s) * r, hub.y + rng.range(0.2, 3), hub.z + Math.sin(s) * r, Math.cos(s) * v, rng.range(0.4, up), Math.sin(s) * v, rng.range(2, 4), rng.range(0, 0.4)); } };
  const wheat = (n: number, from: number, until: number): void => { // başak hizasında hedefe akan ışık
    for (let i = 0; i < a.count(n); i++) { const x = rng.range(-13, 9), z = rng.range(6, 24), l = rng.range(3.5, 7.5); a.spot(z, x, p[0]).y += 0.4; a.spot(z + rng.range(-0.8, 0.8), x + l * 0.33, p[1]).y += 0.9; a.spot(z + rng.range(-0.8, 0.8), x + l * 0.7, p[2]).y += 0.7; a.spot(z, x + l, p[3]).y += rng.range(0.9, 2.2); flows.curve(Object.assign(DRIFT, { width: rng.range(0.05, 0.17), delay: rng.range(from, until), draw: rng.range(0.4, 0.7), fade: rng.range(0.4, 0.8), seed: rng.range(0, 9), tone: rng.next() }), ...p); }
  };
  const puffs = (n: number, at: THREE.Vector3, speed: readonly [number, number], size: readonly [number, number], lift: number): void => {
    const m = MOTE.steam; m.alpha = 0.6; m.drag = 1.9; m.gravity = -0.25;
    for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), v = rng.range(...speed); m.roll = s; m.size = rng.range(...size); m.endSize = m.size * rng.range(2.2, 3.2); m.color.lerpColors(PUFF_DUSK, PUFF_GOLD, rng.next() ** 1.6); dust.fling(m, at.x + Math.cos(s), at.y + 0.3, at.z + Math.sin(s), Math.cos(s) * v, rng.range(0.3, lift), Math.sin(s) * v, rng.range(1.1, 2.4), rng.range(0, 0.15)); }
  };
  const bent2 = (into: Sashes, c: readonly number[], side: number, width: number, tone: number, heat: number): void => { // yayın bir kolu
    p.forEach((q, i) => q.copy(grip).addScaledVector(bow, c[i * 2]! + rng.range(-0.06, 0.06)).addScaledVector(UP, (c[i * 2 + 1]! + rng.range(-0.08, 0.08)) * side * (side > 0 ? 1 : 0.68))); into.curve(Object.assign(LIMB, { width, tone, heat, delay: rng.range(0, 0.1), hold: LEAVES + 0.5, seed: rng.range(0, 9) }), ...p);
  };
  const dart = (to: THREE.Vector3, back: number, long: number, width: number, delay: number, lands: number): void => { DART.to.copy(to); DART.from.copy(to).addScaledVector(slant, back); const flight = back / rng.range(34, 44); rain.add(Object.assign(DART, { long, width, delay, flight, hang: Math.max(0.05, lands - flight - delay), stuck: 0.14, seed: rng.range(0, 9), tone: 0 })); };

  a.at(0, () => {
    night.open(p[0].subVectors(high, a.origin).normalize(), a.cast.seed); archer.place(stand, a.dir, ARCHER.size, a.cast.seed); halo.place(ctx.terrain, hub.x, hub.z, a.cast.seed);
    a.sound('bow_draw'); a.sound('seal_chalk', a.origin, 0.6); a.sound('grand_bow', hub, 1, hit - SOUND_LEAD); ctx.cameraFx.punch(7, hit); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 10, -1.4, LEAVES);
    for (const side of [1, -1]) LIMBS.forEach((c, i) => { bent2(ink, c, side, 0.2, 0, 0); bent2(gold, c, side, i ? 0.1 : 0.17, 0.4, 0.6); bent2(gold, c, side, 0.05, 1.2, 1.1); });
    DART.from.copy(grip).addScaledVector(a.dir, 1.6).addScaledVector(UP, 0.8); DART.to.copy(high); rain.add(Object.assign(DART, { hang: LEAVES, flight: PIERCE.climb, long: 2, width: 0.42, seed: 3 }));
    for (let i = 0; i < a.count(6); i++) { // bir kuşak beş ayrı kıldır: aynı yolu izler, uçlarda açılır
      const r = rng.range(1, 1.7), from = rng.range(0, TAU), sweep = rng.range(1.9, 3.3), rise = rng.range(0.6, 2), delay = 0.1 + i * 0.5; RIBBON.center.copy(a.origin).addScaledVector(a.dir, 0.7).setY(a.origin.y + rng.range(0.2, 1.3)); RIBBON.x.copy(a.right); RIBBON.y.copy(a.dir).addScaledVector(UP, rng.range(0.1, 0.6)).normalize();
      for (let k = 0; k < 5; k++) flows.add(Object.assign(RIBBON, { r0: r * (1 + k * 0.03), r1: r * (1.1 + k * rng.range(0.06, 0.13)), from: from + rng.range(-0.3, 0.3), sweep: sweep * rng.range(0.65, 1.1), rise: rise + k * 0.07, width: k ? rng.range(0.015, 0.045) : 0.07, delay: delay + k * 0.05, tone: rng.range(-0.3, 1), heat: 0.1, seed: rng.range(0, 9) }));
    }
    for (let i = 0; i < a.count(30); i++) { const s = rng.range(0, TAU), r = rng.range(1, 2.6); SPARK.at.copy(grip).addScaledVector(bow, Math.cos(s) * r).addScaledVector(UP, Math.sin(s) * r); SPARK.velocity.subVectors(grip, SPARK.at).multiplyScalar(1.4); stars.add(Object.assign(SPARK, { size: rng.range(0.05, 0.14), life: 0.6, delay: rng.range(0, 0.25) })); }
    airAround(a, gold, 16, 3, 0.5); wheat(34, 0.3, hit); petals(50, 11, 0.4, 1);
  });
  a.at(LEAVES, () => {
    a.sound('bow_loose'); a.sound('bow_wind_cast', a.origin, 0.8); ctx.cameraFx.shake(0.3, 0.25); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 16, 2, 0.9);
    for (let i = 0; i < 5; i++) { p[0].copy(grip); p[3].copy(high); p[1].lerpVectors(grip, high, 0.3).addScaledVector(a.right, rng.range(-1, 1)); p[2].lerpVectors(grip, high, 0.6).addScaledVector(a.right, rng.range(-1.6, 1.6)); gold.curve(Object.assign(TRAIL, { width: i ? 0.12 : 0.3, tone: 0.7, heat: i ? 0.3 : 0.9, draw: PIERCE.climb, fade: 0.7 + i * 0.1, delay: i * 0.02, seed: rng.range(0, 9) }), ...p); }
    for (let i = 0; i < a.count(40); i++) { const s = rng.range(0, TAU), v = rng.range(2, 8); MOTE.straw.roll = s; dust.fling(MOTE.straw, a.origin.x + Math.cos(s), a.origin.y + 0.3, a.origin.z + Math.sin(s), Math.cos(s) * v, rng.range(0.5, 4), Math.sin(s) * v, rng.range(0.9, 2)); }
  });
  OPENS.forEach((t, i) => a.at(t, () => {
    a.sound('thunder_far', high, 0.35 + i * 0.12); a.sound('bow_wind_hit', high, 0.5); ctx.cameraFx.shake(0.12 + i * 0.05, 0.3);
    ARCHER_STARS.forEach(([x, y, size], n) => { if (n % OPENS.length !== i) return; sheet(x, y, SPARK.at).addScaledVector(a.dir, -0.5); SPARK.velocity.set(0, 0, 0); for (let k = 0; k < 2; k++) stars.add(Object.assign(SPARK, { size: size * (k ? 0.45 : 1), tall: 1.3, life: hit + 0.7 - t, delay: rng.range(0, 0.2), roll: k * 0.78, ease: 0.08 })); }); SPARK.roll = 0; SPARK.ease = 0.25;
  }));
  a.at(OPENS[2], () => { // oklar gökte tek tek yanar ve bekler
    const lands = (k: number): number => hit + RAIN.starts + RAIN.lasts * k - OPENS[2];
    for (let i = 0; i < a.count(RAIN.small); i++) { const s = rng.range(0, TAU), r = RAIN.reach * Math.sqrt(rng.next()), k = rng.next(); a.spot(Math.sin(s) * r + 2, Math.cos(s) * r * 1.25, p[0], hub); dart(p[0], rng.range(12, 27), rng.range(1.3, 2.7), rng.range(0.26, 0.5), rng.range(0, 1.6), lands(k)); SPARK.at.copy(p[0]).setY(p[0].y + 0.4); SPARK.velocity.set(0, rng.range(0, 2), 0); if (i % 2) stars.add(Object.assign(SPARK, { size: rng.range(0.35, 0.8), tall: 1.5, life: 0.4, delay: lands(k) })); }
    for (let i = 0; i < a.count(RAIN.far); i++) dart(a.spot(rng.range(14, 34), rng.range(-8, 30), p[0], hub), rng.range(16, 40), rng.range(2, 3.6), rng.range(0.4, 0.7), rng.range(0, 1.8), lands(rng.next())); // ufka kadar süren yağmur
  });
  for (let i = 0; i < RAIN.big; i++) {
    const k = (i + 0.5) / RAIN.big, s = i * 2.39996 + 1, r = RAIN.reach * 0.85 * Math.sqrt(k), at = a.spot(Math.sin(s) * r + 1, Math.cos(s) * r * 1.3, new THREE.Vector3(), hub), lands = hit + RAIN.starts + RAIN.lasts * k;
    a.at(OPENS[3] + i * 0.07, () => dart(at, 15 + (i % 3) * 4, rng.range(4.4, 6.4), rng.range(1.1, 1.6), 0, lands - OPENS[3] - i * 0.07));
    a.at(lands, () => { a.sound('staff_hit', at, 0.45); ctx.cameraFx.shake(0.22, 0.16); ctx.atmosphere.impulse(at.x, at.z, 7, 1.4, 0.6); burst(a, lick, at, { n: 10, long: [1, 3.6], width: [0.1, 0.34], up: [0.15, 0.95], twist: 0.3, heat: 1 }); SPARK.at.copy(at).setY(at.y + 0.8); SPARK.velocity.set(0, 0, 0); stars.add(Object.assign(SPARK, { size: 1.5, tall: 1.6, life: 0.35, delay: 0 })); puffs(5, at, [1, 5], [0.5, 0.9], 2); sparkle(6, at, 1.4, 4); });
  }
  a.at(TWINKLE, () => { a.sound('seal_close', high, 0.7); SPARK.at.copy(tip); SPARK.velocity.set(0, 0, 0); for (let k = 0; k < 3; k++) stars.add(Object.assign(SPARK, { size: 3 - k * 0.7, tall: 1.4, life: hit - TWINKLE, delay: 0, roll: k * 0.5, ease: 0.45 })); });
  a.at(HUSH, () => { ctx.audio.duck(0.95, hit - HUSH); a.sound('storm_hush', hub); ctx.atmosphere.impulse(hub.x, hub.z, 20, -1.2, hit - HUSH); });
  a.at(hit - DIVE, () => {
    DART.from.copy(tip); DART.to.copy(hub); rain.add(Object.assign(DART, { hang: 0, flight: DIVE, long: 11, width: 3, stuck: 0.3, seed: 1.3, delay: 0 }));
    for (let i = 0; i < 9; i++) { const s = i * 2.39996, r = i ? rng.range(0.3, 1.2) : 0; p[0].copy(tip); p[3].copy(hub); for (const k of [1, 2] as const) p[k].lerpVectors(tip, hub, k / 3).addScaledVector(a.right, Math.cos(s + k) * r).addScaledVector(UP, Math.sin(s + k) * r); (i % 3 === 2 ? ink : gold).curve(Object.assign(TRAIL, { width: i ? rng.range(0.1, 0.35) : 0.8, tone: 0.8, heat: i ? 0.2 : 0.9, delay: i * 0.008, fade: rng.range(0.35, 0.7), seed: rng.range(0, 9) }), ...p); }
  });
  a.at(hit, () => {
    a.sound('bow_storm_hit', hub); a.sound('bolt_strike', hub, 0.8); a.sound('thunder_far', hub, 0.7, 0.35); ctx.cameraFx.shake(1, 0.8); ctx.cameraFx.punch(-9, 0.5); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.28); ctx.atmosphere.impulse(hub.x, hub.z, 36, 3, 1.4);
    a.impact(hub, { kind: 'crater', x: hub.x, z: hub.z, radius: 4, strength: 1 }, { kind: 'scorch', x: hub.x, z: hub.z, radius: 6, strength: 0.8 }); a.blast(hub);
    burst(a, ink, hub, { n: 14, long: [2.5, 6], width: [0.2, 0.5], up: [0.1, 0.7], twist: 0.4, heat: 0 }); burst(a, lick, hub, { n: 64, long: [2, 8.5], width: [0.1, 0.42], up: [0.08, 1], twist: 0.14, tone: 0.9, heat: 0.35, fade: 0.6 }); puffs(46, hub, [4, 14], [0.8, 1.6], 3.5); sparkle(70, hub, 6, 9); petals(80, 5, 8, 7); wheat(40, 0, 2.2);
    for (let i = 0; i < a.count(36); i++) { const s = rng.range(0, TAU), v = rng.range(3, 11); rocks.throw(ctx.terrain, hub.x + Math.cos(s), hub.y + 0.4, hub.z + Math.sin(s), Math.cos(s) * v, rng.range(5, 13), Math.sin(s) * v, rng.range(0.06, 0.26), EARTH, rng); }
  });
  a.at(hit + 0.5, () => { // okçu yıldızlara çözülür
    for (let i = 0; i < a.count(80); i++) { const [ax, ay, , , , , dx, dy] = ARCHER_LINES[Math.floor(rng.next() * ARCHER_LINES.length)]!, k = rng.next(); SPARK.at.copy(stand).addScaledVector(plane, THREE.MathUtils.lerp(ax, dx, k)); SPARK.at.y += THREE.MathUtils.lerp(ay, dy, k); SPARK.velocity.set(rng.range(-0.5, 0.5), -rng.range(0.3, 1.6), rng.range(-0.5, 0.5)); stars.add(Object.assign(SPARK, { size: rng.range(0.1, 0.36), tall: 1.5, life: rng.range(1.2, 3.2), delay: rng.range(0, 1.3) })); }
  });
  return (t) => {
    const age = t - hit, world = ramp(t, LEAVES, LEAVES + 0.9) * (1 - ramp(age, 2.6, 4.4)), blaze = age < 0 ? 0 : Math.exp(-age * 5), hail = age < 0 ? 0 : 1 - ramp(age, RAIN.lasts, RAIN.lasts + 0.6);
    night.grow = 0.04 + ramp(t, LEAVES + PIERCE.climb * 0.6, LEAVES + 1.5); night.fade = ramp(t, LEAVES + 0.2, LEAVES + 0.4) * (1 - ramp(age, 2.6, 4.4)); night.pulse = 0.6 * Math.exp(-Math.abs(t - TWINKLE) * 5) + 0.7 * blaze;
    let bound = 0; for (const o of OPENS) bound += part(t, o, o + BINDS) / OPENS.length;
    archer.grow = bound; archer.gone = part(age, 0.15, ARCHER.burns); archer.tint.setScalar(1 + 0.25 * Math.exp(-Math.abs(t - TWINKLE) * 5));
    halo.grow = 0.35 * ramp(t, TWINKLE, hit) + 0.3 * part(age, 0, 0.3); halo.glow = 0.3 * ramp(t, TWINKLE, hit) + 0.35 * hail; halo.fade = 1 - ramp(age, 1.4, 3.4);
    a.dim(0.55 * world + 0.15 * ramp(t, HUSH, hit - DIVE) * (age < 0 ? 1 : blaze)); a.tint(LIGHT, world);
    glow.position.copy(age < 0 && t < LEAVES + 0.4 ? grip : hub); glow.position.y += t < LEAVES + 0.4 ? 0.4 : 3.5; glow.intensity = t < LEAVES + 0.4 ? 14 * ramp(t, 0.1, LEAVES) : age < 0 ? 10 * bound : 190 * blaze + 60 * hail; rim.position.copy(a.origin).addScaledVector(a.dir, 2.4).setY(a.origin.y + 3); rim.intensity = 16 * world * (1 + hail);
  };
};
export const BOW_SEAL = spell('bow-seal', SEALS['bow-seal'], { tr: 'Yıldız Delen', en: 'Star Piercer' }, starPiercer);
