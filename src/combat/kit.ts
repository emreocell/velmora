/** Büyülerin ortak alet çantası: havuz anahtarları, kaliteye göre sayılar, paylaşılan boya kalıpları. */
import * as THREE from 'three';
import { Arrow } from '../fx/arrow';
import { Bolt, type BoltLook } from '../fx/bolt/bolt';
import { Seal } from '../fx/bolt/seal';
import { ImpactFrame, Shock } from '../fx/bolt/shock';
import { CloudRings } from '../fx/cloud-rings';
import { Crystals } from '../fx/crystals';
import { BLAZE_LOOK, Funnel, GALE_LOOK, WIND_LOOK } from '../fx/funnel';
import { CELL } from '../fx/particles/atlas';
import { Debris } from '../fx/particles/debris';
import { Particles, particleSpec, type ParticleSpec } from '../fx/particles/particles';
import { Shards } from '../fx/shards';
import { Stain, type StainKind } from '../fx/stain';
import { Strokes } from '../fx/strokes';
import { Tongues } from '../fx/tongues';
import { Tool, type Act } from './act';

export const TAU = Math.PI * 2;
export const ramp = (t: number, a: number, b: number): number => THREE.MathUtils.smoothstep(t, a, b);
/** a'da 0, b'de 1; doğrusal. */
export const part = (t: number, a: number, b: number): number => THREE.MathUtils.clamp((t - a) / (b - a), 0, 1);

/** Yer boyası hedefin altında yürür: hedef bu kadar kayınca yeniden serilir, m */
const STRAY = 0.3;
export const under = (at: THREE.Vector3, lay: () => void): (() => void) => { const was = new THREE.Vector3(Infinity, 0, 0); return () => { if (was.distanceToSquared(at) < STRAY * STRAY) return; was.copy(at); lay(); }; };

const MOTES = 2600;
export const motes = (a: Act): Particles => a.take('motes', () => new Particles(a.ctx.renderer, a.count(MOTES)));
export const strokes = (a: Act): Strokes => a.take('strokes', () => new Strokes(220));
export const tongues = (a: Act): Tongues => a.take('tongues', () => new Tongues(360));
export const crystals = (a: Act): Crystals => a.take('crystals', () => new Crystals(420));
export const moltenGlass = (a: Act): Crystals => a.take('molten', () => new Crystals(90, 2.4));
export const arrow = (a: Act): Arrow => a.take('arrow', () => new Arrow());
export const windFunnel = (a: Act): Funnel => a.take('funnel-wind', () => new Funnel(WIND_LOOK));
export const fireFunnel = (a: Act): Funnel => a.take('funnel-fire', () => new Funnel(BLAZE_LOOK));
export const galeFunnel = (a: Act): Funnel => a.take('funnel-gale', () => new Funnel(GALE_LOOK));
export const stain = (a: Act, kind: StainKind, radius: number, tint?: string): Stain => a.take(`stain-${kind}-${radius}-${tint ?? ''}`, () => new Stain(kind, radius, tint));
export const debris = (a: Act): Debris => a.take('debris', () => { const d = new Debris(a.count(90), a.ctx.rng.fork('debris')); return new Tool(d, d.object, () => d.dispose(), () => d.clear(), (dt) => d.update(dt)); }).tool;
export const bolt = (a: Act, key: string, look?: BoltLook, points = 1400): Bolt => a.take(`bolt-${key}`, () => { const b = new Bolt(look, points); return new Tool(b, b.object, () => b.dispose(), () => b.set(0)); }).tool;
export const seal = (a: Act, radius: number, light: string, edge: string): Seal => a.take(`seal-${radius}-${light}`, () => { const s = new Seal(radius, light, edge); return new Tool(s, s.object, () => s.dispose(), () => s.update(0, 0, 0)); }).tool;
export const shock = (a: Act, radius: number, light: string, dust: string): Shock => a.take(`shock-${radius}-${light}`, () => { const s = new Shock(radius, light, dust); return new Tool(s, s.object, () => s.dispose(), () => s.update(-1)); }).tool;
export const impactFrame = (a: Act): ImpactFrame => a.take('impact', () => { const f = new ImpactFrame(); return new Tool(f, f.object, () => f.dispose(), () => { f.object.visible = false; }); }).tool;
export const shards = (a: Act): Shards => a.take('shards', () => new Shards(24));
export const cloudRings = (a: Act, radius: number): CloudRings => a.take(`cloud-rings-${radius}`, () => new CloudRings(radius));

const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
const ink = (c: string): THREE.Color => new THREE.Color(c);
/** Yaprağın ve sapın güneşe karşıyken tuttuğu ışığın yarısı */
const LIT = 0.4;
/** Paylaşılan tanecik kalıpları; `fling` öncesi yalnız boy, dönüş ve örtü değiştirilir. */
export const MOTE = {
  dust: particleSpec({ cell: CELL.wisp, color: ink('#dcc3a0'), drag: 1.8, gravity: 0.2, alpha: 0.45, size: 0.5, endSize: 1.9, stretch: 0.05 }),
  smoke: particleSpec({ color: ink('#a08a94'), drag: 0.9, gravity: -0.5, drift: 0.6, alpha: 0.4, size: 0.8, endSize: 3.4 }),
  steam: particleSpec({ color: rgb(1.3, 1.16, 1.12), drag: 1.5, gravity: -0.12, drift: 0.5, alpha: 0.5, size: 1, endSize: 4.5 }),
  ember: particleSpec({ cell: CELL.ember, color: rgb(3.4, 0.95, 0.18), gravity: -1.2, drag: 1.1, glow: 1, drift: 0.6, size: 0.07, endSize: 0.02 }),
  ash: particleSpec({ cell: CELL.fleck, color: ink('#4c3540'), gravity: 0.7, drag: 1.3, drift: 0.9, size: 0.14, endSize: 0.09 }),
  leaf: particleSpec({ cell: CELL.leaf, color: ink('#7f9440'), gravity: 0.9, drag: 0.7, drift: 0.7, size: 0.26, endSize: 0.22, flap: 5, glow: LIT }),
  chip: particleSpec({ cell: CELL.chip, color: rgb(0.8, 1.5, 1.8), gravity: 9, drag: 0.5, size: 0.3, endSize: 0.18 }),
  flake: particleSpec({ cell: CELL.flake, color: rgb(1.7, 1.9, 2.2), gravity: 0.5, drag: 1.2, drift: 0.5, size: 0.14, endSize: 0.1 }),
  rime: particleSpec({ cell: CELL.wisp, color: rgb(0.92, 0.96, 1.12), drag: 1.6, gravity: 0.1, drift: 0.4, alpha: 0.45, size: 0.4, endSize: 2, stretch: 0.04 }),
  straw: particleSpec({ cell: CELL.straw, color: ink('#d9ab4e'), drag: 0.5, gravity: 0.6, drift: 0.8, size: 0.4, endSize: 0.3, alpha: 0.95, glow: LIT }),
  sleet: particleSpec({ cell: CELL.spark, color: rgb(1.7, 1.75, 1.9), drag: 0.2, gravity: 0.6, stretch: 0.03, size: 0.16, endSize: 0.12, alpha: 0.9 }),
  spark: particleSpec({ cell: CELL.spark, color: rgb(2.6, 1.9, 5), gravity: 9, drag: 1, glow: 1, stretch: 0.035, size: 0.1, endSize: 0.02 }),
} satisfies Record<string, ParticleSpec>;
