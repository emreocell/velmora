/** Atlı hamleler: kılıç yolu iki yandan biçer, asa atın önünde büyü dalgası sürer, yay dörtnalda yelpaze atar. */
import * as THREE from 'three';
import type { Combatant } from '../../contracts';
import { heroIn } from '../../core/combat';
import type { Act, Stage } from '../act';
import { MOTE, arrow, motes, part } from '../kit';
import { drip, embers, puff, spire } from './flourish';
import { PIERCE_SPEED, beam, hoop, light, line, type Line } from './charged-bow';
import { cut } from './charged-sword';
import { orb } from './orb';
import { toneOf } from './palette';
import { ribbonSpec, ribbons } from './ribbon';
import { UP, nick, paint } from './strike';

const p = new THREE.Vector3(), q = new THREE.Vector3(), way = new THREE.Vector3(), riders: Combatant[] = [], foes: Combatant[] = [];

/** Sahneyi dörtnaldaki binicinin yanında tutar: yeri, yönü ve hızı. `ahead` kadar ileriye yazılır, çünkü boya yerinde kalır, at koşar. */
const follow = (a: Act, ahead: number): { speed: number; update(dt: number): void } => {
  const last = a.origin.clone(), rider = (): Combatant | undefined => heroIn(a.ctx.combat.query(a.origin, 6, 'player', riders)), lift = a.origin.y - (rider()?.position.y ?? a.origin.y);
  let was = false;
  const it = {
    speed: 0,
    update(dt: number): void {
      const hero = rider(); if (!hero || dt <= 0) return;
      way.subVectors(hero.position, last).setY(0); last.copy(hero.position);
      if (was) it.speed += (way.length() / dt - it.speed) * Math.min(1, 12 * dt); was = true;
      if (it.speed > 3 && way.lengthSq() > 1e-6) { a.dir.lerp(way.normalize(), Math.min(1, 8 * dt)).normalize(); a.right.set(-a.dir.z, 0, a.dir.x); }
      a.origin.copy(hero.position).addScaledVector(a.dir, it.speed * ahead); a.origin.y += lift;
    },
  };
  return it;
};

// --- Kılıç: yolu biçer ---

/** Biçişler arası süre (sn), sayısı, düzlemin iki yana yatıklığı ve boyunun payı */
const REAP = { every: 0.17, cuts: 4, slant: 0.42, size: 0.92, ahead: 0.08, layers: 1.4 } as const;

export const reap: Stage = (a) => {
  const belts = ribbons(a), paints = paint(a), dust = motes(a), tone = toneOf(a), glow = a.lamp(tone.lamp), ride = follow(a, REAP.ahead), met = new Set<Combatant>(), { num, rng } = a, last = num.impactAt + REAP.every * (REAP.cuts - 1); a.end = last + 1.6;
  let swung = 0, flash = -1;
  const swing = (t: number): void => {
    const hand = swung % 2 ? -1 : 1; swung++; flash = t; cut(a, belts, num.radius, REAP.slant * hand, REAP.size, REAP.layers);
    a.sound('sword_swing', a.origin, 0.9, 0, 0.72 + swung * 0.07); way.copy(a.right).multiplyScalar(-hand).addScaledVector(a.dir, 0.4).normalize(); const edge = way.clone(); let hits = 0;
    for (let i = 0; i < 7; i++) { // biçilen ot ve kıvılcım yolun iki yanına savrulur
      const off = rng.range(1.4, num.radius) * (i % 2 ? 1 : -1); a.spot(rng.range(-0.6, 2.4), off, p); embers(a, dust, tone, p, 4, 5, 0.8); drip(a, dust, p.setY(p.y + 1), edge, 3, 5);
      for (let k = 0; k < a.count(4); k++) { MOTE.straw.roll = i + k; MOTE.straw.size = rng.range(0.16, 0.36); dust.fling(MOTE.straw, p.x, p.y - 0.8, p.z, a.right.x * Math.sign(off) * rng.range(2, 6) + a.dir.x * ride.speed * 0.4, rng.range(1.5, 4.5), a.right.z * Math.sign(off) * rng.range(2, 6) + a.dir.z * ride.speed * 0.4, rng.range(0.5, 1.1)); }
    }
    MOTE.straw.size = 0.4; a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, num.radius + 1.2, 1.8, 0.7);
    for (const team of ['enemy', 'neutral'] as const) for (const u of a.ctx.combat.query(a.origin, num.radius, team, foes).slice()) { if (met.has(u)) continue; met.add(u); hits++; nick(a, paints, u, edge, 1.5); q.subVectors(u.position, a.origin); a.hurt(u, 1, q.x + a.dir.x * 2, q.z + a.dir.z * 2); }
    if (hits) { a.sound('sword_hit', a.origin, 1, 0, 0.75); a.kick(edge, 0.018, 0.28); a.ctx.cameraFx.shake(0.18, 0.18); }
    a.spot(1.5, 0, p); if (swung === 1) a.impact(p, { kind: 'cut', x: p.x, z: p.z, radius: 1.6, strength: 0.4, angle: Math.atan2(a.right.z, a.right.x) });
  };
  return (t, dt) => {
    ride.update(dt); while (swung < REAP.cuts && t >= num.impactAt + swung * REAP.every) swing(t);
    glow.position.copy(a.origin).addScaledVector(a.dir, 1.2); glow.position.y += 1.2; glow.intensity = flash < 0 ? 0 : 30 * Math.exp(-(t - flash) * 7);
  };
};

