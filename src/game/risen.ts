/** Basamak anı: elementin mührü kahramanın elinde çizilir, çevresinde basamak kadar yıldız yanar ve söner. Savaşı durdurmaz, hasar vermez. */
import * as THREE from 'three';
import { Act, type Stage } from '../combat/act';
import type { Row } from '../combat/balance';
import { TAU } from '../combat/kit';
import type { Element, GameContext } from '../contracts';
import { CELL } from '../fx/particles/atlas';
import { Particles, particleSpec } from '../fx/particles/particles';
import { Strokes, strokeSpec } from '../fx/strokes';
import type { Player } from '../player';

/** Anın süresi, sn; mühür bu sürede çizilir, parlar, dağılır. */
export const RISE = 0.8;
const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
interface Dye { ink: THREE.Color; edge: THREE.Color; spark: THREE.Color; cell: number }
const DYES: Record<Element, Dye> = {
  fire: { ink: rgb(0.95, 0.13, 0.02), edge: rgb(2.3, 0.74, 0.1), spark: rgb(3, 1.3, 0.35), cell: CELL.ember },
  frost: { ink: rgb(0.3, 0.75, 1.35), edge: rgb(1.6, 2.3, 2.8), spark: rgb(1.5, 2.3, 3), cell: CELL.ember },
  wind: { ink: rgb(0.45, 0.8, 0.28), edge: rgb(1.9, 2.1, 0.9), spark: rgb(0.62, 0.72, 0.2), cell: CELL.leaf },
  storm: { ink: rgb(0.72, 0.42, 1.8), edge: rgb(2.2, 1.8, 3), spark: rgb(1.9, 1.5, 3.2), cell: CELL.ember },
};
/** Mührün yarıçapı, m. */
const WIDE = 0.62, STROKES = 48, MOTES = 60, SPARKS = 26;
const ROW: Row = { weapon: null, element: null, damage: 0, mana: 0, cooldown: 0, radius: WIDE, range: 0, impactAt: 0, duration: RISE, stagger: 0, push: 0, stop: 0 };

/** Mühür elin bu kadar üstünde durur, kahramanın sırtı örtmez, m. Çizgiler boyadır: gündüz de renkleri kalır. */
const LIFT = 0.24, WIDTH = 0.15;
const LINE = strokeSpec({ sweep: 0, glow: 0.12 }), RING = strokeSpec({ glow: 0.12 });
/** Çemberden kopup dışa savrulan kıvrımlar. */
const CURLS = 7;
const SPARK = particleSpec({ cell: CELL.ember, glow: 1, drag: 2.2, gravity: -0.4, size: 0.12, endSize: 0.02 });

/** Mührün kendi düzleminde çizim araçları; ölçü birimi yarıçaptır. */
interface Hand { line(x0: number, y0: number, x1: number, y1: number, bend: number, at: number, wide?: number): void; arc(r0: number, r1: number, from: number, sweep: number, at: number, wide?: number): void }
const ZIGZAG = [[0.12, 0.72], [-0.24, 0.06], [0.2, 0.1], [-0.12, -0.72]] as const;
const EMBLEMS: Record<Element, (h: Hand) => void> = {
  fire: (h) => { for (const s of [-1, 1]) { h.line(0, -0.55, 0, 0.72, s * 0.34, 0.08); h.line(0, -0.42, 0, 0.18, s * 0.15, 0.2, 0.7); h.line(s * 0.32, -0.42, s * 0.44, 0.36, s * 0.12, 0.16, 0.8); } },
  frost: (h) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + TAU / 4, c = Math.cos(a), s = Math.sin(a); h.line(0, 0, c * 0.74, s * 0.74, 0, 0.06); for (const k of [-1, 1]) h.line(c * 0.44, s * 0.44, Math.cos(a + k * 0.42) * 0.66, Math.sin(a + k * 0.42) * 0.66, 0, 0.2, 0.7); } },
  wind: (h) => { for (let i = 0; i < 3; i++) { h.arc(0.06, 0.74, (i / 3) * TAU, 3.5, 0.06); h.arc(0.3, 0.78, (i / 3) * TAU + 0.5, 1.7, 0.2, 0.6); } },
  storm: (h) => { for (let i = 0; i < 3; i++) { const [x0, y0] = ZIGZAG[i]!, [x1, y1] = ZIGZAG[i + 1]!; h.line(x0, y0, x1, y1, 0, 0.05 + i * 0.05, 0.62); h.line(x0 + 0.24, y0 - 0.12, x1 + 0.24, y1 - 0.12, 0, 0.1 + i * 0.05, 0.3); } },
};

