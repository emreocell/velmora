/** Kademenin savaştaki izi: savuruşun, asa mermisinin ve okun üstüne binen boya. Hasar vermez, ses çıkarmaz; asıl vuruş `combat` içindedir. */
import * as THREE from 'three';
import { Act, type Stage } from '../combat/act';
import { ATTACKS, type AttackId } from '../combat/balance';
import { part, TAU } from '../combat/kit';
import { across, aim, type Shot } from '../combat/spells/bow';
import type { GameContext, Weapon } from '../contracts';
import { CELL } from '../fx/particles/atlas';
import { Particles, particleSpec, type ParticleSpec } from '../fx/particles/particles';
import { Strokes, strokeSpec } from '../fx/strokes';
import type { Vitals } from './vitals';

const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
/** `wide` ana kuşağın eni, m; `last` izin havada kalışı, sn. */
interface Look { ink: THREE.Color; edge: THREE.Color; rim: THREE.Color; glow: number; wide: number; last: number }
/** Kademe 2, 3, 4: bulut altını, yaprak ve bal, gece moru. */
const LOOKS: readonly Look[] = [
  { ink: rgb(0.62, 0.34, 0.08), edge: rgb(1.7, 1.15, 0.42), rim: rgb(2.2, 1.65, 0.75), glow: 0.3, wide: 0.2, last: 0.2 },
  { ink: rgb(0.2, 0.36, 0.1), edge: rgb(1.05, 1.2, 0.34), rim: rgb(2.2, 1.6, 0.55), glow: 0.25, wide: 0.42, last: 0.26 },
  { ink: rgb(0.075, 0.05, 0.3), edge: rgb(0.62, 0.42, 1.7), rim: rgb(1.7, 1.5, 2.7), glow: 0.2, wide: 0.72, last: 0.36 },
];
const LEAFY = 3, STARRY = 4;
const STROKES = 160, MOTES = 420;
const brushOf = (a: Act): Strokes => a.take('flourish-strokes', () => new Strokes(STROKES));
const dustOf = (a: Act): Particles => a.take('flourish-motes', () => new Particles(a.ctx.renderer, a.count(MOTES)));

const LEAF = particleSpec({ cell: CELL.leaf, color: new THREE.Color('#a8a03c'), gravity: 0.8, drag: 1.4, drift: 0.7, size: 0.2, endSize: 0.16, flap: 5 });
const STAR = particleSpec({ cell: CELL.ember, color: rgb(2.4, 2.1, 3.2), glow: 1, drag: 2.5, gravity: 0.15, size: 0.13, endSize: 0.02 });
const MOTE_OF = (tier: number): ParticleSpec => (tier === LEAFY ? LEAF : STAR);
const BAND = strokeSpec({ flat: 1 });
const LINE = strokeSpec({ sweep: 0, r1: 0, draw: 0.05, glow: 0.8 });
const UP = new THREE.Vector3(0, 1, 0), CHEST = 1.15, GOLDEN = 2.39996;
const p = new THREE.Vector3(), q = new THREE.Vector3(), last = new THREE.Vector3();

/** İki yıldız arasındaki ince çizgi. */
const link = (brush: Strokes, from: THREE.Vector3, to: THREE.Vector3, delay: number, look: Look): void => {
  LINE.center.copy(from); LINE.x.subVectors(to, from); const length = LINE.x.length(); if (length < 1e-3) return;
  LINE.x.divideScalar(length); LINE.y.copy(UP);
  brush.add(Object.assign(LINE, { r0: length, width: 0.035, delay, hold: look.last * 0.6, fade: look.last * 1.5, ink: look.edge, edge: look.rim }));
};

// ── Kılıç ─────────────────────────────────────────────────────────────────────────────────────────────────

