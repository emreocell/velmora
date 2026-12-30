/** Basamağın boyalı parçalara kattığı boy: yaprak, fırça, kuşak, sütun, pencere, ışık hattı ve yer boyası göbeğin çevresinde açılır, eldekiler olduğu gibi kalır. */
import * as THREE from 'three';
import type { BillowSpec } from '../../../fx/arcane/billow';
import type { BrushSpec } from '../../../fx/arcane/brush';
import type { PetalSpec } from '../../../fx/arcane/petals';
import type { SailSpec } from '../../../fx/arcane/sails';
import type { SpireSpec } from '../../../fx/arcane/spires';
import type { TracerySpec } from '../../../fx/arcane/tracery';
import type { FloatRocks } from '../../../fx/brush/float-rocks';
import type { GlintSpec } from '../../../fx/brush/glints';
import type { LineShape } from '../../../fx/brush/light-tree';
import type { SashSpec } from '../../../fx/brush/sash';
import type { Part } from '../../../fx/lanes';
import type { Rng, Terrain } from '../../../contracts';
import type { Stage } from '../../act';
import type { SpellId } from '../../balance';
import { aim } from '../bow';

/** `hero` büyücünün, `hub` hedefin çevresinde açılır; `line` yalnız kalınlaşır; `flat` hedefte ama göğe doğru uzamadan. */
type Way = 'hero' | 'hub' | 'line' | 'flat';
const WAYS: Record<SpellId, Way> = {
  'sword-fire': 'hero', 'sword-frost': 'line', 'sword-wind': 'hero', 'sword-storm': 'flat', 'staff-fire': 'hub', 'staff-frost': 'hub', 'staff-wind': 'hub', 'staff-storm': 'flat', 'bow-fire': 'hub', 'bow-frost': 'hub', 'bow-wind': 'line', 'bow-storm': 'flat',
};
/** Kahramandan göbeğe giden yolun bu payları arasında büyüme sıfırdan tama çıkar */
const FROM = 0.3, FULL = 0.6;
/** Göbekten bu kadar uzaktaki ufuk hatları büyümez, m */
const FAR = 45;

type Rock = Parameters<FloatRocks['add']>[0];
const over = <T extends object>(tool: T, methods: Record<string, unknown>): T => new Proxy(tool, { get: (t, k) => (k in methods ? methods[k as string] : Reflect.get(t, k)) });
/** Kalıp paylaşılır: alanlar çağrı boyunca değişir, sonra geri konur. */
const lend = <T extends object>(spec: T, change: Partial<T>, use: (spec: T) => void): void => {
  const first: Partial<T> = {}; for (const k in change) first[k] = spec[k]; use(Object.assign(spec, change)); Object.assign(spec, first);
};
const SPOTS = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

