/** Göğün Ağzı: ufkun üstünde bulut dudaklar açılır, tarlanın havasını ve yükü içine çeker; bir an susar, sonra bütün nefesini tek sütunda yere verir. */
import * as THREE from 'three';
import type { Combatant, Quality } from '../../../../contracts';
import type { Body } from '../../../../core/combat';
import { sashSpec } from '../../../../fx/brush/sash';
import type { Act, Frame, Stage } from '../../../act';
import type { HeldTier } from '../../../balance';
import { TAU, debris, motes, part, ramp, under } from '../../../kit';
import { airAround, airy, burst, floatRocks, golden, groundPaint } from '../../brushes';
import { STAFF_WIND } from '../../wind/staff';
import { grand } from '../grand';
import { loose } from '../loose';
import { STRAW } from '../waves';
import { autumn, autumnLeaf, dustRing, scatter } from './autumn';
import { Crest } from './crest';
import { Maw } from './maw';

const GRID: Record<Quality, readonly [number, number]> = { low: [56, 14], mid: [84, 20], high: [120, 30], ultra: [120, 30] };
/** Ağzın hedefin ardındaki yeri: ileri, yukarı; yarıçapı, m; yere eğikliği */
interface Gape { away: number; high: number; radius: number; nod: number }
const GAPE: Record<HeldTier, Gape> = { 1: { away: 26, high: 15, radius: 8, nod: 0.75 }, 2: { away: 38, high: 17, radius: 27, nod: 1.7 } };
const LET_GO = 2.35;
const DROP = 0.42;
const LIFT = 4.6;
/** Bundan geniş olan kalkmaz, m */
const HEAVY = 1.5;
const TICKS = 4;
/** Göz yanındaki yarıda akım dar kalır: kuşak merceği kapatmaz */
const NIGH = 0.45;
const EARTH = [new THREE.Color('#a8977c'), new THREE.Color('#bdac8c'), new THREE.Color('#8f8273')] as const;
interface Lifted { unit: Combatant; angle: number; radius: number; high: number }

const gape = (a: Act, tier: HeldTier, hub: THREE.Vector3): { maw: Maw; at: THREE.Vector3; way: THREE.Vector3 } => {
  const maw = a.take(`maw-${tier}`, () => new Maw(...GRID[a.ctx.quality])), g = GAPE[tier], at = hub.clone().addScaledVector(a.dir, g.away), way = a.dir.clone().multiplyScalar(-1).setY(-g.nod).normalize(); at.y = hub.y + g.high;
  a.at(0.02, () => maw.place(at, way, g.radius, a.cast.seed)); return { maw, at, way };
};

