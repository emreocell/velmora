/** Komşu kıvılcım: yıldırım değdiği yerden en yakın düşmana atlar, her durakta yeri çatlatır. Son biçimde dört durağa gider, her durakta mor halkalı küçük bir şimşek ağacı diker. */
import * as THREE from 'three';
import type { Combatant } from '../../../contracts';
import { glintSpec } from '../../../fx/brush/glints';
import { LightTree, type LineShape, type TreeShape } from '../../../fx/brush/light-tree';
import { sashSpec } from '../../../fx/brush/sash';
import type { Stage } from '../../act';
import { MOTE, TAU, motes, ramp } from '../../kit';
import { burst, glints, golden, groundPaint, violet } from '../brushes';
import { hubOf, wideOf } from './common';

const FROM = 0.14;
/** Duraktan durağa geçen süre ve en uzun atlayış */
const HOP = 0.13;
const LEAP = 9.5;
const HOPS = { usual: 2, last: 4 } as const;
/** Her durağın hasar payı; son biçimde az komşu da üçüncü basamaktakinden sert vurulur */
const BITE = { usual: 0.5, last: 0.35 } as const;
/** Hat bu aralıkla yeniden çizilir, sn */
const FLICKER = 0.07;
const STAYS = { usual: 0.55, last: 1 } as const;
const HEART = 0.55;
const CRACK = 3;
const MAIN: LineShape = { width: 0.34, end: 0.24, rough: 0.11, tone: 0 };
const TWIN: LineShape = { width: 0.17, end: 0.1, rough: 0.17, tone: 1 };
const THREAD: LineShape = { width: 0.1, end: 0.06, rough: 0.24, tone: 0 };
const FEELER: LineShape = { width: 0.12, end: 0, rough: 0.16, tone: 0 };
const SPRIG: TreeShape = { long: 0.95, width: 0.26, levels: 3, spread: 0.9, rough: 0.4, violet: 0.35 };
const HOOP = sashSpec({ face: 0.3, dry: 0.3, wrap: true, wobble: 0.08, draw: 0.22, hold: 0.2, fade: 0.5 });
const SPARK = glintSpec({ ease: 0.2 });
const UP = new THREE.Vector3(0, 1, 0);
const p = new THREE.Vector3();
const q = new THREE.Vector3();
interface Stop { point: THREE.Vector3; foot: THREE.Vector3; at: number }