// --- Asa: atın önünde yürüyen dalga ---

/** Dalganın atın önünde doğduğu yer, aldığı yol ve süresi; tepenin iki kemer aralığı (m), boyu */
const CREST = { from: 2.6, far: 24, seconds: 0.95, gap: 1.15, tall: 2.5, wide: 4.4, bow: 1.5 } as const;
const ARCH = ribbonSpec({ draw: 0.07, fade: 0.3, belly: 0.5 });
/** Kemerin katları: mürekkep kenarlı gövde, ak tepe, içte kalan ince tel */
const ARCHES = [{ size: 1, width: 1.5, heat: 0.75, ink: 0.75, hold: 0.07 }, { size: 0.94, width: 0.6, heat: 2.1, ink: 0, hold: 0.05 }, { size: 0.66, width: 0.5, heat: 0.4, ink: 0.3, hold: 0.1 }] as const;

export const crest: Stage = (a) => {
  const belts = ribbons(a), dust = motes(a), tone = toneOf(a), glow = a.lamp(tone.lamp), spark = orb(a, 'star'), ride = follow(a, 0), met = new Set<Combatant>(), { num, rng } = a, front = new THREE.Vector3(), was = new THREE.Vector3(), ahead = new THREE.Vector3(), sideways = new THREE.Vector3();
  a.end = num.impactAt + CREST.seconds + 1.4; let laid = -1, run = 0;
  const arch = (swell: number): void => {
    for (const { size, ...look } of ARCHES) {
      ARCH.center.copy(front).addScaledVector(ahead, (size - 1) * 2); ARCH.center.y -= 0.2; ARCH.x.copy(sideways); ARCH.y.copy(UP).addScaledVector(ahead, 0.55).normalize();
      belts.add(Object.assign(ARCH, look, { r0: CREST.wide * size * swell, r1: CREST.wide * size * swell, from: 0.12, sweep: Math.PI - 0.24, rise: rng.range(-0.3, 0.3), width: look.width * swell }));
    }
    for (let i = 0; i < 6; i++) { // yerden kopan ışık dilleri dalganın eteğini kapatır
      const off = (i - 2.5) / 2.5 + rng.range(-0.12, 0.12); p.copy(front).addScaledVector(sideways, off * CREST.wide * swell); p.y = a.ground(p.x, p.z); q.copy(sideways).multiplyScalar(Math.sign(off) * 0.5).addScaledVector(ahead, 1).normalize();
      spire(a, belts, p, q, { tall: CREST.tall * swell * rng.range(0.4, 0.8), lean: rng.range(0.4, 1.1), wide: 0.3, heat: 0.8, ink: 0.5 }); embers(a, dust, tone, p, 3, 6, 0.9);
    }
    puff(a, dust, front, 4, CREST.wide * 0.5, 3); a.ctx.atmosphere.impulse(front.x, front.z, CREST.wide + 1.4, 2, 0.8);
  };
  a.at(0, () => a.sound('fly_boost', a.origin, 0.6, 0, 1.2));
  a.at(num.impactAt, () => { ahead.copy(a.dir); sideways.copy(a.right); a.spot(CREST.from, 0, front); was.copy(front); a.sound('sword_wind_cast', front, 0.9, 0, 0.75); a.impact(front); a.ctx.cameraFx.punch(3, 0.3); a.kick(ahead, 0.012, 0.3); run = Math.max(CREST.far, ride.speed * CREST.seconds * 1.35 + 10); });
  return (t, dt) => {
    ride.update(dt); const age = part(t, num.impactAt, num.impactAt + CREST.seconds); if (t < num.impactAt) return;
    const gone = 1 - (1 - age) ** 1.5, swell = Math.min(1, 0.55 + age * 2.2) * (1 - 0.45 * Math.max(0, age - 0.6) / 0.4); a.spot(CREST.from, 0, p, a.cast.origin);
    if (age < 1) {
      front.copy(p).addScaledVector(ahead, run * gone); front.y = a.ground(front.x, front.z);
      while (laid * CREST.gap < run * gone) { laid++; arch(swell); }
      if (front.distanceToSquared(was) > 0.04) { q.copy(front).setY(front.y + 1); was.y += 1; a.along(was.clone(), q.clone(), CREST.wide * swell, (u) => { if (met.has(u)) return; met.add(u); a.hurt(u, 1, ahead.x, ahead.z); a.sound('sword_wind_hit', u.position, 0.8, 0, 0.9); embers(a, dust, tone, u.position, 16, 7); if (met.size === 1) a.ctx.cameraFx.shake(0.2, 0.2); }); was.copy(front); }
    }
    const lit = 1 - age; glow.position.copy(front).setY(front.y + 1.6); glow.intensity = 40 * lit; if (lit > 0) spark.show(q.copy(front).setY(front.y + CREST.wide * swell * 0.86), 1.6 * lit, lit, { spin: t * 4, pull: 0.4 });
  };
};