export const grow = (id: SpellId, stage: Stage, k: number): Stage => (a) => {
  const path = WAYS[id], hero = a.origin, hub = path === 'hero' ? hero.clone() : (a.num.weapon === 'bow' ? aim(a).to.clone() : a.num.weapon === 'staff' ? a.target : a.target.clone()), tall = path === 'hub';
  /** O noktadaki büyüme, 1..k */
  const at = (x: number, z: number): number => {
    if (path === 'hero') return k; const there = Math.hypot(x - hub.x, z - hub.z); if (there > FAR) return 1;
    const here = Math.hypot(x - hero.x, z - hero.z); return 1 + (k - 1) * THREE.MathUtils.smoothstep(here / Math.max(0.01, here + there), FROM, FULL);
  };
  /** Noktayı göbekten uzağa taşır; yerden yüksekliğini yeni yerinde korur. */
  const move = (p: THREE.Vector3, slot: number): THREE.Vector3 => {
    const out = SPOTS[slot]!.copy(p); if (path === 'line') return out; const g = at(p.x, p.z), high = p.y - a.ground(p.x, p.z); if (g === 1) return out;
    out.x = hub.x + (p.x - hub.x) * g; out.z = hub.z + (p.z - hub.z) * g; out.y = a.ground(out.x, out.z) + high * (tall ? g : 1); return out;
  };
  const up = (g: number): number => (tall ? g : 1), long = (g: number): number => (path === 'line' ? 1 : g);

  const petals = (to: { add(s: PetalSpec): void }): object => ({ add: (s: PetalSpec) => { const g = at(s.root.x, s.root.z); lend(s, { root: move(s.root, 0), length: s.length * long(g), width: s.width * g }, (t) => to.add(t)); } });
  const brush = (to: { add(s: BrushSpec): void }): object => ({ add: (s: BrushSpec) => { const g = at(s.d.x, s.d.z); lend(s, { a: move(s.a, 0), b: move(s.b, 1), c: move(s.c, 2), d: move(s.d, 3), width: s.width * g }, (t) => to.add(t)); } });
  const billows = (to: { add(s: BillowSpec): void }): object => ({ add: (s: BillowSpec) => { const g = at(s.x, s.z), p = move(SPOTS[1].set(s.x, s.y, s.z), 0); lend(s, { x: p.x, y: p.y, z: p.z, size: s.size * g, endSize: s.endSize * g }, (t) => to.add(t)); } });
  const sash = (to: { add(s: SashSpec): void; curve(s: SashSpec, ...p: THREE.Vector3[]): void }): object => ({
    add: (s: SashSpec) => { const g = at(s.center.x, s.center.z), l = long(g); lend(s, { center: move(s.center, 0), r0: s.r0 * l, r1: s.r1 * l, rise: s.rise * up(g), width: s.width * g }, (t) => to.add(t)); },
    curve: (s: SashSpec, p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3, e: THREE.Vector3) => lend(s, { width: s.width * at(e.x, e.z) }, (t) => to.curve(t, move(p, 0), move(q, 1), move(r, 2), move(e, 3))),
  });
  const light = (to: { line(p: THREE.Vector3, q: THREE.Vector3, s: LineShape, rng: Rng): void }): object => ({ line: (p: THREE.Vector3, q: THREE.Vector3, s: LineShape, rng: Rng) => { const g = at(q.x, q.z); lend(s, { width: s.width * g, end: s.end * g }, (t) => to.line(move(p, 0), move(q, 1), t, rng)); } });
  const ONES: Record<string, (part: never) => object> = {
    sails: (to: { add(s: SailSpec): void }) => ({ add: (s: SailSpec) => { const g = at(s.root.x, s.root.z); lend(s, { root: move(s.root, 0), high: s.high * g, width: s.width * long(g), belly: s.belly * g }, (t) => to.add(t)); } }),
    spires: (to: { add(s: SpireSpec): void }) => ({ add: (s: SpireSpec) => { const g = at(s.root.x, s.root.z); lend(s, { root: move(s.root, 0), high: s.high * g, width: s.width * g }, (t) => to.add(t)); } }),
    tracery: (to: { add(s: TracerySpec): void }) => ({ add: (s: TracerySpec) => { const g = at(s.root.x, s.root.z); lend(s, { root: move(s.root, 0), half: s.half * g }, (t) => to.add(t)); } }),
    glints: (to: { add(s: GlintSpec): void }) => ({ add: (s: GlintSpec) => { const g = at(s.at.x, s.at.z); lend(s, { at: move(s.at, 0), size: s.size * g }, (t) => to.add(t)); } }),
    aurora: (to: { place(...n: [THREE.Vector3, number, number, number, number]): void }) => ({ place: (p: THREE.Vector3, middle: number, sweep: number, radius: number, high: number) => to.place(p, middle, sweep, radius * k, high * k) }),
    'float-rocks': (to: FloatRocks) => ({ add: (o: Rock, color: THREE.Color) => { const g = at(to.center.x, to.center.z); to.add({ ...o, r0: o.r0 * g, dr: o.dr * g, climb: o.climb * up(g), size: o.size * g }, color); } }),
    'funnel-jade': (to: { shape(...n: [number, number, number, number]): void }) => ({ shape: (height: number, foot: number, mouth: number, lean: number) => to.shape(height * k, foot * k, mouth * k, lean * k) }),
  };
  const KINDS: Record<string, (part: never) => object> = { petals, brush, billows, sash, light };
  /** Yer boyası bütünüyle ölçeklenir; diski büyümüş yerin eğimine oturur. */
  const paint = (part: Part & { place(terrain: Terrain, x: number, z: number, seed: number, turn?: number): void }): object => {
    part.object.scale.set(k, 1, k);
    return { place: (terrain: Terrain, x: number, z: number, seed: number, turn?: number) => part.place(over(terrain, { heightAt: (px: number, pz: number) => terrain.heightAt(x + (px - x) * k, z + (pz - z) * k) }), x, z, seed, turn) };
  };
  const take = <T extends Part>(key: string, make: () => T): T => {
    const kind = key.split('-')[0]!; if (kind === 'ground' || kind === 'sigil') { const wide = a.take(`${key}@${k}`, make); return path === 'line' ? wide : over(wide, paint(wide as never) as Record<string, unknown>); }
    const part = a.take(key, make), lift = ONES[key] ?? KINDS[kind]; return lift ? over(part, lift(part as never) as Record<string, unknown>) : part;
  };
  return stage(over(a, { take }));
};