const stage = (element: Element, rank: number, player: Player): Stage => (a) => {
  const { ctx, rng } = a, dye = DYES[element], brush = a.take('risen-strokes', () => new Strokes(STROKES)), dust = a.take('risen-motes', () => new Particles(ctx.renderer, a.count(MOTES)));
  const hold = player.body.tip(new THREE.Vector3()), home = hold.clone(), now = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(); ctx.camera.matrixWorld.extractBasis(x, y, z); home.y += LIFT;
  const place = (u: number, v: number, out: THREE.Vector3): THREE.Vector3 => out.copy(home).addScaledVector(x, u * WIDE).addScaledVector(y, v * WIDE);
  const timing = (delay: number, wide: number): object => ({ delay, draw: 0.16, hold: 0.22, fade: Math.max(0.1, RISE - 0.38 - delay), width: WIDTH * wide, ink: dye.ink, edge: dye.edge });
  const hand: Hand = {
    line: (x0, y0, x1, y1, bend, at, wide = 1) => {
      const length = Math.hypot(x1 - x0, y1 - y0); place(x0, y0, LINE.center); LINE.x.copy(x).multiplyScalar((x1 - x0) / length).addScaledVector(y, (y1 - y0) / length); LINE.y.crossVectors(z, LINE.x);
      brush.add(Object.assign(LINE, { r0: length * WIDE, r1: -bend * WIDE }, timing(at, wide)));
    },
    arc: (r0, r1, from, sweep, at, wide = 1) => { RING.center.copy(home); RING.x.copy(x); RING.y.copy(y); brush.add(Object.assign(RING, { r0: r0 * WIDE, r1: r1 * WIDE, from, sweep, spin: 0.5 * Math.sign(sweep) }, timing(at, wide))); },
  };
  a.end = RISE * 2;
  a.at(0, () => {
    hand.arc(1, 1, 0.4, 3.4, 0, 1.1); hand.arc(1, 1.02, 3.5, 3.5, 0.05, 1.1); hand.arc(1.12, 1.16, 3.4, -4.4, 0.06, 0.4); EMBLEMS[element](hand);
    for (let i = 0; i < CURLS; i++) hand.arc(1.04, rng.range(1.35, 1.75), (i / CURLS) * TAU + rng.range(-0.2, 0.2), rng.range(0.7, 1.2), 0.12 + rng.range(0, 0.12), rng.range(0.5, 1));
    // Çemberin üstünde kaçıncı basamaksa o kadar yıldız.
    SPARK.color.copy(dye.edge); SPARK.cell = CELL.ember; SPARK.size = 0.26;
    for (let i = 0; i < rank; i++) { const g = TAU / 4 - (i - (rank - 1) / 2) * 0.42; place(Math.cos(g) * 1.12, Math.sin(g) * 1.12, now); dust.fling(SPARK, now.x, now.y, now.z, 0, 0.25, 0, RISE, 0.1 + i * 0.05); }
    SPARK.color.copy(dye.spark); SPARK.cell = dye.cell; SPARK.size = 0.13;
    for (let i = 0; i < a.count(SPARKS); i++) { const g = rng.range(0, TAU), v = rng.range(1, 3.2), c = Math.cos(g), s = Math.sin(g); place(c * 0.9, s * 0.9, now); SPARK.roll = g; dust.fling(SPARK, now.x, now.y, now.z, (x.x * c + y.x * s) * v, (x.y * c + y.y * s) * v + 0.6, (x.z * c + y.z * s) * v, rng.range(0.35, RISE), 0.26); }
  });
  return () => { brush.shift.copy(player.body.tip(now)).sub(hold); };
};

let serial = 0;
const zero = new THREE.Vector3(), ahead = new THREE.Vector3(0, 0, -1);
export const risen = (ctx: GameContext, player: Player, element: Element, rank: number): Act =>
  new Act(ctx, { origin: player.position, target: zero, dir: ahead, seed: ++serial, power: 1 }, 'risen', ROW, stage(element, rank, player));