const DRAFT = sashSpec({ draw: 0.42, hold: -0.12, fade: 0.4, flow: 1, dry: 0.4, wobble: 0.3 });
const LIP = sashSpec({ face: 1, flow: 1, dry: 0.45, wobble: 0.6, draw: 0.6, hold: 0.1, fade: 0.8 });
const BREATH = sashSpec({ draw: 0.13, hold: 0.16, fade: 0.5, dry: 0.3, wobble: 0.35 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const devour: Stage = (a) => {
  const hub = a.target, { rng } = a, hit = a.num.impactAt, slam = LET_GO + DROP; hub.y = a.ground(hub.x, hub.z);
  const { maw, at, way } = gape(a, 2, hub), air = airy(a), gold = golden(a, 'breath', 110), red = autumn(a), dust = motes(a), rocks = floatRocks(a), fallen = debris(a), scour = groundPaint(a, 'mown', 12, '#f2c878', 0.6), glow = a.lamp('#ffcf80'), release = loose(a, 'staff-wind', 2);
  const crest = a.take('crest-breath', () => new Crest('leaves', a.ctx.quality === 'low' ? 64 : 120)), held: Lifted[] = [], up = new THREE.Vector3().crossVectors(way, a.right).normalize(), spot = new THREE.Vector3(); let spill = 0; a.end = 6; if (up.y < 0) up.negate(); a.hunt(slam); const lay = under(hub, () => scour.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed));
  const swirl = (k: number, late: number): void => { // dudakların çevresinde dönen dev vuruş
    const r = GAPE[2].radius * k; LIP.center.copy(at).addScaledVector(way, 1.5 - (1 - k) * 6); LIP.x.copy(a.right); LIP.y.copy(up); air.add(Object.assign(LIP, { r0: r * 1.08, r1: r * 0.8, from: rng.range(0, TAU), sweep: rng.range(1.2, 2.6), rise: 0, width: rng.range(0.25, 1.1), delay: late, spin: 0.5, tone: rng.next(), heat: rng.range(0.2, 0.6), seed: rng.range(0, 9) }));
  };
  const draft = (late: number): void => { // tarladan boğaza yükselen hava
    const s = rng.range(0, TAU), c = Math.cos(s), e = Math.sin(s), r = rng.range(3, 11) * (c * a.dir.x + e * a.dir.z < 0.2 ? NIGH : 1), turn = r * rng.range(0.8, 1.5), i = rng.next(), into = i < 0.62 ? air : i < 0.82 ? red : gold, wide = rng.range(-9, 9);
    p[0].set(hub.x + c * r, 0, hub.z + e * r); p[0].y = a.ground(p[0].x, p[0].z) + 0.15; p[1].set(hub.x + c * r * 0.8 - e * turn, hub.y + rng.range(0.6, 2.4), hub.z + e * r * 0.8 + c * turn); // önce yükün çevresini dolanır
    p[2].copy(hub).lerp(at, 0.45).addScaledVector(a.right, wide).setY(hub.y + rng.range(4, 8)); p[3].copy(at).addScaledVector(way, -5).addScaledVector(a.right, wide * 0.4);
    into.curve(Object.assign(DRAFT, { width: rng.next() < 0.2 ? rng.range(0.5, 1) : rng.range(0.06, 0.3), delay: late, tone: rng.range(0, 0.7), heat: rng.range(0.3, 0.8), seed: rng.range(0, 9) }), ...p);
  };
  const sucked = (n: number, within: number): void => { // yaprak ve saman nefesle yükselir
    for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = rng.range(1, 9), k = rng.range(0.32, 0.6), m = i % 3 ? autumnLeaf(rng, 0.13, 0.32) : STRAW; spot.set(hub.x + Math.cos(s) * r, 0, hub.z + Math.sin(s) * r); spot.y = a.ground(spot.x, spot.z) + 0.3; m.roll = s; dust.fling(m, spot.x, spot.y, spot.z, (at.x - spot.x) * k, 5 + (at.y - spot.y) * k, (at.z - spot.z) * k, rng.range(1.3, 2.2), rng.range(0, within)); }
  };
  a.at(0, () => {
    a.sound('staff_wind_cast', a.origin, 1, 0, 0.75); a.ctx.atmosphere.impulse(hub.x, hub.z, 18, -1.7, 1.2); airAround(a, air, 14, 0.6, 1.1);
    for (let i = 0; i < a.count(26); i++) swirl(rng.range(0.55, 1.2), 0.15 + i * 0.03);
  });
  a.at(0.4, () => {
    for (let i = 0; i < a.count(22); i++) draft(rng.range(0, 0.35)); sucked(70, 0.5);
    for (let i = 0; i < 20; i++) { rocks.center.copy(hub); rocks.add({ angle: rng.range(0, TAU), r0: rng.range(1.5, 3), dr: rng.range(0.6, 2.6), y: 0, climb: rng.range(1.6, 6), speed: rng.range(0.5, 1.1), size: i < 5 ? rng.range(0.3, 0.5) : rng.range(0.08, 0.24), life: 6, turn: rng.range(0, 6), bob: 0.2, delay: rng.range(0, 0.5) }, EARTH[i % 3]!); }
  });
  a.at(hit, () => {
    a.sound('staff_wind_hit', hub, 1, 0, 0.8); a.ctx.cameraFx.shake(0.4, 0.5); a.ctx.cameraFx.punch(6, 0.6); a.impact(hub); a.kick(a.dir, 0.014, 0.4); a.ctx.atmosphere.impulse(hub.x, hub.z, 24, -2.4, LET_GO - hit);
    burst(a, gold, hub, { n: 22, long: [2, 5.5], width: [0.14, 0.5], up: [0.3, 0.95], twist: 0.5, heat: 0.9, fade: 0.5 }); dustRing(a, hub, 26, 7, -7);
    for (const team of ['enemy', 'neutral'] as const) for (const unit of a.ctx.combat.query(hub, a.num.radius, team, [])) if (unit.radius <= HEAVY) { if (a.hunting(unit)) a.hunt(hit); const dx = unit.position.x - hub.x, dz = unit.position.z - hub.z; held.push({ unit, angle: Math.atan2(dz, dx), radius: Math.hypot(dz, dx), high: rng.range(0.75, 1.15) }); }
  });
  for (let i = 0; i < TICKS; i++) a.at(hit + 0.05 + i * 0.36, () => { a.blast(hub, a.num.radius, 0.13, 0); sucked(64, 0.36); burst(a, red, hub, { n: 9, long: [1.6, 4], width: [0.12, 0.4], up: [0.3, 0.9], twist: 0.8, heat: 0.7 }); });
  a.at(LET_GO, () => rocks.release((q, vx, vz, size) => fallen.throw(a.ctx.terrain, q.x, q.y, q.z, vx, 1, vz, size, EARTH[1], rng)));
  a.at(slam - 0.12, () => { // tek nefes: boğazdan hedefe inen sütun
    for (let i = 0; i < a.count(46); i++) {
      const s = rng.range(0, TAU), k = rng.next(), c = Math.cos(s), e = Math.sin(s), foot = 0.4 + 2.2 * k, r = rng.range(1, 4.5), out = rng.range(4, 9);
      p[0].copy(at).addScaledVector(a.right, c * r).addScaledVector(up, e * r); p[2].copy(hub).addScaledVector(a.dir, 1.4).addScaledVector(a.right, c * foot).setY(hub.y + 1 + 1.5 * k); p[1].copy(p[0]).lerp(p[2], 0.55).addScaledVector(a.right, c * 1.6).addScaledVector(up, 2.4 + e * 1.6); p[3].set(hub.x + c * out, hub.y + rng.range(0.2, 1.4), hub.z + e * out);
      (i % 5 < 2 ? air : i % 5 < 4 ? gold : red).curve(Object.assign(BREATH, { width: rng.range(0.15, 0.95), delay: rng.range(0, 0.09), tone: rng.range(0, 0.6), heat: rng.range(0.5, 1.1), seed: rng.range(0, 9) }), ...p);
    }
  });
  a.at(slam, () => {
    a.sound('staff_hit', hub, 1, 0, 0.7); a.ctx.cameraFx.shake(0.8, 0.6); a.ctx.cameraFx.punch(11, 0.7); a.ctx.cameraFx.slowmo(0.25, 0.09); a.kick(a.dir, 0.03, 0.35); a.ctx.atmosphere.impulse(hub.x, hub.z, 26, 3, 1.1); a.blast(hub, a.num.radius, 0.48); a.impact(hub);
    crest.rise = 0.3; crest.stay = 0.16; crest.fall = 0.9; crest.far = 7.5; crest.curl = 1; crest.speed = 3; const turn0 = rng.range(0, 1);
    crest.lay((x, z) => a.ground(x, z), a.cast.seed, (share, o) => { const s = share * TAU, saw = (share * 7 + turn0) % 1, peak = saw < 0.7 ? (saw / 0.7) ** 1.4 : 1 - ((saw - 0.7) / 0.3) ** 1.6; o.ox = Math.cos(s); o.oz = Math.sin(s); o.x = hub.x + o.ox * 1.6; o.z = hub.z + o.oz * 1.6; const nigh = ramp(-(o.ox * a.dir.x + o.oz * a.dir.z), -0.1, 0.8); o.tall = 4.6 * (0.55 + 0.45 * peak) * (1 - 0.72 * nigh); o.delay = rng.range(0, 0.03); o.run = share * TAU * 8; o.curl = 1; o.sweep = 0.4; });
    dustRing(a, hub, 44, 2, 15); scatter(a, hub, { n: 170, out: [1.5, 5], high: 3, away: 9, round: 4, up: [2, 10], life: [1.6, 3.2], within: 0.15 }); burst(a, gold, hub, { n: 26, long: [3, 8], width: [0.2, 0.8], up: [0.05, 0.5], twist: 0.4, heat: 1, fade: 0.6 });
    for (let i = 0; i < 5; i++) { const s = i * 1.26 + rng.range(-0.3, 0.3); a.mark({ kind: 'cut', x: hub.x + Math.cos(s) * 3.4, z: hub.z + Math.sin(s) * 3.4, radius: 2.4, strength: 0.85, angle: s }); }
  });
  a.at(slam + 0.7, () => scatter(a, hub, { n: 90, out: [3, 11], high: 7, away: 1.6, round: 2, up: [-0.6, 1.4], life: [1.8, 3], within: 0.6 }));
  return (t, dt) => {
    if (t < LET_GO) { lay(); rocks.center.copy(hub); } release(t, dt); const quiet = ramp(t, LET_GO - 0.1, LET_GO + 0.2) * (1 - ramp(t, slam - 0.16, slam)), gone = ramp(t, slam + 0.5, a.end - 0.4);
    if (t > hit && t < LET_GO - 0.3) for (spill += dt * 62 * a.rate; spill >= 1; spill--) { draft(0); if (rng.next() < 0.3) swirl(rng.range(0.5, 1.15), 0); }
    maw.open = 0.75 * ramp(t, 0.05, hit - 0.1) + 0.25 * ramp(t, hit, hit + 0.25) - 0.72 * quiet; maw.breath += dt * (t < LET_GO ? 0.75 * ramp(t, 0.1, hit) : t < slam - 0.1 ? 0.05 : -2.6 * (1 - 0.8 * gone)); maw.fade = ramp(t, 0.05, 0.4) * (1 - gone);
    scour.grow = ramp(t, 0.3, hit + 0.4); scour.glow = 0.5 * Math.exp(-Math.max(0, t - slam) * 2) * ramp(t, hit, hit + 0.3); scour.fade = 1 - ramp(t, 4.6, a.end); a.dim(0.3 * ramp(t, 0, 0.6) * (1 - ramp(t, slam - 0.1, slam + 0.6)));
    glow.position.copy(hub).addScaledVector(a.dir, 1); glow.position.y += 3; glow.intensity = 40 * ramp(t, 0.5, hit) * (1 - quiet) * (1 - gone) + 240 * Math.exp(-Math.max(0, t - slam) * 5) * (t > slam ? 1 : 0);
    const high = ramp(t, hit, hit + 0.8) * (1 - part(t, LET_GO + 0.24, slam) ** 2);
    if (t < slam + 0.03) for (const h of held) if (h.unit.alive && !(h.unit as Body).steered) { h.angle += dt * 1.7 * high; h.radius += (2.2 - h.radius) * dt * 1.6 * high; const q = h.unit.position; q.x = hub.x + Math.cos(h.angle) * h.radius; q.z = hub.z + Math.sin(h.angle) * h.radius; q.y = a.ground(q.x, q.z) + LIFT * h.high * high; }
  };
};
const yawn: Stage = (a): Frame => {
  const base = grand('staff-wind', 1, STAFF_WIND.stage)(a), hub = a.target.clone(); hub.y = a.ground(hub.x, hub.z); const { maw } = gape(a, 1, hub);
  return (t, dt) => { base(t, dt); maw.open = ramp(t, 0.1, 0.9); maw.breath += dt * (t < LET_GO ? 0.6 : -1.5); maw.fade = ramp(t, 0.1, 0.6) * (1 - ramp(t, LET_GO + 0.3, LET_GO + 1.6)); };
};
export const STAFF_WIND_HELD: Record<HeldTier, Stage> = { 1: yawn, 2: devour };
