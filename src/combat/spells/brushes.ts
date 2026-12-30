/** Rüzgâr, yıldırım ve özel vuruşların ortak fırçaları; hepsi havuzdan gelir. */
import * as THREE from 'three';
import { FloatRocks } from '../../fx/brush/float-rocks';
import { Glints } from '../../fx/brush/glints';
import { GroundPaint, type GroundKind } from '../../fx/brush/ground-paint';
import { AIR as AIRY, AMBER, GOLD, INK, JADE, LEAF, Sashes, VIOLET, sashSpec, type SashSpec } from '../../fx/brush/sash';
import { Funnel } from '../../fx/funnel';
import type { Act } from '../act';
import { TAU } from '../kit';

export const jade = (a: Act): Sashes => a.take('sash-jade', () => new Sashes(JADE, 180));
export const leaf = (a: Act): Sashes => a.take('sash-leaf', () => new Sashes(LEAF, 140));
export const amber = (a: Act): Sashes => a.take('sash-amber', () => new Sashes(AMBER, 200));
export const violet = (a: Act): Sashes => a.take('sash-violet', () => new Sashes(VIOLET, 160));
export const golden = (a: Act, key: string, capacity: number, segments = 48): Sashes => a.take(`sash-gold-${key}`, () => new Sashes(GOLD, capacity, segments));
export const airy = (a: Act): Sashes => a.take('sash-air', () => new Sashes(AIRY, 150, 64));
/** Mürekkep koyusu vuruşlar: ışığın kenarı. */
export const inky = (a: Act): Sashes => a.take('sash-ink', () => { const s = new Sashes(INK, 110); for (const m of s.object.children) m.renderOrder -= 0.5; return s; });
export const glints = (a: Act): Glints => a.take('glints', () => new Glints(420));
export const jadeFunnel = (a: Act): Funnel => a.take('funnel-jade', () => new Funnel({ dark: '#4d8a78', light: '#fff2cf', hot: '#ffd070', glow: 0 }));
export const groundPaint = (a: Act, kind: GroundKind, radius: number, tint: string, heat = 1, arms = 9): GroundPaint => a.take(`ground-${kind}-${radius}-${tint}`, () => new GroundPaint(kind, radius, tint, heat, arms));
export const floatRocks = (a: Act): FloatRocks => a.take('float-rocks', () => new FloatRocks(26, a.ctx.rng.fork('float-rocks')));

const AIR = sashSpec({ face: -0.5, draw: 0.3, hold: -0.05, fade: 0.4, flow: 1, dry: 0.6, heat: 0.25 });
/** Kahramanın çevresinde dönen hava: ayakta doğar, omuza çıkar. */
export const airAround = (a: Act, into: Sashes, n: number, seconds: number, wide = 1): void => {
  for (let i = 0; i < a.count(n); i++) {
    const { rng } = a, r = rng.range(1, 1.9) * wide; AIR.center.copy(a.origin).setY(a.origin.y + rng.range(0.05, 0.5));
    into.add(Object.assign(AIR, { r0: r * 1.25, r1: r, from: rng.range(0, TAU), sweep: rng.range(2.2, 4.2), rise: rng.range(0.3, 1.5), width: rng.range(0.05, 0.18) * wide, spin: 1.5, delay: rng.range(0, seconds), floor: a.origin.y - 0.2, seed: rng.range(0, 9), tone: rng.next() * 0.4 } satisfies Partial<SashSpec>));
  }
};

const LICK = sashSpec({ draw: 0.13, hold: 0.02, fade: 0.38, dry: 0.3, heat: 1 });
const p0 = new THREE.Vector3(), p1 = new THREE.Vector3(), p2 = new THREE.Vector3(), p3 = new THREE.Vector3();
export interface Burst { n: number; /** Boy aralığı, m */ long: readonly [number, number]; width: readonly [number, number]; /** 0 yere yatık, 1 dik */ up: readonly [number, number]; twist: number; tone?: number; heat?: number; spread?: number; fade?: number }
/** Yerden taç yaprağı gibi açılan fırça vuruşları. */
export const burst = (a: Act, into: Sashes, at: THREE.Vector3, b: Burst): void => {
  const n = a.count(b.n);
  for (let i = 0; i < n; i++) {
    const { rng } = a, s = ((i + rng.range(-0.4, 0.4)) / n) * TAU, l = rng.range(...b.long), up = rng.range(...b.up), c = Math.cos(s), e = Math.sin(s), flat = Math.sqrt(Math.max(0.05, 1 - up * up)), tw = b.twist * rng.range(0.6, 1.3), foot = rng.range(0, 0.6);
    p0.set(at.x + c * foot, at.y + 0.05, at.z + e * foot); p1.set(at.x + c * l * 0.35 * flat, at.y + l * up * 0.55, at.z + e * l * 0.35 * flat);
    p2.set(at.x + (c * flat - e * tw * 0.35) * l * 0.75, at.y + l * up * 0.95, at.z + (e * flat + c * tw * 0.35) * l * 0.75); p3.set(at.x + (c * flat - e * tw) * l, at.y + l * up * 0.9 + 0.1, at.z + (e * flat + c * tw) * l);
    into.curve(Object.assign(LICK, { width: rng.range(...b.width), delay: rng.range(0, 0.07), tone: b.tone ?? rng.next(), heat: (b.heat ?? 1) * rng.range(0.7, 1.2), fade: (b.fade ?? 0.38) * rng.range(0.8, 1.3), seed: rng.range(0, 9), wobble: 0.05 * l * (b.spread ?? 0.4), curl: 0 } satisfies Partial<SashSpec>), p0, p1, p2, p3);
  }
};
