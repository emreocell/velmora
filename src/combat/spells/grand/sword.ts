/** Yedi Çizgi (kılıç): altı kesik havada asılı kalır, ufukta bir gölge belirir, yedinci çizgi göğü boydan boya geçer; bir soluk sonra hepsi iner, gök yarılır, gölge ikiye ayrılır. */
import * as THREE from 'three';
import { glintSpec } from '../../../fx/brush/glints';
import { InkBeast } from '../../../fx/brush/ink-beast';
import { sashSpec } from '../../../fx/brush/sash';
import { SkyRift } from '../../../fx/brush/sky-rift';
import { StormSky, type StormLook } from '../../../fx/brush/storm-sky';
import { spell, type Stage } from '../../act';
import { SEALS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp, stain } from '../../kit';
import { LINES } from '../../seals/lines';
import { airAround, burst, glints, golden, inky } from '../brushes';
import { BEAST_EYE, BEAST_HIGH, BEAST_LOW } from './shadow-beast';

const FIRST = 0.35;
const GAP = 0.33;
const LAST = FIRST + GAP * 6;
/** Gölge: çizilmeye başladığı an, çizim süresi, yakaların ayrıldığı yol (m), yanıp dağıldığı süre */
const BEAST = { size: 0.84, looms: 1.05, draws: 1.2, parts: 3, burns: 1.7 } as const;
/** Asılı kesiğin kalın boyasının kaldığı süre; sonra yalnız ince ak izi durur */
const THICK = 0.3;
/** Bütün kesiklerin birlikte düştüğü süre, sn */
const FALLS = 0.13;
const DROP = 6;
const SLOW = { scale: 0.22, seconds: 0.62 } as const;
/** Yarık: hedefin ne kadar ardında, kahramandan en az ne kadar ileride, yarı eni (m); açık kaldığı ve kapandığı süre (sn) */
const RIFT = { behind: 7, least: 14, wide: 3.6, stays: 1.8, shuts: 0.75 } as const;
const SOUND_LEAD = 1.18;
const DUSK: StormLook = { shade: '#6a4a8c', cloud: '#cf8594', lit: '#ffc08a', eye: '#ffd9a0', swirl: 0, wide: 0, dome: 0.55, dense: 2.6 };
const LIGHT = new THREE.Color(1, 0.7, 0.6);
const EARTH = new THREE.Color('#6b4c36');
const POPPY = new THREE.Color(0.95, 0.1, 0.05);
const CORNFLOWER = new THREE.Color(0.2, 0.25, 0.95);
const UP = new THREE.Vector3(0, 1, 0);