export const leaping = (last: boolean): Stage => (a) => {
  const arc = a.take('light-tree', () => new LightTree()), stars = glints(a), gold = golden(a, 'near', 170), sky = violet(a), dust = motes(a), glow = a.lamp('#ffc26a'), cracks = Array.from({ length: last ? 3 : 2 }, () => groundPaint(a, 'star', CRACK, '#ffb03c', 1.6, 7));
  const { rng } = a, hub = hubOf(a), wide = wideOf(a), start = hub.at.clone(), stays = last ? STAYS.last : STAYS.usual, stops: Stop[] = [], met = new Set<Combatant>(), found: Combatant[] = []; if (hub.grounded) start.y += 1.1; a.end = 3.6; let drawn = 0, closing = FROM + stays;
  a.at(0, () => { for (const u of a.ctx.combat.query(start, 1.4, 'enemy', found)) met.add(u); }); // büyünün vurduğu sayılmaz, komşusuna atlar
  const land = (t: number, u: Combatant | null): void => {
    const from = stops.at(-1)?.point ?? start, point = u ? u.position.clone() : from.clone(); if (u) point.y += u.height * HEART; else { const s = rng.range(0, TAU); point.x += Math.cos(s) * wide * 0.8; point.z += Math.sin(s) * wide * 0.8; point.y = a.ground(point.x, point.z) + 0.05; }
    const foot = point.clone(); foot.y = a.ground(point.x, point.z); const n = stops.push({ point, foot, at: t }) - 1; closing = t + stays;
    if (n < cracks.length && point.y - foot.y < 3) { cracks[n]!.place(a.ctx.terrain, foot.x, foot.z, a.cast.seed + n); a.mark({ kind: 'scorch', x: foot.x, z: foot.z, radius: last ? 1.8 : 1.2, strength: last ? 1 : 0.75 }); if (last) a.mark({ kind: 'glass', x: foot.x, z: foot.z, radius: 0.9, strength: 0.7 }); }
    a.sound('sword_storm_hit', point, 0.5 - n * 0.06, 0, 1.25 + n * 0.12); a.ctx.cameraFx.shake(0.12, 0.12); burst(a, gold, foot, { n: 14, long: [0.6, 2], width: [0.03, 0.12], up: [0.15, 0.9], twist: 0.1, tone: 0.8, heat: 0.7, fade: 0.32 });
    for (let i = 0; i < a.count(24); i++) { const s = rng.range(0, TAU), v = rng.range(0.6, 3.4); SPARK.at.copy(point).add(q.set(rng.range(-0.5, 0.5), rng.range(-0.6, 0.6), rng.range(-0.5, 0.5))); SPARK.velocity.set(Math.cos(s) * v, rng.range(-0.4, 2.6), Math.sin(s) * v); stars.add(Object.assign(SPARK, { size: rng.range(0.05, 0.17), tall: rng.range(1.2, 2.2), life: rng.range(0.3, 1.1), delay: rng.range(0, 0.25) })); }
    for (let i = 0; i < a.count(8); i++) { const s = rng.range(0, TAU); MOTE.dust.roll = s; dust.fling(MOTE.dust, foot.x, foot.y + 0.1, foot.z, Math.cos(s) * 3, rng.range(0.4, 1.6), Math.sin(s) * 3, rng.range(0.5, 1.1)); }
    for (let i = 0; i < (last ? 5 : 2); i++) { const r = rng.range(0.9, 1.7); HOOP.center.copy(foot).setY(foot.y + rng.range(0.4, 1.8)); HOOP.x.set(1, rng.range(-0.3, 0.3), 0).normalize(); HOOP.y.set(0, rng.range(-0.3, 0.3), 1).normalize(); (i % 2 ? gold : sky).add(Object.assign(HOOP, { r0: r * 0.6, r1: r, from: rng.range(0, TAU), sweep: rng.range(3, 5), rise: rng.range(-0.1, 0.4), width: i % 2 ? 0.08 : rng.range(0.14, 0.26), spin: 2.4, delay: i * 0.05, tone: i % 2 ? 0.4 : -0.2, heat: 0.8, seed: rng.range(0, 9) })); }
    if (u) { met.add(u); p.subVectors(point, from); a.hurt(u, last ? BITE.last : BITE.usual, p.x, p.z, 1.5); }
  };
  const next = (): Combatant | null => { const from = stops.at(-1)?.point ?? start; let best: Combatant | null = null, near = Infinity; for (const u of a.ctx.combat.query(from, LEAP, 'enemy', found)) { const d = u.position.distanceTo(from); if (u.alive && !met.has(u) && d < near && a.sees(from, u)) { best = u; near = d; } } return best; };
  for (let i = 0; i < (last ? HOPS.last : HOPS.usual); i++) a.at(FROM + i * HOP, () => { const u = next(); if (u || i < 2) land(FROM + i * HOP, u); }); // komşu yoksa toprağa iner
  const draw = (t: number): void => {
    arc.begin(); let from = start;
    for (const s of stops) {
      MAIN.width = 0.2 + 0.2 * Math.exp(-(t - s.at) * 3); arc.line(from, s.point, MAIN, rng); arc.line(from, s.point, TWIN, rng); if (last) arc.line(from, s.point, THREAD, rng);
      for (let i = 0; i < 3; i++) { const k = rng.range(0, TAU), r = rng.range(0.7, 1.7); q.set(s.foot.x + Math.cos(k) * r, 0, s.foot.z + Math.sin(k) * r); q.y = a.ground(q.x, q.z); FEELER.tone = i ? 0 : 1; arc.line(s.point, q, FEELER, rng); }
      if (last) { p.copy(UP).add(q.set(rng.range(-0.3, 0.3), 0, rng.range(-0.3, 0.3))).normalize(); arc.tree(s.point, p, SPRIG, rng); }
      from = s.point;
    }
    arc.commit();
  };
  return (t) => {
    const live = stops.length > 0, gone = ramp(t, closing - 0.15, closing + 0.3); if (live && t - drawn >= FLICKER && gone < 0.5) { drawn = t; draw(t); }
    arc.reveal = live ? 1 : 0; arc.fade = 1 - gone; arc.power = 1 + 0.5 * Math.exp(-(t - drawn) * 22); arc.wide = 1;
    stops.forEach((s, i) => { const c = cracks[i]; if (!c) return; const age = t - s.at; c.grow = ramp(age, 0, 0.14); c.glow = 1.5 * Math.exp(-age * (last ? 0.9 : 1.6)); c.fade = 1 - ramp(t, 2.4, a.end); });
    const lit = stops.at(-1); if (lit) glow.position.copy(lit.point); glow.intensity = live ? (last ? 34 : 22) * (1 - gone) : 0;
  };
};
