/** Kırık Gök: kahraman ışığa döner, hedefin ardına geçer; kılıcın değdiği hava cam gibi çatlar, bir an tutar, sonra patlayıp öte yanın ışığını döker. */
import * as THREE from 'three';
import type { Quality } from '../../../../contracts';
import { glintSpec } from '../../../../fx/brush/glints';
import { LightTree, type LineShape } from '../../../../fx/brush/light-tree';
import { sashSpec } from '../../../../fx/brush/sash';
import { BROODING, StormSky } from '../../../../fx/brush/storm-sky';
import type { Act, Frame, Stage } from '../../../act';
import type { HeldTier } from '../../../balance';
import { MOTE, TAU, debris, motes, part, ramp } from '../../../kit';
import { burst, glints, golden, groundPaint, inky, violet } from '../../brushes';
import { SWORD_STORM } from '../../storm/sword';
import { grand } from '../grand';
import { loose } from '../loose';
import { Shatter } from './shatter';

const UP = new THREE.Vector3(0, 1, 0);
const CHEST = 1.15;
const SECOND = 0.07;
/** Kahraman hedefin bu kadar yanında durur: göz arkadayken hedefin ardında kaybolmaz, m */
const ASIDE = 1.7;
const SPOKES: Record<Quality, number> = { low: 15, mid: 19, high: 23, ultra: 23 };
/** Camın kahramanın durduğu yerin ötesindeki uzaklığı, ortasının yüksekliği, yarıçapı, m; vuruştan sonra patladığı an, sn */
interface Pane { away: number; high: number; radius: number; breaks: number }
const PANE: Record<HeldTier, Pane> = { 1: { away: 7, high: 3.4, radius: 3.6, breaks: 0.24 }, 2: { away: 11, high: 5, radius: 10.5, breaks: 0.42 } };
const EARTH = new THREE.Color('#5d4636');
const LIGHT = new THREE.Color(0.66, 0.5, 0.95);

