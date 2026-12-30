/** Son Söz: yıldırım göğe dev bir yazı yazar; son çizgi gökten iner, her şey susar, yazı hedefin üstüne devrilip mühür gibi basılır. */
import * as THREE from 'three';
import { glintSpec } from '../../../../fx/brush/glints';
import { LightTree, type LineShape } from '../../../../fx/brush/light-tree';
import { sashSpec } from '../../../../fx/brush/sash';
import { BROODING, StormSky } from '../../../../fx/brush/storm-sky';
import type { Act, Frame, Stage } from '../../../act';
import { MOTE, TAU, debris, motes, part, ramp, under } from '../../../kit';
import { airAround, burst, floatRocks, glints, golden, groundPaint, violet } from '../../brushes';
import { loose } from '../loose';
import { STRAW } from '../waves';
import { guardEye } from './eye-guard';
import { Glyph } from './glyph';

/** Yazının başı ve sonu, son çizginin inişi, susma, devrilme, sn */
const WRITES = [0.3, 2.05] as const;
const STEM = 2.22;
const HUSH = 2.55;
const FALLS = 2.74;
/** Vuruş ve artçı payları; saniyede üç çakmayı geçmez */
const BEATS = [0, 0.13, 0.29] as const;
const SHARES = [0.7, 0.15, 0.15] as const;
/** Yazının gökteki yarım boyu, yerden payı, göz ile tepesi arasında karede kalan eğim, gözün ve yazının kahramana uzaklığı; aradaki ağaç tacının payı ve yazının en yakın yeri; yere basılan mührün yarım boyu ve kahramana uzanan payı, m */
const SIGN = { most: 13.5, least: 4, lift: 2.4, slope: 0.62, eye: 8, away: 44, crown: 3, close: 7, tall: 2.45, seal: 9.5, reach: 1.74 } as const;
const PEN_REDRAW = 0.07;
const CLOUD = 34;
/** Işık duvarının boyu, m */
const WALL = 17;
const EARTH = new THREE.Color('#5d4636');
const LIGHT = new THREE.Color(0.66, 0.5, 0.95);
const UP = new THREE.Vector3(0, 1, 0);