// --- Yay: yelpaze ---

/** Ok sayısı ve yelpazenin yarım açısı, rad; okların görünür kaldığı süre, sn */
const FAN = { arrows: 5, half: 0.36, stays: 2.4, trail: 26, width: 0.5 } as const;

export const fan: Stage = (a) => {
  const paints = light(a), middle = line(a), { num } = a, glow = a.lamp(paints.tone.lamp), met = new Set<Combatant>();
  const flights = Array.from({ length: FAN.arrows }, (_, i) => {
    const turn = (i / (FAN.arrows - 1) - 0.5) * 2 * FAN.half, l: Line = i === (FAN.arrows - 1) / 2 ? middle : spread(a, middle, turn); return { l, shaft: arrow(a) };
  });
  a.end = middle.lands + FAN.stays;
  a.at(0, () => {
    a.sound('bow_loose', a.origin, 1, 0, 0.8); a.sound('bow_loose', a.origin, 0.6, 0.03, 1.05); a.sound('sword_swing', a.origin, 0.5, 0.02, 1.5); embers(a, paints.dust, paints.tone, middle.from, 26, 6, 0.6);
    for (const { l, shaft } of flights) { shaft.tint('#ffe2a3'); beam(a, paints, l, Math.min(l.length, FAN.trail), FAN.width, 0.07); hoop(a, paints, l, p.copy(l.from).addScaledVector(l.way, 2.2), 0.45); }
  });
  a.at(num.impactAt, () => {
    a.impact(p.copy(middle.end)); a.kick(middle.way, 0.02, 0.26); for (const { shaft } of flights) shaft.object.visible = true;
    for (const { l } of flights) a.along(l.from, l.end, num.radius, (u, at) => { p.copy(l.from).addScaledVector(l.way, at); hoop(a, paints, l, p, 0.9); embers(a, paints.dust, paints.tone, p, 14, 6, 0.7); drip(a, paints.dust, p, l.way, 5, 8); a.sound('bow_hit', p, 0.8, 0, 0.85 + met.size * 0.06); if (met.has(u)) return; met.add(u); a.hurt(u, 1, l.way.x, l.way.z); });
    if (met.size) a.ctx.cameraFx.shake(0.18, 0.18);
  });
  for (const { l, shaft } of flights) a.at(l.lands, () => { if (l.gone) shaft.object.visible = false; else { a.sound('step_wood', l.end, 0.4, 0, 1.15); embers(a, paints.dust, paints.tone, l.end, 8, 4); puff(a, paints.dust, l.end, 3, 0.1, 2); } });
  return (t) => {
    glow.position.copy(middle.from).addScaledVector(middle.way, 1.5); glow.intensity = 24 * Math.exp(-t * 8);
    for (const { l, shaft } of flights) { shaft.aim(p.lerpVectors(l.from, l.end, part(t, num.impactAt, l.lands)), l.way); shaft.heat = t < l.lands ? 0.6 : 0.6 * Math.exp(-(t - l.lands) * 6); }
  };
};
/** Yelpazenin bir oku: ortadakinin yönü düşeyin çevresinde döner. */
const spread = (a: Act, { from, way: to, top }: Line, turn: number): Line => {
  const way = to.clone().applyAxisAngle(UP, turn), most = a.num.range, far = a.reach(from, way, most), end = from.clone().addScaledVector(way, far), lands = a.num.impactAt + far / PIERCE_SPEED;
  return { from, way, side: new THREE.Vector3().crossVectors(way, top).normalize(), top, end, heart: end, length: far, unit: false, gone: far >= most, lands, meets: lands };
};