const PATH = sashSpec({ face: 1, draw: 0.06, hold: 0.08, fade: 0.45, dry: 0.3, heat: 1, wobble: 0.06 });
const SLASH = sashSpec({ draw: 0.05, hold: 0.06, fade: 0.28, dry: 0.3, heat: 0.5 });
const POUR = sashSpec({ draw: 0.16, hold: 0.06, fade: 0.55, dry: 0.4, wobble: 0.2 });
const RAY: LineShape = { width: 0.16, end: 0, rough: 0.05, tone: 0 };
const SPARK = glintSpec({ ease: 0.2 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

interface Place { at: THREE.Vector3; beyond: THREE.Vector3; heart: THREE.Vector3; gap: number; from: THREE.Vector3 }
const places = (a: Act, tier: HeldTier): Place => {
  const from = a.origin.clone().setY(a.origin.y + CHEST), gap = Math.min(a.num.range, Math.hypot(a.target.x - a.origin.x, a.target.z - a.origin.z)), past = a.reach(from, a.dir, gap + 1.4), side = tier === 1 ? 0 : Math.max(0, a.reach(a.spot(past, 0, new THREE.Vector3()).setY(from.y), a.right, ASIDE + 0.5) - 0.5), beyond = a.spot(past, side, new THREE.Vector3()), heart = a.spot(PANE[tier].away, 0, new THREE.Vector3(), beyond); heart.y = beyond.y + PANE[tier].high;
  return { from, gap, beyond, heart, at: a.spot(gap, 0, new THREE.Vector3()) };
};
/** Camı kurar; dönen işlev her karede çatlağı, patlayışı ve kapanışı yürütür. */
const pane = (a: Act, tier: HeldTier, at: Place): ((age: number) => void) => {
  const glass = a.take(`shatter-${tier}`, () => new Shatter(SPOKES[a.ctx.quality] - (tier === 1 ? 6 : 0), a.ctx.rng.fork('shatter'))), { breaks, radius } = PANE[tier], roll = a.rng.range(0, TAU);
  a.at(a.num.impactAt, () => glass.place(at.heart, p[0].copy(a.dir).negate(), radius, roll, a.cast.seed));
  return (age) => { glass.crack = 0.72 * part(age, 0, 0.09) + 0.12 * ramp(age, 0.12, breaks) + 0.5 * part(age, breaks - 0.05, breaks); glass.burst = Math.max(0, age - breaks); glass.heal = ramp(age, breaks + 0.75, breaks + 1.7); glass.fade = 1; };
};

const broken: Stage = (a) => {
  const place = places(a, 2), { at, beyond, heart, gap } = place, glass = pane(a, 2, place), veins = a.take('light-tree', () => new LightTree()), clouds = a.take('sky-brooding', () => new StormSky(BROODING)), sky = violet(a), gold = golden(a, 'near', 170), ink = inky(a), dust = motes(a), stars = glints(a), chunks = debris(a), crack = groundPaint(a, 'star', 7.5, '#ffb03c', 1.6), glow = a.lamp('#ffc26a'), rim = a.lamp('#a06cff'), release = loose(a, 'sword-storm', 2);
  const { rng, ctx } = a, hit = a.num.impactAt, breaks = hit + PANE[2].breaks, face = PANE[2].radius, root = a.spot(0.4, 0.4, new THREE.Vector3(), beyond), up = new THREE.Vector3(); a.end = 4.6;
  /** Camın üstünde bir nokta: s açı, r birim yarıçap */
  const onPane = (s: number, r: number, out: THREE.Vector3): THREE.Vector3 => out.copy(heart).addScaledVector(a.right, Math.cos(s) * r * face).addScaledVector(UP, Math.sin(s) * r * face).addScaledVector(a.dir, -0.2);
  const strike = (n: number, wide: number): void => { // delikten kılıca ve toprağa inen damarlar
    veins.begin(); for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = rng.range(1.5, 7); p[0].copy(heart).addScaledVector(a.dir, -0.4); if (i % 3) { p[1].set(beyond.x + Math.cos(s) * r, 0, beyond.z + Math.sin(s) * r); p[1].y = a.ground(p[1].x, p[1].z); } else p[1].copy(root).setY(root.y + 1.2); veins.line(p[0], p[1], Object.assign(RAY, { width: wide * rng.range(0.4, 1), end: 0.05, rough: 0.09, tone: i % 2, from: 0, to: 0.5 }), rng); } veins.commit();
  };
  a.at(0, () => { a.sound('sword_storm_cast', a.origin, 1, 0, 0.85); ctx.atmosphere.impulse(a.origin.x, a.origin.z, 6, -1.5, 0.12); crack.place(ctx.terrain, root.x, root.z, a.cast.seed); clouds.open(up.copy(a.dir).addScaledVector(UP, 0.5).normalize(), a.cast.seed); });
  a.at(hit, () => {
    ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.3); a.sound('sword_storm_hit', at); a.sound('staff_frost_hit', at, 0.5, 0, 0.7); ctx.cameraFx.punch(7, 0.3); ctx.cameraFx.shake(0.4, 0.25); ctx.cameraFx.slowmo(0.35, 0.08); a.kick(a.dir, 0.022, 0.3); ctx.atmosphere.impulse(root.x, root.z, 12, 2, 0.6); a.blast(at, a.num.radius, 0.6, 1);
    a.impact(at, { kind: 'glass', x: root.x, z: root.z, radius: 2.2, strength: 0.9 }, { kind: 'scorch', x: root.x, z: root.z, radius: 2.8, strength: 0.7 });
    for (let i = 0; i < a.count(18); i++) { // bedenin geçtiği yolda asılı kalan vuruşlar
      const lane = rng.range(-0.5, 0.5), s = rng.range(0, 0.7) * gap, l = Math.min(gap - s + 1, rng.range(2, 5)), y = rng.range(0.15, 1.75); [0, 0.33, 0.66, 1].forEach((k, n) => { a.spot(s + l * k, lane + (n % 3 ? rng.range(-0.3, 0.3) : 0), p[n]!).y += y; });
      (i % 4 === 0 ? ink : i % 3 ? sky : gold).curve(Object.assign(PATH, { width: i % 4 === 1 ? 0.42 : rng.range(0.06, 0.2), delay: rng.range(0, 0.03), seed: rng.range(0, 9), tone: rng.range(-0.3, 0.2) }), ...p);
    }
    for (let i = 0; i < 3; i++) for (const [into, wide] of [[ink, 0.5], [sky, 0.4], [gold, 0.18]] as const) { // camı çatlatan üç kesik
      const s = [0.5, 2.7, 1.7][i]!; onPane(s, -0.55, p[0]); onPane(s + 0.25, -0.2, p[1]); onPane(s + 0.25, 0.2, p[2]); onPane(s, 0.62, p[3]); into.curve(Object.assign(SLASH, { width: wide * 1.5, delay: i * 0.03, seed: rng.range(0, 9), tone: 0 }), ...p);
    }
    burst(a, gold, root, { n: 26, long: [0.9, 3.4], width: [0.04, 0.14], up: [0.08, 0.8], twist: 0.05, tone: 0.8, heat: 0.6, fade: 0.35 }); strike(6, 0.3);
  });
  a.at(hit + SECOND, () => a.blast(at, a.num.radius, 0.4));
  a.at(breaks, () => { // cam patlar: ışık öne dökülür
    a.sound('sword_storm_hit', heart, 0.9, 0, 0.7); a.sound('staff_frost_hit', heart, 0.7, 0.03, 1.2); a.sound('thunder_far', heart, 0.6, 0.1); ctx.cameraFx.shake(0.7, 0.5); ctx.cameraFx.punch(9, 0.5); a.kick(a.dir, -0.02, 0.35); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.35); ctx.atmosphere.impulse(beyond.x, beyond.z, 20, 2.6, 1); strike(12, 0.5);
    for (let i = 0; i < a.count(34); i++) { const s = rng.range(0, TAU), r = rng.range(0.05, 0.3), o = rng.range(0.7, 1.35); onPane(s, r, p[0]); onPane(s + 0.1, r + o * 0.35, p[1]).addScaledVector(a.dir, -1.5); onPane(s + 0.2, r + o * 0.7, p[2]).addScaledVector(a.dir, -2.4); onPane(s + 0.36, r + o, p[3]).addScaledVector(a.dir, -2); (i % 3 ? gold : sky).curve(Object.assign(POUR, { width: rng.range(0.08, 0.55), delay: rng.range(0, 0.08), tone: i % 3 ? rng.range(0.2, 0.9) : -0.3, heat: i % 3 ? 0.8 : 0, seed: rng.range(0, 9), floor: beyond.y - 0.3 }), ...p); }
    for (let i = 0; i < a.count(90); i++) { onPane(rng.range(0, TAU), Math.sqrt(rng.next()) * 0.9, SPARK.at); SPARK.velocity.subVectors(SPARK.at, heart).multiplyScalar(0.5).addScaledVector(a.dir, rng.range(-3, 4)); stars.add(Object.assign(SPARK, { size: rng.range(0.08, 0.34), tall: rng.range(1, 1.8), life: rng.range(0.5, 1.9), delay: rng.range(0, 0.4) })); }
    for (let i = 0; i < a.count(20); i++) { const s = rng.range(0, TAU), v = rng.range(2, 7); chunks.throw(ctx.terrain, root.x + Math.cos(s) * 0.8, root.y + 0.2, root.z + Math.sin(s) * 0.8, Math.cos(s) * v, rng.range(3, 7), Math.sin(s) * v, rng.range(0.07, 0.22), EARTH, rng); }
    for (let i = 0; i < a.count(30); i++) { const s = rng.range(0, TAU), v = rng.range(3, 9), m = i % 2 ? MOTE.dust : MOTE.ember; m.roll = s; dust.fling(m, root.x + Math.cos(s), root.y + 0.25, root.z + Math.sin(s), Math.cos(s) * v, rng.range(0.5, 3), Math.sin(s) * v, rng.range(0.7, 1.7), rng.range(0, 0.1)); }
    for (let i = 0; i < 5; i++) { const s = i * 1.26 + rng.range(-0.3, 0.3), r = rng.range(2.5, 5); a.mark({ kind: 'glass', x: root.x + Math.cos(s) * r, z: root.z + Math.sin(s) * r, radius: rng.range(0.6, 1.1), strength: 0.8 }); }
  });
  a.at(breaks + 0.12, () => strike(9, 0.36));
  return (t, dt) => {
    release(t, dt); const age = t - hit, late = t - breaks, flare = late < 0 ? 0 : Math.exp(-late * 4), world = ramp(t, 0, hit) * (1 - ramp(late, 0.9, 2.1)); if (t < hit + 0.2) a.carry(beyond, age >= 0 ? 1 : 0); glass(age);
    veins.reveal = 1; veins.power = 0.75 + 0.5 * flare; veins.wide = 1; veins.fade = age < 0 ? 0 : late < 0 ? 0.9 * Math.exp(-age * 9) : 1 - ramp(late, 0.16, 0.6);
    crack.grow = 0.62 * part(age, 0, 0.14) + 0.38 * part(late, 0, 0.16); crack.glow = Math.exp(-Math.max(0, age) * 1.1) * ramp(age, 0, 0.03) + flare * 0.3; crack.fade = 1 - ramp(age, 3, a.end - hit);
    clouds.grow = 0.05 + ramp(t, 0.02, hit + 0.2); clouds.fade = world; clouds.pulse = age < 0 ? 0.2 : 0.7 * Math.exp(-age * 7) + 0.8 * flare; a.dim(0.62 * world); a.tint(LIGHT, world);
    glow.position.copy(heart).addScaledVector(a.dir, -4); glow.position.y = beyond.y + 3; glow.intensity = age < 0 ? 0 : 60 * Math.exp(-age * 8) + 260 * flare + 40 * world; rim.position.copy(at).setY(at.y + 3.4); rim.intensity = age < 0 ? 0 : 40 * world;
  };
};
const splinter: Stage = (a): Frame => { const base = grand('sword-storm', 1, SWORD_STORM.stage)(a), glass = pane(a, 1, places(a, 1)); return (t, dt) => { base(t, dt); glass(t - a.num.impactAt); }; };

export const SWORD_STORM_HELD: Record<HeldTier, Stage> = { 1: splinter, 2: broken };