const CUT = sashSpec({ sweep: 0, draw: 0.07, fade: 0.14, dry: 0.4, wobble: 0.04 });
const EDGE = sashSpec({ face: 0.35, draw: 0.16, hold: 0.12, fade: 0.45, dry: 0.4, heat: 0.7, wobble: 0.05 });
const DRIFT = sashSpec({ flow: 1, hold: -0.1, dry: 0.45, heat: 0.6, wobble: 0.15 });
const SPARK = glintSpec({ ease: 0.25 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const sevenLines: Stage = (a) => {
  const rift = a.take('sky-rift', () => new SkyRift()), clouds = a.take('sky-dusk', () => new StormSky(DUSK)), cuts = golden(a, 'near', 170), flows = golden(a, 'rings', 90, 72), ink = inky(a), stars = glints(a), dust = motes(a), chunks = debris(a), scars = LINES.map(() => stain(a, 'cut', 6.5, '#ffd79a')), glow = a.lamp('#ffc07a'), rim = a.lamp('#ffa050');
  const { rng, ctx } = a, hit = a.num.impactAt, falls = hit - FALLS, shut = hit + RIFT.stays, hub = a.target.clone(); a.end = 8; hub.y = a.ground(hub.x, hub.z);
  const ahead = Math.max(RIFT.least, Math.hypot(hub.x - a.origin.x, hub.z - a.origin.z) + RIFT.behind), foot = a.spot(ahead - 1, -10, new THREE.Vector3()), tip = a.spot(ahead + 5, 27, new THREE.Vector3()), along = new THREE.Vector3(), out = new THREE.Vector3(); foot.y -= 0.4; tip.y = a.origin.y + 26;
  along.subVectors(tip, foot).normalize(); out.crossVectors(along, a.dir).normalize(); if (out.y < 0) out.negate();
  const stand = a.spot(ahead + 1.5, 0, new THREE.Vector3()); stand.y = a.origin.y; const beast = a.take('ink-beast', () => new InkBeast(BEAST_HIGH, BEAST_LOW));
  const ways = LINES.map((l) => a.right.clone().multiplyScalar(Math.cos(l.tilt)).addScaledVector(UP, Math.sin(l.tilt)).addScaledVector(a.dir, 0.25 * Math.sin(l.tilt * 3)).normalize());
  const feet = LINES.map((l, i) => { const w = ways[i]!, lean = Math.abs(Math.sin(l.tilt)); return { x: hub.x + a.dir.x * l.depth + a.right.x * l.side, z: hub.z + a.dir.z * l.depth + a.right.z * l.side, angle: Math.atan2(w.z + a.dir.z * lean, w.x + a.dir.x * lean) }; });

  const petals = (n: number, wide: number, speed: number, up: number): void => {
    const m = MOTE.leaf;
    for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = wide * Math.sqrt(rng.next()), v = speed * rng.range(0.4, 1); m.color.copy(i % 5 ? POPPY : CORNFLOWER); m.size = rng.range(0.1, 0.24); m.endSize = m.size; m.roll = s; dust.fling(m, hub.x + Math.cos(s) * r, hub.y + rng.range(0.2, 3.5), hub.z + Math.sin(s) * r, Math.cos(s) * v, rng.range(0.4, up), Math.sin(s) * v, rng.range(2, 4), rng.range(0, 0.4)); }
  };
  const wheat = (n: number, from: number, until: number): void => { // başak hizasında yarığa doğru akan ışık
    for (let i = 0; i < a.count(n); i++) {
      const x = rng.range(-12, 9), z = rng.range(2, ahead), l = rng.range(3.5, 7.5); a.spot(z, x, p[0]).y += 0.4; a.spot(z + rng.range(-0.8, 0.8), x + l * 0.33, p[1]).y += 0.9; a.spot(z + rng.range(-0.8, 0.8), x + l * 0.7, p[2]).y += 0.7; a.spot(z, x + l, p[3]).y += rng.range(0.9, 2.2);
      flows.curve(Object.assign(DRIFT, { width: rng.range(0.05, 0.16), delay: rng.range(from, until), draw: rng.range(0.4, 0.7), fade: rng.range(0.4, 0.8), seed: rng.range(0, 9), tone: rng.next() }), ...p);
    }
  };
  const slash = (i: number): void => { // koyu gölge, altın gövde, ak çekirdek, iki yanda ince kıllar
    const l = LINES[i]!, f = feet[i]!, w = ways[i]!, bow = (i % 2 ? 1 : -1) * 0.7, up = new THREE.Vector3().crossVectors(w, a.dir).normalize(), hold = hit - (FIRST + i * GAP) - 0.08, center = new THREE.Vector3(f.x, hub.y + l.high, f.z).addScaledVector(w, -l.length / 2);
    for (const [into, wide, tone, heat, lift, long, stays] of [[ink, 0.42, 0, 0, 0.1, 0.94, THICK], [cuts, 0.3, 0.5, 0.05, 0, 1, THICK], [cuts, 0.055, 1.2, 1.2, -0.03, 0.96, hold], [cuts, 0.05, 0.7, 0.4, 0.34, 0.6, THICK], [cuts, 0.03, 0.6, 0.4, -0.3, 0.7, hold]] as const) { CUT.center.copy(center).addScaledVector(up, lift).addScaledVector(w, l.length * (1 - long) * rng.next()); CUT.x.copy(w); CUT.y.copy(up); into.add(Object.assign(CUT, { r0: l.length * long, r1: bow, width: wide, tone, heat, hold: Math.min(stays, hold), fade: stays === THICK ? 0.45 : 0.14, seed: rng.range(0, 9) })); }
    for (let k = 0; k < a.count(12); k++) { const d = l.length * rng.next(); SPARK.at.copy(center).addScaledVector(w, d); SPARK.velocity.copy(w).multiplyScalar(rng.range(0.5, 3)); stars.add(Object.assign(SPARK, { size: rng.range(0.05, 0.2), tall: rng.range(1.2, 2), life: rng.range(0.4, 1.4), delay: 0 })); }
  };
  const blade = (n: number, far: number): void => { // kahramanın çevresini saran geniş kılıç yayı
    for (let i = 0; i < n; i++) { EDGE.center.copy(a.origin).setY(a.origin.y + 0.7 + i * 0.12); EDGE.x.copy(a.dir).addScaledVector(UP, rng.range(-0.05, 0.15)).normalize(); EDGE.y.copy(a.right).addScaledVector(UP, rng.range(-0.1, 0.25)).normalize(); const r = far * rng.range(0.85, 1.1); cuts.add(Object.assign(EDGE, { r0: r, r1: r, from: -2.2 + i * 0.12, sweep: rng.range(3, 4), rise: rng.range(0, 0.3), width: i ? 0.05 : 0.16, delay: i * 0.02, spin: 0.7, tone: i ? 0.5 : 1.1, seed: rng.range(0, 9) })); }
  };

  a.at(0, () => {
    rift.place(foot, tip, RIFT.wide, a.cast.seed); clouds.open(p[0].copy(a.dir).addScaledVector(a.right, -0.55).addScaledVector(UP, 0.12).normalize(), a.cast.seed); feet.forEach((f, i) => scars[i]!.place(ctx.terrain, f.x, f.z, a.cast.seed + i, f.angle));
    a.sound('sword_storm_cast'); a.sound('seal_chalk', a.origin, 0.6); a.sound('grand_sword', hub, 1, hit - SOUND_LEAD); ctx.audio.duck(0.6, hit); ctx.cameraFx.punch(6, hit); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 12, -1.2, 0.8);
    airAround(a, flows, 14, 2.4, 1.3); wheat(26, 0.2, hit); petals(46, 10, 0.4, 1);
  });
  LINES.forEach((_, i) => a.at(FIRST + i * GAP, () => {
    const f = feet[i]!; if (i < 6) slash(i); blade(i < 6 ? 2 : 5, i < 6 ? 1.6 : 2.4);
    a.sound('sword_swing', hub, 0.9); a.sound('sword_storm_hit', hub, 0.18 + (i === 6 ? 0.3 : 0)); ctx.cameraFx.slowmo(SLOW.scale, SLOW.seconds); ctx.cameraFx.shake(0.1, 0.1); ctx.cameraFx.desaturate(0.1, SLOW.seconds); ctx.atmosphere.impulse(f.x, f.z, 7, 0.8, 0.4);
  }));
  a.at(BEAST.looms, () => { a.sound('thunder_far', stand, 0.5); beast.place(stand, out, BEAST.size, a.cast.seed); });
  a.at(BEAST.looms + BEAST.draws * 0.8, () => { for (let k = 0; k < 2; k++) { a.spot(-0.6, BEAST_EYE.x * BEAST.size, SPARK.at, stand).y = stand.y + BEAST_EYE.y * BEAST.size; SPARK.velocity.set(0, 0, 0); stars.add(Object.assign(SPARK, { size: 1.1 - k * 0.4, tall: 0.6, life: hit - BEAST.looms, delay: 0, roll: k * 0.6 })); } SPARK.roll = 0; });
  a.at(falls, () => a.sound('dash', hub, 0.8));
  a.at(hit, () => {
    a.sound('sword_storm_hit', hub); a.sound('sword_hit', hub); ctx.cameraFx.shake(0.9, 0.55); ctx.cameraFx.punch(9, 0.4); ctx.atmosphere.impulse(hub.x, hub.z, 24, 2.6, 1.2); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.2);
    a.impact(hub, ...feet.map((f) => ({ kind: 'cut' as const, x: f.x, z: f.z, radius: 5.5, strength: 1, angle: f.angle }))); a.blast(hub);
    burst(a, ink, hub, { n: 12, long: [2, 5], width: [0.2, 0.45], up: [0.1, 0.6], twist: 0.4, heat: 0 }); burst(a, flows, hub, { n: 48, long: [1.5, 5], width: [0.04, 0.17], up: [0.06, 0.6], twist: 0.35, tone: 0.9, heat: 0.25, fade: 0.5 }); blade(4, 3);
    feet.forEach((f, i) => { // her kesik kendi çizgisi boyunca toprağı yarar
      const half = LINES[i]!.length * 0.45, c = Math.cos(f.angle), s = Math.sin(f.angle);
      for (let k = 0; k < a.count(12); k++) { const d = rng.range(-half, half), v = rng.range(1, 5) * (rng.next() < 0.5 ? 1 : -1), x = f.x + c * d, z = f.z + s * d; MOTE.dust.roll = d; MOTE.dust.size = rng.range(0.4, 0.9); dust.fling(MOTE.dust, x, a.ground(x, z) + 0.2, z, -s * v, rng.range(3, 10) * (1 - Math.abs(d) / half * 0.6), c * v, rng.range(0.7, 1.7), Math.abs(d) * 0.012); if (k < 5) chunks.throw(ctx.terrain, x, a.ground(x, z) + 0.2, z, -s * v, rng.range(4, 10), c * v, rng.range(0.04, 0.16), EARTH, rng); }
    });
    petals(90, 6, 7, 7); wheat(40, 0, 1.7);
    for (let i = 0; i < a.count(70); i++) { SPARK.at.lerpVectors(foot, tip, rng.next()).addScaledVector(out, rng.range(-1, 1) * RIFT.wide * 1.3).addScaledVector(a.dir, rng.range(-3, 0)); SPARK.velocity.copy(out).multiplyScalar(rng.range(-1.5, 1.5)); stars.add(Object.assign(SPARK, { size: rng.range(0.12, 0.5), tall: rng.range(1.2, 2), life: rng.range(0.7, 2.4), delay: rng.range(0, 1) })); }
  });
  a.at(shut + RIFT.shuts - 0.1, () => { a.sound('seal_close', hub, 0.8); ctx.atmosphere.impulse(hub.x, hub.z, 18, -1, 0.7); });
  return (t) => {
    const age = t - hit, drop = part(t, falls, hit), line = part(t, LAST, LAST + 0.22), wide = part(t, hit - 0.02, hit + 0.16), close = ramp(t, shut, shut + RIFT.shuts), calm = ramp(t, shut + 0.4, shut + 2);
    cuts.shift.y = ink.shift.y = age < 0 ? -DROP * drop * drop : 0;
    beast.grow = part(t, BEAST.looms, BEAST.looms + BEAST.draws); beast.part = age < 0 ? 0 : BEAST.parts * (1 - Math.exp(-age * 2.4)); beast.gone = part(age, 0.25, BEAST.burns);
    rift.reach = line; rift.open = 0.02 + wide * (1 - close) * (1 + 0.1 * Math.exp(-Math.max(0, age) * 5)); rift.fade = 1 - ramp(t, shut + RIFT.shuts + 0.15, shut + RIFT.shuts + 0.8); rift.heat = age < 0 ? 0.2 : 0.6 * Math.exp(-age * 5) + 0.4 * close * Math.exp(-Math.max(0, t - shut - RIFT.shuts) * 3);
    clouds.grow = 0.05 + ramp(t, 0.05, 1.3); clouds.fade = ramp(t, 0.05, 0.6) * (1 - calm); clouds.pulse = age < 0 ? 0 : 0.5 * Math.exp(-age * 4);
    for (const c of scars) { c.grow = age < 0 ? 0 : 1 - Math.exp(-age * 22); c.glow = age < 0 ? 0 : 1.2 * Math.exp(-age * 1.8); c.fade = 1 - ramp(t, 6.4, a.end); }
    const world = ramp(t, 0.05, 0.9) * (1 - calm); a.dim(0.42 * world); a.tint(LIGHT, world);
    glow.position.copy(hub).setY(hub.y + 3); glow.intensity = age < 0 ? 12 * part(t, FIRST, LAST) : 16 * (1 - close) + 80 * Math.exp(-age * 6); rim.position.copy(a.origin).addScaledVector(a.dir, 2.4).setY(a.origin.y + 3); rim.intensity = 16 * world * (1 + 1.4 * wide * (1 - close));
  };
};
export const SWORD_SEAL = spell('sword-seal', SEALS['sword-seal'], { tr: 'Yedi Çizgi', en: 'Seven Lines' }, sevenLines);