const RAY: LineShape = { width: 1, end: 1, rough: 0.03, tone: 1 };
const SPARK = glintSpec({ ease: 0.25 });
const STREAM = sashSpec({ face: 1, draw: 0.35, hold: 0, fade: 0.5, flow: 1, dry: 0.4, wobble: 0.25 });
const GUST = sashSpec({ draw: 0.14, hold: 0.04, fade: 0.55, dry: 0.4, wobble: 0.3 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const verse = (a: Act, key: string): Glyph => a.take(key, () => new Glyph(a.ctx.quality !== 'low'));

export const lastWord: Stage = (a) => {
  const { rng, ctx } = a, hit = a.num.impactAt, hub = a.target, hero = a.origin, near = Math.hypot(hub.x - hero.x, hub.z - hero.z); hub.y = a.ground(hub.x, hub.z); a.end = 7.6; a.hunt(); const eye = Math.min(SIGN.eye, guardEye(a));
  const glyph = verse(a, 'glyph'), bolt = a.take('light-tree', () => new LightTree()), spear = a.take('light-cage', () => new LightTree(2500)), clouds = a.take('sky-brooding', () => new StormSky(BROODING)), gold = golden(a, 'near', 170), sky = violet(a), dust = motes(a), stars = glints(a), chunks = debris(a), rocks = floatRocks(a), halo = groundPaint(a, 'star', 9, '#ffb03c', 1.4), glow = a.lamp('#ffc26a'), rim = a.lamp('#a06cff'), release = loose(a, 'staff-storm', 2);
  const far = a.reach(p[0].copy(hero).setY(hero.y + 4), a.dir, SIGN.away), clear = ctx.solids.raycast(p[0], a.dir, SIGN.away, SIGN.crown) - 1, leafy = clear < SIGN.close, room = Math.max(SIGN.close, leafy ? far : Math.min(far, clear)) - near, size = THREE.MathUtils.clamp((SIGN.slope * (near + eye + room)) / SIGN.tall, SIGN.least, SIGN.most), print = Math.min(size, THREE.MathUtils.clamp((near + 1.5) / SIGN.reach, SIGN.seal, a.num.radius * 0.8)), seal = a.spot(Math.min(print, Math.max(0, print * SIGN.reach + 1 - near)), 0, new THREE.Vector3(), hub), stands = a.spot(room, 0, new THREE.Vector3(), hub), lands = a.spot(print, 0, new THREE.Vector3(), seal), cloud = new THREE.Vector3(), pen = new THREE.Vector3(), at = new THREE.Vector3(), first = hub.clone();
  stands.y = Math.max(stands.y, hub.y) + SIGN.lift; cloud.copy(stands).setY(stands.y + CLOUD); let redraw = 0, spill = 0, stood = 9;
  /** Yazı devrilirken avın o anki yerine nişanlanır: mühür ve oturacağı yer kayan yol kadar ötelenir. */
  const settle = (): void => { p[0].subVectors(hub, first).setY(0); for (const v of [seal, lands]) { v.add(p[0]); v.y = a.ground(v.x, v.z); } first.copy(hub); glyph.drape(lands, print, (x, z) => a.ground(x, z)); halo.place(ctx.terrain, seal.x, seal.z, a.cast.seed); };
  /** Buluttan yazan uca inen kırık çizgi */
  const quill = (to: THREE.Vector3, wide: number, threads: number): void => { bolt.begin(); for (let i = 0; i < threads; i++) { p[0].copy(cloud).addScaledVector(a.right, rng.range(-7, 7)); bolt.line(p[0], to, Object.assign(RAY, { width: i ? wide * 0.35 : wide, end: i ? 0.05 : wide * 0.6, rough: i ? 0.07 : 0.035, tone: i % 2 ? 1 : 0, from: 0, to: 0.7 }), rng); } bolt.commit(); };
  const column = (): void => { // yazının ortasından toprağa inen gövde
    spear.begin(); p[0].copy(seal).setY(seal.y + CLOUD * 1.3).addScaledVector(a.dir, 9); p[1].copy(seal).setY(seal.y - 0.2); for (let i = 0; i < 6; i++) spear.line(p[0], p[1], Object.assign(RAY, { width: i ? rng.range(0.2, 0.7) : 2.4, end: i ? 0.7 : 4, rough: i ? 0.045 : 0.018, tone: i % 2, from: 0, to: 0.6 }), rng);
    for (let i = 0; i < 14; i++) { glyph.along((i + rng.next()) / 14, p[2]); p[2].y = a.ground(p[2].x, p[2].z) + 0.2; p[3].copy(seal).setY(seal.y + rng.range(0.4, 2)); spear.line(p[3], p[2], Object.assign(RAY, { width: rng.range(0.1, 0.24), end: 0.04, rough: 0.09, tone: i % 3 ? 0 : 1, from: 0.6, to: 1 }), rng); } spear.commit();
  };
  const sparkle = (v: THREE.Vector3, n: number, wide: number, up: number, size_: number): void => { for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = wide * rng.next(); SPARK.at.copy(v); SPARK.velocity.set(Math.cos(s) * r, rng.range(-0.4, 1) * up, Math.sin(s) * r); stars.add(Object.assign(SPARK, { size: rng.range(0.3, 1) * size_, tall: rng.range(1, 2), life: rng.range(0.5, 1.5), delay: 0 })); } };
  a.at(0, () => {
    a.sound('storm_gather'); ctx.cameraFx.punch(7, HUSH); ctx.atmosphere.impulse(hero.x, hero.z, 8, -1.4, 0.8); clouds.open(p[0].subVectors(cloud, hero).normalize(), a.cast.seed); airAround(a, gold, 12, 2.4, 1.2);
    glyph.place(stands, a.right, a.dir, size, a.cast.seed);
    for (let i = 0; i < a.count(16); i++) rocks.add({ angle: rng.range(0, TAU), r0: rng.range(2, 8), dr: 0.3, y: 0.1, climb: rng.range(0.5, 2.8), speed: rng.range(0.1, 0.35), size: rng.range(0.1, 0.36), life: 5, turn: rng.range(0.4, 1.6), bob: 0.12, delay: rng.range(0.8, 1.8) }, EARTH);
  });
  for (const [i, t] of [0.32, 0.86, 1.24, 1.5, 1.8].entries()) a.at(t, () => { a.sound('sword_storm_hit', stands, 0.35, 0, 0.8 + i * 0.12); ctx.cameraFx.shake(0.1, 0.12); ctx.atmosphere.impulse(hub.x, hub.z, 26, -0.8, 0.5); });
  a.at(STEM, () => { // son çizgi
    glyph.seat(0, 1.7, pen); quill(pen, 1.1, 4); stood = 0; a.sound('bolt_strike', stands, 0.6, 0, 1.2); ctx.cameraFx.shake(0.4, 0.3); a.kick(a.dir, -0.014, 0.3); sparkle(glyph.seat(0, 0.2, at), 40, 9, 5, 0.6);
    for (let i = 0; i < a.count(20); i++) { const s = rng.range(0, TAU), c = Math.cos(s), e = Math.sin(s), r = size * rng.range(0.4, 1.1), out = size * rng.range(1.4, 2.4); glyph.seat(0, 0, at); for (const [k, v] of p.entries()) v.copy(at).addScaledVector(a.right, Math.cos(s + k * 0.14) * (r + ((out - r) * k) / 3)).addScaledVector(UP, Math.sin(s + k * 0.14) * (r + ((out - r) * k) / 3) * 0.8); (i % 3 ? gold : sky).curve(Object.assign(GUST, { width: rng.range(0.1, 0.5), delay: 0, tone: i % 3 ? 0.6 : -0.2, heat: 0.5 + 0.2 * c * e, seed: rng.range(0, 9), floor: -1e4 }), ...p); }
  });
  a.at(HUSH, () => { a.sound('storm_hush'); ctx.audio.duck(0, hit - HUSH); ctx.cameraFx.desaturate(0.22, hit - HUSH); });
  a.at(FALLS, () => { settle(); ctx.cameraFx.punch(-6, hit - FALLS); ctx.atmosphere.impulse(hub.x, hub.z, 22, -2.6, hit - FALLS); });
  a.at(hit, () => {
    a.sound('bolt_strike', hub); a.sound('staff_storm_hit', hub); a.sound('thunder_far', hub, 1, 0.25); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.4); ctx.cameraFx.shake(1, 0.8); ctx.cameraFx.punch(11, 0.6); ctx.cameraFx.slowmo(0.25, 0.1); a.kick(a.dir, 0.03, 0.4); ctx.atmosphere.impulse(hub.x, hub.z, 60, 3, 1.6);
    a.blast(hub, a.num.radius, SHARES[0], a.num.push); a.impact(hub, { kind: 'scorch', x: seal.x, z: seal.z, radius: print * 0.9, strength: 0.55 }, { kind: 'crater', x: hub.x, z: hub.z, radius: 2.6, strength: 0.8 }); stood = 0; column();
    for (let i = 0; i < 16; i++) { glyph.along((i + 0.5) / 16, at); a.mark({ kind: 'scorch', x: at.x, z: at.z, radius: 1.5, strength: 0.9 }); }
    burst(a, gold, seal, { n: 34, long: [3, 9], width: [0.14, 0.6], up: [0.06, 0.7], twist: 0.2, tone: 0.8, heat: 0.8, fade: 0.55 }); burst(a, sky, seal, { n: 16, long: [4, 10], width: [0.2, 0.8], up: [0.05, 0.4], twist: 0.4, tone: -0.2, heat: 0, fade: 0.7 }); rocks.release((q, vx, vz, s) => chunks.throw(ctx.terrain, q.x, q.y, q.z, vx * 2, 5, vz * 2, s, EARTH, rng));
    for (let i = 0; i < a.count(170); i++) { glyph.along(rng.next(), at); at.y = a.ground(at.x, at.z) + 0.3; const s = Math.atan2(at.z - seal.z, at.x - seal.x), v = rng.range(3, 11), m = i % 3 ? STRAW : i % 2 ? MOTE.dust : MOTE.ember; m.roll = s; dust.fling(m, at.x, at.y, at.z, Math.cos(s) * v, rng.range(2, 9), Math.sin(s) * v, rng.range(1, 2.6), rng.range(0, 0.1)); }
    for (let i = 0; i < a.count(30); i++) { const s = rng.range(0, TAU), v = rng.range(4, 10); chunks.throw(ctx.terrain, seal.x + Math.cos(s) * 2, seal.y + 0.3, seal.z + Math.sin(s) * 2, Math.cos(s) * v, rng.range(4, 9), Math.sin(s) * v, rng.range(0.08, 0.3), EARTH, rng); }
  });
  for (const i of [1, 2] as const) a.at(hit + BEATS[i], () => { column(); stood = 0; a.blast(hub, a.num.radius, SHARES[i]); ctx.cameraFx.shake(0.5, 0.25); glyph.along(rng.next(), at); at.y = a.ground(at.x, at.z); burst(a, gold, at, { n: 12, long: [1.4, 4], width: [0.1, 0.3], up: [0.3, 0.95], twist: 0.2, tone: 0.8, heat: 0.8, fade: 0.5 }); });
  a.at(hit + 1, () => { a.sound('rain_start', hub, 0.6); for (let i = 0; i < a.count(110); i++) { glyph.along(rng.next(), SPARK.at); SPARK.at.y = a.ground(SPARK.at.x, SPARK.at.z) + rng.range(0.1, 0.5); SPARK.velocity.set(rng.range(-0.3, 0.3), rng.range(0.6, 2.6), rng.range(-0.3, 0.3)); stars.add(Object.assign(SPARK, { size: rng.range(0.05, 0.2), tall: 1.2, life: rng.range(1, 2.4), delay: rng.range(0, 1.2) })); } });
  return (t, dt) => {
    release(t, dt); if (t < FALLS) rocks.center.copy(hub); const age = t - hit, calm = 1 - ramp(age, 1.8, 3.8), world = ramp(t, 0.05, 1) * calm, write = ramp(t, ...WRITES), linear = THREE.MathUtils.clamp((t - WRITES[0]) / (WRITES[1] - WRITES[0]), 0, 1), hush = ramp(t, HUSH - 0.1, HUSH + 0.1) * (1 - ramp(t, FALLS, FALLS + 0.12)), drop = part(t, FALLS, hit) ** 1.8; let last = 9; for (const b of BEATS) if (age >= b) last = age - b; const beat = age < 0 ? 0 : Math.exp(-last * 7), stem = t < STEM ? 0 : Math.exp(-(t - STEM) * 6); stood += dt;
    glyph.write = t < STEM ? 0.15 * write + 0.85 * linear : 1 + 0.13 * part(t, STEM, STEM + 0.08); glyph.fall = (Math.PI / 2) * drop; glyph.land = ramp(drop, 0.86, 1); glyph.size = THREE.MathUtils.lerp(size, print, drop); glyph.front = leafy && drop < 1 ? ctx.camera.position.distanceTo(hero) + 1.5 : 0; glyph.foot.lerpVectors(stands, lands, drop); glyph.foot.y += Math.sin(Math.PI * drop) * 2 * (1 - drop);
    glyph.thin = 0.6 * hush; glyph.power = (1.08 + 0.4 * stem + 0.3 * beat) * (1 - 0.25 * hush); glyph.cool = ramp(age, 0.9, 2.6); glyph.fade = 1 - ramp(age, 2.7, 4.1); glyph.wall = WALL * part(age, 0, 0.22) * (1 - 0.35 * ramp(age, 0.5, 1.8)); glyph.glow = age < 0 ? 0 : (0.75 + 0.5 * beat) * (1 - ramp(age, 0.45, 1.8));
    const tip = t < STEM ? glyph.pen(glyph.write, pen) : null; if (tip && t > WRITES[0]) { redraw += dt; if (redraw > PEN_REDRAW) { redraw = 0; quill(tip, 0.42, 3); sparkle(tip, 5, 3, 3, 0.45); } }
    if (t > WRITES[0] && t < STEM - 0.1) for (spill += dt * 26 * a.rate; spill >= 1; spill--) { glyph.along(rng.next() * linear, p[3]); p[0].copy(hero).addScaledVector(a.right, rng.range(-9, 9)).addScaledVector(a.dir, rng.range(4, 14)); p[0].y = a.ground(p[0].x, p[0].z) + 0.3; p[1].copy(p[0]).lerp(p[3], 0.35).setY(p[0].y + 1.2); p[2].copy(p[0]).lerp(p[3], 0.75).addScaledVector(a.right, rng.range(-3, 3)); (rng.next() < 0.5 ? gold : sky).curve(Object.assign(STREAM, { width: rng.range(0.04, 0.16), delay: 0, tone: rng.range(-0.2, 0.7), heat: 0.4, seed: rng.range(0, 9), floor: -1e4 }), ...p); } // tarladan yazıya akan mürekkep
    bolt.reveal = 1; bolt.power = 0.8 + 0.4 * stem; bolt.wide = 1; bolt.fade = t > WRITES[0] && t < STEM ? (tip ? 0.9 : 0) : 1 - ramp(t, STEM + 0.12, STEM + 0.4); if (t < WRITES[0]) bolt.fade = 0;
    spear.reveal = part(age, -0.04, 0.03); spear.power = 0.72 + 0.45 * beat; spear.wide = 0.8 + 0.35 * beat; spear.fade = age < 0 ? 0 : 1 - ramp(age, 0.5, 0.95); halo.grow = part(age, 0, 0.2); halo.glow = age < 0 ? 0 : 1.1 * Math.exp(-age * 1.3); halo.fade = 1 - ramp(age, 2.4, 4);
    clouds.grow = 0.04 + ramp(t, 0, 1.3); clouds.fade = ramp(t, 0, 0.4) * calm; clouds.pulse = (tip ? 0.3 * Math.exp(-redraw * 12) : 0) + 0.7 * stem + 0.8 * beat; a.dim(Math.min(0.9, 0.74 * world + 0.14 * hush)); a.tint(LIGHT, world);
    glow.position.copy(age < 0 ? at.copy(hub).addScaledVector(a.dir, 5) : seal); glow.position.y = hub.y + 5; glow.intensity = age < 0 ? (50 * linear + 160 * stem) * (1 - 0.8 * hush) : 380 * beat + 80 * glyph.glow; rim.position.copy(hero).addScaledVector(a.dir, 2.4).setY(hero.y + 3.4); rim.intensity = 18 * world * (1 - 0.7 * hush) + 60 * beat;
  };
};
/** Birinci kademe: aynı söz yere, hedefin çevresine küçük yazılır; vuruşta çizgilerinden ışık kalkar. */
export const footnote = (a: Act): Frame => {
  const hub = a.target, glyph = verse(a, 'glyph-small'), hit = a.num.impactAt, foot = new THREE.Vector3(), ground = (x: number, z: number): number => a.ground(x, z), lay = under(foot, () => glyph.drape(foot, SIGN.least, ground)), follow = (): void => { foot.copy(hub).addScaledVector(a.dir, SIGN.least); lay(); glyph.foot.copy(foot); }; a.hunt(); a.at(0.02, () => { glyph.place(hub, a.right, a.dir, SIGN.least, a.cast.seed); glyph.fall = Math.PI / 2; glyph.land = 1; follow(); });
  return (t) => { if (t > 0.02 && t < hit) follow(); const age = t - hit, beat = age < 0 ? 0 : Math.exp(-age * 5); glyph.write = 1.13 * ramp(t, 0.4, 2.3); glyph.power = 0.8 + 0.5 * beat; glyph.cool = ramp(age, 0.7, 2); glyph.fade = 1 - ramp(age, 1.9, 3); glyph.wall = 1.2 * ramp(t, 1.6, 2.6) + 4.5 * part(age, 0, 0.2); glyph.glow = (0.35 * ramp(t, 1.4, 2.4) + 0.7 * beat) * (1 - ramp(age, 0.4, 1.5)); };
};