interface Swing { r0: number; r1: number; from: number; sweep: number; draw: number; at: number; x: THREE.Vector3; y: THREE.Vector3 }
const swings = (a: Act, id: string): Swing => {
  const { num: { radius, impactAt }, right, dir } = a;
  if (id === 'sword-3') return { r0: 2.1, r1: 2.75, from: 2.5, sweep: -3.05, draw: 0.08, at: impactAt - 0.07, x: dir.clone(), y: UP.clone().addScaledVector(right, 0.62).normalize() };
  const side = id === 'sword-1' ? 1 : -1;
  return { r0: radius * 0.86, r1: radius * 0.98, from: side > 0 ? -0.25 : Math.PI + 0.25, sweep: side * (Math.PI + 0.35), draw: 0.09, at: 0.05, x: right.clone().addScaledVector(UP, 0.38 * side).normalize(), y: dir.clone().addScaledVector(UP, -0.05).normalize() };
};
/** Yaydan kopan yaprak ve yıldız sayısı; takımyıldızın düğümleri. */
const SHED = 22, NODES = 7;
const edge = (tier: number, look: Look): Stage => (a) => {
  const brush = brushOf(a), dust = dustOf(a), s = swings(a, a.id), centre = a.origin.clone().setY(a.origin.y + CHEST), { rng } = a; a.end = 1.6;
  const on = (k: number, r: number, out: THREE.Vector3): THREE.Vector3 => { const g = s.from + s.sweep * k; return out.copy(centre).addScaledVector(s.x, Math.cos(g) * r).addScaledVector(s.y, Math.sin(g) * r); };
  const band = (grow: number, width: number, delay: number, ink: THREE.Color, rim: THREE.Color, glow: number): void => {
    BAND.center.copy(centre); BAND.x.copy(s.x); BAND.y.copy(s.y);
    brush.add(Object.assign(BAND, { r0: s.r0 + grow, r1: s.r1 + grow, from: s.from, sweep: s.sweep, draw: s.draw, width, delay, hold: 0.03, fade: look.last, ink, edge: rim, glow }));
  };
  a.at(s.at, () => {
    band(0.1, look.wide, 0.006, look.ink, look.edge, look.glow);
    band(0.17, 0.05 + 0.025 * tier, 0, look.edge, look.rim, 0.7);
    if (tier >= LEAFY) band(-look.wide - 0.1, 0.07, 0.03, look.edge, look.rim, 0.6);
    if (tier < LEAFY) return;
    for (let i = 0; i < a.count(SHED); i++) {
      const k = rng.range(0.15, 1), v = Math.sign(s.sweep) * rng.range(1, 4), m = MOTE_OF(tier); on(k, s.r1 + rng.range(-0.5, 0.2), p); on(k + 0.02, s.r1, q).sub(on(k, s.r1, last)).normalize();
      m.roll = i * GOLDEN; dust.fling(m, p.x, p.y, p.z, q.x * Math.abs(v), q.y * Math.abs(v) + 0.4, q.z * Math.abs(v), rng.range(0.4, 1), k * s.draw);
    }
    if (tier < STARRY) return;
    for (let i = 0; i < NODES; i++) {
      const k = 0.18 + (0.8 * i) / (NODES - 1); on(k, s.r1 - look.wide * rng.range(0.15, 0.9), p); STAR.size = rng.range(0.16, 0.26);
      dust.fling(STAR, p.x, p.y, p.z, 0, 0, 0, look.last * 2.4, k * s.draw); if (i) link(brush, last, p, k * s.draw, look); last.copy(p);
    }
  });
  return () => undefined;
};

