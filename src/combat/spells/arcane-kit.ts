/** Ateş ve buz büyülerinin ortak parçaları ve sık kurulan şekilleri. */
import * as THREE from 'three';
import { Aurora } from '../../fx/arcane/aurora';
import { Billows, type BillowKind } from '../../fx/arcane/billow';
import { Brush, bow, brushSpec, type BrushSpec, type InkKind } from '../../fx/arcane/brush';
import { GroundPaint, type GroundKind } from '../../fx/arcane/ground-paint';
import { Orb } from '../../fx/arcane/orb';
import { Petals, petalSpec, type LeafKind, type PetalSpec } from '../../fx/arcane/petals';
import { Sails } from '../../fx/arcane/sails';
import { Sigil, type SigilKind } from '../../fx/arcane/sigil';
import { Spires } from '../../fx/arcane/spires';
import { Tracery } from '../../fx/arcane/tracery';
import type { Act } from '../act';
import { TAU } from '../kit';

export const UP = new THREE.Vector3(0, 1, 0);
export const EAST = new THREE.Vector3(1, 0, 0);
export const SOUTH = new THREE.Vector3(0, 0, 1);
export const GOLDEN = 2.39996;

export const petals = (a: Act, kind: LeafKind): Petals => a.take(`petals-${kind}`, () => new Petals(180, kind, undefined, a.ctx.renderer));
export const billows = (a: Act, kind: BillowKind): Billows => a.take(`billows-${kind}`, () => new Billows(200, kind));
export const brushes = (a: Act, kind: InkKind): Brush => a.take(`brush-${kind}`, () => new Brush(260, kind));
export const groundPaint = (a: Act, kind: GroundKind, radius: number): GroundPaint => a.take(`ground-${kind}-${radius}`, () => new GroundPaint(kind, radius));
export const sigil = (a: Act, kind: SigilKind, radius: number): Sigil => a.take(`sigil-${kind}-${radius}`, () => new Sigil(kind, radius));
export const sails = (a: Act): Sails => a.take('sails', () => new Sails(200));
export const spires = (a: Act): Spires => a.take('spires', () => new Spires(240));
export const tracery = (a: Act): Tracery => a.take('tracery', () => new Tracery(24));
export const aurora = (a: Act): Aurora => a.take('aurora', () => new Aurora());
export const orb = (a: Act): Orb => a.take('orb', () => new Orb());

const LEAF_BASE = { length: 1, width: 0.4, lean: 0.4, bend: 0.8, tip: -0.6, cup: 0.35, delay: 0, grow: 0.3, stay: 0.6, fade: 0.6, heat: 1 };
const LEAF = petalSpec(LEAF_BASE);
const SWOOSH_BASE = { width: 0.4, delay: 0, draw: 0.18, hold: 0.05, fade: 0.35, heat: 1, fray: 0.7, lift: 0 };
const SWOOSH = brushSpec(SWOOSH_BASE);
const eye = new THREE.Vector3();
const flat = new THREE.Vector3();

/** Çiçeğin bir halkası: yapraklar arkadan öne eklenir, öndekiler arkadakini örter. `yieldFront` kameraya bakan yaprakları yatırıp kısaltır, içerideki görünür. */
export const whorl = (a: Act, to: Petals, hub: THREE.Vector3, n: number, turn: number, gap: number, form: Partial<PetalSpec>, vary = 0.16, yieldFront = 0): void => {
  const { rng } = a; a.ctx.camera.getWorldPosition(eye).sub(hub).setY(0).normalize();
  const angles = Array.from({ length: n }, (_, i) => turn + ((i + rng.range(-0.22, 0.22)) / n) * TAU).sort((p, q) => Math.cos(p) * eye.x + Math.sin(p) * eye.z - Math.cos(q) * eye.x - Math.sin(q) * eye.z);
  for (const s of angles) {
    Object.assign(LEAF, LEAF_BASE, form); const k = rng.range(1 - vary, 1 + vary); LEAF.out.set(Math.cos(s), 0, Math.sin(s)); LEAF.up.copy(UP); LEAF.root.copy(hub).addScaledVector(LEAF.out, gap); LEAF.root.y = Math.max(LEAF.root.y, a.ground(LEAF.root.x, LEAF.root.z) - 0.1);
    LEAF.length *= k; LEAF.width *= rng.range(0.9, 1.12); LEAF.lean += rng.range(-0.1, 0.1); LEAF.tip *= rng.range(0.6, 1.4); LEAF.delay += rng.range(0, 0.06); LEAF.stay *= rng.range(0.85, 1.2);
    const front = yieldFront * Math.max(0, Math.cos(s) * eye.x + Math.sin(s) * eye.z); LEAF.length *= 1 - 0.45 * front; LEAF.lean += (1.35 - LEAF.lean) * 0.6 * front; to.add(LEAF);
  }
};

/** Yerden kıvrılarak yükselen S vuruşu: duman, alev, kırağı soluğu. */
export const plume = (a: Act, to: Brush, x: number, y: number, z: number, high: number, sway: number, form: Partial<BrushSpec>): void => {
  const { rng } = a, s = rng.range(0, TAU), c = Math.cos(s) * sway, n = Math.sin(s) * sway, k = rng.range(0.7, 1.3); Object.assign(SWOOSH, SWOOSH_BASE, form);
  SWOOSH.a.set(x, y, z); SWOOSH.b.set(x + c * k, y + high * 0.35, z + n * k); SWOOSH.c.set(x - c, y + high * 0.65, z - n); SWOOSH.d.set(x + c * 0.4, y + high * k, z + n * 0.4); to.add(SWOOSH);
};

/** İki nokta arasında yere yakın akan vuruş; `swing` ortada yana, `high` yukarı kaçar. */
export const skate = (a: Act, to: Brush, from: THREE.Vector3, end: THREE.Vector3, high: number, swing: number, form: Partial<BrushSpec>): void => {
  Object.assign(SWOOSH, SWOOSH_BASE, form); SWOOSH.a.copy(from); SWOOSH.d.copy(end); SWOOSH.b.lerpVectors(from, end, 0.35).addScaledVector(a.right, swing); SWOOSH.c.lerpVectors(from, end, 0.7).addScaledVector(a.right, swing * 0.6); for (const v of [SWOOSH.a, SWOOSH.b, SWOOSH.c, SWOOSH.d]) v.y += high; to.add(SWOOSH);
};

/** Bir noktanın çevresinde dolanan hilal; `tilt` düzlemin yatıklığı. */
export const orbitStroke = (to: Brush, center: THREE.Vector3, axis: number, tilt: number, r0: number, r1: number, from: number, sweep: number, rise: number, form: Partial<BrushSpec>): void => {
  const x = eye.set(Math.cos(axis), 0, Math.sin(axis)), y = flat.set(-Math.sin(axis) * Math.cos(tilt), Math.sin(tilt), Math.cos(axis) * Math.cos(tilt)); to.add(bow(Object.assign(SWOOSH, SWOOSH_BASE, form), center, x, y, r0, r1, from, sweep, rise));
};
