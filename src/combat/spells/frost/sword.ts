/** Kırağı Adımı: buz yolu bırakarak atılır, adım biterken önünde soldan sağa kabaran dev buz dalgası donup kalır, sonra çatlayıp dağılır. */
import * as THREE from 'three';
import { sailSpec } from '../../../fx/arcane/sails';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, motes, part, ramp, shock } from '../../kit';
import { brushes, orbitStroke, petals, sails, sigil, skate } from '../arcane-kit';
import { iceTall, isGiant, shackle } from './shackle';

const STEP_STARTS = 0.05;
const STEP_SECONDS = 0.13;
const FRONT_DEPTH = 7;
/** Dalganın sırtı soldan sağa: ileri ve yan (m), boy, en, kanca. Sağdaki yakındır, dalga oyuncunun üstüne kabarır. */
const CREST = [
  { fwd: 9.6, side: -11.4, high: 1.4, width: 1.6, hook: 1.2 }, { fwd: 9.3, side: -9.6, high: 2.1, width: 2.1, hook: 1.25 }, { fwd: 9, side: -7.4, high: 3, width: 2.8, hook: 1.2 }, { fwd: 8.7, side: -4.8, high: 4.1, width: 3.5, hook: 1.2 },
  { fwd: 8.4, side: -1.6, high: 5.4, width: 4.3, hook: 1.2 }, { fwd: 8.1, side: 1.9, high: 6.3, width: 4.8, hook: 1.25 }, { fwd: 7.9, side: 5.6, high: 5.4, width: 4.4, hook: 1.3 }, { fwd: 7.7, side: 8.8, high: 4, width: 3.6, hook: 1.4 },
] as const;
const SURF = 15;
const SHATTER = 1.55;
/** Vurulanın buzun içinde kaldığı süre, sn */
const CASED = 0.9;
const SPIKE = sailSpec({ grow: 0.12 });
const CREST_SAIL = sailSpec({ grow: 0.3, fade: 0.55 });
const SPRAY = new THREE.Color('#cfe8f6');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