// ── Asa ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Merminin hızı ve yolu `combat/attacks/shots` ile birdir. */
const BOLT = { speed: 40, pitch: 0.45, sway: 0.3, bend: 3, arch: 0.35, turn: 1.9 };
const COIL = strokeSpec({ draw: 0.05, hold: 0.03, spin: 9 });
const RING = strokeSpec({ draw: 0.1, hold: 0.05, glow: 0.5 });
const freeEnd = (a: Act, shot: Shot, past: number): THREE.Vector3 => (shot.unit ? shot.to.clone() : shot.from.clone().addScaledVector(shot.way, a.reach(shot.from, shot.way, Math.min(a.num.range, shot.length + past))));
const ribbon = (tier: number, look: Look): Stage => (a) => {
  const brush = brushOf(a), dust = dustOf(a), shot = aim(a), side = new THREE.Vector3(), top = new THREE.Vector3(), { rng, num } = a, bow = rng.range(-1, 1) * BOLT.sway, goal = freeEnd(a, shot, 2);
  across(shot.way, side, top);
  const length = shot.from.distanceTo(goal), flies = Math.max(0.05, length / BOLT.speed), lands = num.impactAt + flies, strands = tier >= LEAFY ? 3 : 2, node = new THREE.Vector3().copy(shot.from); a.end = lands + 1.6; let count = 0;
  a.at(lands, () => {
    if (shot.unit) goal.copy(shot.unit.position).setY(shot.unit.position.y + shot.unit.height * 0.6);
    for (let i = 0; i < tier; i++) { RING.center.copy(goal); RING.x.copy(side); RING.y.copy(top); brush.add(Object.assign(RING, { r0: 0.35 + i * 0.26, r1: 0.6 + i * 0.36, from: i * GOLDEN, sweep: (i % 2 ? -1 : 1) * 4.6, width: look.wide * 0.34, delay: i * 0.02, fade: look.last * 1.3, ink: look.ink, edge: i % 2 ? look.rim : look.edge })); }
    if (tier >= LEAFY) for (let i = 0; i < a.count(18); i++) { const g = i * GOLDEN, v = rng.range(1, 4), m = MOTE_OF(tier); m.roll = g; q.copy(side).multiplyScalar(Math.cos(g)).addScaledVector(top, Math.sin(g)); dust.fling(m, goal.x, goal.y, goal.z, q.x * v, q.y * v + 0.8, q.z * v, rng.range(0.5, 1.1)); }
  });
  return (t) => {
    const far = part(t, num.impactAt, lands) * flies * BOLT.speed;
    for (; count * BOLT.pitch < far; count++) {
      const s = (count * BOLT.pitch) / (flies * BOLT.speed), lift = Math.sin(s * Math.PI); p.lerpVectors(shot.from, goal, s).addScaledVector(side, lift * bow * BOLT.bend).addScaledVector(top, lift * BOLT.arch);
      for (let i = 0; i < strands; i++) {
        COIL.center.copy(p); COIL.x.copy(side); COIL.y.copy(top);
        brush.add(Object.assign(COIL, { r0: 0.22 + 0.05 * tier, r1: 0.1 + 0.03 * tier, from: count * BOLT.turn + ((i + 0.5) / strands) * TAU, sweep: 2.6, rise: -BOLT.pitch * 2.4, width: look.wide * 0.3 + 0.03, fade: look.last, ink: look.ink, edge: i ? look.edge : look.rim, glow: look.glow + 0.2 }));
      }
      if (tier < LEAFY || count % 2) continue;
      const m = MOTE_OF(tier); m.roll = count; if (tier === STARRY) STAR.size = rng.range(0.1, 0.2);
      dust.fling(m, p.x + rng.range(-0.2, 0.2), p.y + rng.range(-0.2, 0.2), p.z + rng.range(-0.2, 0.2), rng.range(-0.6, 0.6), rng.range(-0.5, 0.6), rng.range(-0.6, 0.6), rng.range(0.4, 0.9));
      if (tier === STARRY && count % 4 === 0) { if (count) link(brush, node, p, 0, look); node.copy(p); }
    }
  };
};

// ── Yay ───────────────────────────────────────────────────────────────────────────────────────────────────