const frostStep: Stage = (a) => {
  const wave = sails(a), lotus = petals(a, 'ice'), brush = brushes(a, 'ice'), dust = motes(a), seal = sigil(a, 'ice', 6), ring = shock(a, 9, '#6fb4f0', '#5f7ba6'), glow = a.lamp('#7fd0ff'), { rng } = a, hit = a.num.impactAt, chest = a.origin.clone().setY(a.origin.y + 0.9);
  const free = a.reach(chest, a.dir, a.num.range + 0.6 + FRONT_DEPTH), len = Math.max(1.5, Math.min(free, a.num.range + 0.6) - 0.6), room = THREE.MathUtils.clamp((free - len) / FRONT_DEPTH, 0.35, 1), finish = a.spot(len, 0, new THREE.Vector3()), blade = finish.clone(); a.end = 5; blade.y += 0.3;
  const spike = (at: THREE.Vector3, along: THREE.Vector3, high: number, delay: number): void => { // yere yatık, dışa uzanan diken
    SPIKE.root.copy(at).setY(at.y - 0.12); SPIKE.along.copy(along); wave.add(Object.assign(SPIKE, { high, width: high * rng.range(0.4, 0.7), hook: rng.range(0.7, 1.6), belly: rng.range(-0.15, 0.15), lean: rng.range(-0.3, 0.3), delay, stay: rng.range(1, 1.9), fade: 0.5 }));
  };
  a.at(0, () => {
    a.sound('sword_frost_cast'); a.sound('dash'); seal.place(a.ctx.terrain, finish.x, finish.z, a.cast.seed); ring.place(a.ctx.terrain, finish, a.cast.seed);
    for (let i = 0; i < a.count(9); i++) { const s = rng.range(-1.1, 1.1); skate(a, brush, a.spot(len * 0.3, s * 0.6, p), a.spot(len - 0.6, s, q), 0.12 + 0.13 * i, s * 1.6, { width: rng.range(0.1, 0.32), delay: STEP_STARTS + i * 0.008, draw: 0.13, hold: 0.02, fade: 0.3 }); } // adımın ardında kalan ak vuruşlar
  });
  a.at(STEP_STARTS, () => {
    const n = a.count(46);
    for (let i = 0; i < n; i++) {
      const s = (i + rng.next()) / n, side = (i % 2 ? 1 : -1) * rng.range(0.5, 1.5); a.spot(s * len, side, p); spike(p, q.copy(a.right).multiplyScalar(Math.sign(side)).addScaledVector(a.dir, rng.range(0.4, 1.6)).normalize(), rng.range(0.3, 0.7) + 0.7 * s * rng.next(), STEP_SECONDS * s + rng.range(0, 0.07));
      MOTE.flake.size = rng.range(0.04, 0.12); dust.fling(MOTE.flake, p.x, p.y + 0.2, p.z, a.dir.x * 2 + rng.range(-1, 1), rng.range(0.8, 2.6), a.dir.z * 2 + rng.range(-1, 1), rng.range(0.8, 2), STEP_SECONDS * s);
    }
  });
  a.at(hit, () => {
    a.sound('sword_frost_hit', finish); a.ctx.cameraFx.punch(4, 0.25); a.ctx.cameraFx.shake(0.3, 0.35); a.spot(len / 2, 0, p); a.ctx.atmosphere.impulse(p.x, p.z, len * 0.7, 0.9, 0.5); a.spot(len + 4, 1, p); a.ctx.atmosphere.impulse(p.x, p.z, 11, 1.7, 0.8);
    CREST.forEach((c, i) => { // ana dalga
      a.spot(len + c.fwd * room, c.side, CREST_SAIL.root); CREST_SAIL.root.y -= 0.25; CREST_SAIL.along.copy(a.right).addScaledVector(a.dir, rng.range(-0.25, 0.05)).normalize(); const k = rng.range(0.92, 1.08) * (0.55 + 0.45 * room);
      wave.add(Object.assign(CREST_SAIL, { high: c.high * k, width: c.width, hook: c.hook, belly: rng.range(0.5, 1), lean: -rng.range(0.6, 1.4), delay: i * 0.035, stay: 0.95 + i * 0.05, fade: 0.6 }));
    });
    for (let i = 0; i < SURF; i++) { // önündeki köpük sırası
      const k = (i + rng.range(0.1, 0.9)) / SURF, high = rng.range(0.8, 1.7) + 1.8 * Math.sin(k * 2.6); a.spot(len + (9 - 1.8 * k - rng.range(0.6, 2)) * room, -11 + 22 * k, CREST_SAIL.root); CREST_SAIL.root.y -= 0.2; CREST_SAIL.along.copy(a.right).addScaledVector(a.dir, rng.range(-0.5, 0.2)).normalize();
      wave.add(Object.assign(CREST_SAIL, { high, width: high * rng.range(0.7, 1), hook: rng.range(1.2, 1.9), belly: 0.35, lean: -rng.range(0.2, 0.7), delay: 0.03 + k * 0.28 + rng.range(0, 0.08), stay: rng.range(0.8, 1.2), fade: 0.55 }));
    }
    for (let i = 0; i < a.count(38); i++) { // kılıcın dibinden ışınsal dikenler
      const s = rng.range(0, TAU); q.set(Math.cos(s), 0, Math.sin(s)); p.copy(finish).addScaledVector(q, rng.range(0.7, 1.9)); p.y = a.ground(p.x, p.z); spike(p, q, rng.range(0.4, 1.3), rng.range(0, 0.1));
    }
    for (let i = 0; i < a.count(12); i++) orbitStroke(brush, p.copy(finish).setY(finish.y + rng.range(0.2, 0.7)), rng.range(0, TAU), rng.range(-0.1, 0.55), rng.range(1.4, 2.6), rng.range(2.4, 4.4), 0, rng.range(1.2, 2.6), rng.range(0.2, 1.6), { width: rng.range(0.14, 0.42), delay: rng.range(0, 0.3), draw: 0.2, hold: 0.15, fade: 0.6 }); // çevresinde dolanan hilaller
    for (let i = 0; i < a.count(16); i++) { const n = i % CREST.length, c = CREST[n]!; a.spot(len + c.fwd * room, c.side - c.width * 0.4, p).y += c.high * 0.35 * room; orbitStroke(brush, p, Math.atan2(-a.right.z, -a.right.x), Math.PI / 2, c.high * rng.range(0.5, 0.75), c.high * rng.range(0.6, 0.95), rng.range(0, 0.6), -rng.range(1.1, 1.9), 0, { width: rng.range(0.1, 0.34), delay: 0.06 + n * 0.035 + rng.range(0, 0.15), draw: 0.26, hold: 0.1, fade: 0.55 }); } // sırttan savrulan köpük hilalleri
    for (let i = 0; i < a.count(130); i++) { const k = rng.next(), m = i % 4 ? MOTE.flake : MOTE.rime; a.spot(len + rng.range(3, 8) * room, -10 + 22 * k, p); if (m === MOTE.flake) m.size = rng.range(0.05, 0.16); else { m.roll = k * 30; m.alpha = 0.3; } dust.fling(m, p.x, p.y + rng.range(0.2, 2), p.z, a.right.x * rng.range(1, 6), rng.range(2, 9), a.right.z * rng.range(1, 6), rng.range(1, 2.6), k * 0.4); }
    a.impact(finish); for (let s = 0.12; s <= 1; s += 0.22) { a.spot(len * s, 0, p); a.mark({ kind: 'frost', x: p.x, z: p.z, radius: 1.4, strength: 0.85 }); }
    q.copy(finish).setY(finish.y + 0.9); a.along(chest, q, a.num.radius - 0.4, (u) => {
      p.copy(u.position); if (isGiant(u)) shackle(a, lotus, u, CASED); else for (let i = 0; i < 4; i++) { const s = Math.atan2(a.dir.z, a.dir.x) + (i - 1.5) * 0.8; CREST_SAIL.root.set(p.x + Math.cos(s) * 0.7, p.y - 0.15, p.z + Math.sin(s) * 0.7); CREST_SAIL.along.copy(a.right).multiplyScalar(i < 2 ? 1 : -1); wave.add(Object.assign(CREST_SAIL, { high: iceTall(u, 0) * rng.range(0.9, 1.5), width: rng.range(0.7, 1.2), hook: 0.8, belly: 0.3, lean: 0.1, delay: i * 0.03, stay: CASED, fade: 0.5 })); } // vurulan buzun içinde kalır
      a.hurt(u, 1, a.dir.x + rng.range(-0.4, 0.4), a.dir.z);
    });
  });
  a.at(SHATTER, () => {
    a.ctx.cameraFx.shake(0.12, 0.3);
    for (let i = 0; i < a.count(110); i++) { const k = rng.next(), c = CREST[Math.min(CREST.length - 1, Math.floor(k * CREST.length))]!; a.spot(len + c.fwd * room, c.side + rng.range(-1, 2), p); const m = i % 3 ? MOTE.chip : MOTE.flake; m.size = i % 3 ? rng.range(0.1, 0.34) : rng.range(0.05, 0.14); m.roll = k * 40; m.color.copy(SPRAY); dust.fling(m, p.x, p.y + rng.range(0.3, c.high * 0.8), p.z, rng.range(-1.5, 2.5), rng.range(-0.5, 2.4), rng.range(-1.5, 1.5), rng.range(0.7, 1.9), k * 0.35); }
  });
  return (t) => {
    const age = t - hit, step = part(t, STEP_STARTS, STEP_STARTS + STEP_SECONDS); a.carry(finish, 1 - (1 - step) ** 2);
    seal.draw = ramp(t, hit - 0.06, hit + 0.45); seal.power = age < -0.06 ? 0 : (1 - 0.5 * ramp(age, 0.3, 1.2)) * (1 - ramp(t, 3, a.end - 0.3)); ring.update(age); wave.flash = age < 0 ? 0 : Math.exp(-age * 5) + 0.5 * Math.exp(-Math.abs(t - SHATTER) * 12);
    a.dim(0.28 * ramp(t, 0, 0.2) * (1 - ramp(t, SHATTER, SHATTER + 0.6))); glow.position.copy(blade).addScaledVector(a.dir, 0.7); glow.position.y += 0.6; glow.intensity = age < 0 ? 0 : 60 * Math.exp(-age * 2.2);
  };
};

export const SWORD_FROST = spell('sword-frost', SPELLS['sword-frost'], { tr: 'Kırağı Adımı', en: 'Rime Step' }, frostStep);