const ARROW_SPEED = 115;
/** Tüy sırası ve takımyıldız düğümü aralığı, m. */
const BARB = 0.9, STEP = 2.6;
const wake = (tier: number, look: Look): Stage => (a) => {
  const brush = brushOf(a), dust = dustOf(a), shot = aim(a), side = new THREE.Vector3(), top = new THREE.Vector3(), { rng, num } = a, end = freeEnd(a, shot, 3), length = shot.from.distanceTo(end); across(shot.way, side, top); a.end = num.impactAt + length / ARROW_SPEED + 1.4;
  const on = (d: number, out: THREE.Vector3): THREE.Vector3 => out.copy(shot.from).addScaledVector(shot.way, d);
  a.at(0, () => {
    for (let i = 0; i < 2; i++) { LINE.center.copy(shot.from); LINE.x.copy(shot.way); LINE.y.copy(top); brush.add(Object.assign(LINE, { r0: length, r1: i ? 0.06 : 0, width: i ? 0.04 : look.wide * 0.4 + 0.05, draw: length / ARROW_SPEED, hold: 0.05, fade: look.last * 1.4, ink: i ? look.edge : look.ink, edge: i ? look.rim : look.edge, glow: i ? 0.8 : look.glow, delay: 0 })); }
    if (tier === LEAFY) for (let d = 1.2; d < length - 0.5; d += BARB) for (const s of [-1, 1]) { // tüyün dişleri geriye yatar, uca doğru kısalır
      const r = 0.75 * (1 - 0.55 * (d / length)); on(d, LINE.center); LINE.x.copy(shot.way).multiplyScalar(-1).addScaledVector(side, s * 0.75).addScaledVector(top, 0.25).normalize(); LINE.y.copy(shot.way);
      brush.add(Object.assign(LINE, { r0: r, r1: -0.05, width: 0.11, draw: 0.08, hold: 0.02, fade: look.last * 1.2, ink: look.ink, edge: look.edge, glow: look.glow, delay: d / ARROW_SPEED }));
    }
    if (tier === LEAFY) for (let i = 0; i < a.count(16); i++) { on(rng.range(1, length), p); LEAF.roll = i; dust.fling(LEAF, p.x, p.y, p.z, side.x * rng.range(-1.5, 1.5), rng.range(0, 1), side.z * rng.range(-1.5, 1.5), rng.range(0.6, 1.2), p.distanceTo(shot.from) / ARROW_SPEED); }
    if (tier === STARRY) { last.copy(shot.from); for (let d = 1.4, i = 0; d < length; d += STEP * rng.range(0.7, 1.2), i++) { // çizginin çevresinde bir sağa bir sola giden yıldızlar
      on(d, p).addScaledVector(side, (i % 2 ? 1 : -1) * rng.range(0.15, 0.5)).addScaledVector(top, rng.range(-0.3, 0.4)); STAR.size = rng.range(0.16, 0.3);
      dust.fling(STAR, p.x, p.y, p.z, 0, 0, 0, rng.range(0.8, 1.2), d / ARROW_SPEED); link(brush, last, p, d / ARROW_SPEED, look); last.copy(p);
    } }
  });
  return () => undefined;
};

const STAGES: Partial<Record<AttackId, { weapon: Weapon; stage: (tier: number, look: Look) => Stage }>> = {
  'sword-1': { weapon: 'sword', stage: edge }, 'sword-2': { weapon: 'sword', stage: edge }, 'sword-3': { weapon: 'sword', stage: edge },
  'staff-shot': { weapon: 'staff', stage: ribbon }, 'bow-shot': { weapon: 'bow', stage: wake },
};

export class Flourish {
  private readonly live: Act[] = [];
  private readonly off: () => void;
  constructor(ctx: GameContext, vitals: Vitals) {
    this.off = ctx.events.on('spell:cast', ({ id, cast }) => {
      const made = STAGES[id as AttackId]; if (!made) return;
      const tier = vitals.worn[made.weapon], look = LOOKS[tier - 2]; if (!look) return;
      this.live.push(new Act(ctx, cast, id, ATTACKS[id as AttackId], made.stage(tier, look)));
    });
  }
  /** Asıl vuruşla birlikte gerçek süreyle akar. */
  update(realDt: number): void {
    for (const a of this.live) a.update(realDt);
    for (let i = this.live.length; i--;) if (this.live[i]!.done) this.live.splice(i, 1);
  }
  clear(): void { for (const a of this.live) a.dispose(); this.live.length = 0; }
  dispose(): void { this.off(); this.clear(); }
}
