/** Var olan büyünün sahnesini büyütür: aynı sahne koşar, parçalarına yazdığı ölçüler yolda çarpılır. */
import * as THREE from 'three';
import type { CrystalSpec } from '../../../fx/crystals';
import type { Part } from '../../../fx/lanes';
import type { ParticleSpec } from '../../../fx/particles/particles';
import { Stain, type StainKind } from '../../../fx/stain';
import type { StrokeSpec } from '../../../fx/strokes';
import type { TongueSpec } from '../../../fx/tongues';
import type { Act, Stage } from '../../act';
import type { SpellId } from '../../balance';
import { aim } from '../bow';
import { ICE_LIGHT, blocksEye } from './waves';

/** `hero`: her şey büyücünün çevresinde açılır. `hub`: hedefin çevresindekiler açılır, eldekiler olduğu gibi kalır. `line`: yalnız en büyür, yol ve yeri aynı kalır. */
type Growth = 'hero' | 'hub' | 'line';
const GROWTH: Record<SpellId, Growth> = {
  'sword-fire': 'hero', 'sword-frost': 'line', 'sword-wind': 'hero', 'sword-storm': 'hub', 'staff-fire': 'hub', 'staff-frost': 'hub', 'staff-wind': 'hub', 'staff-storm': 'hub', 'bow-fire': 'hub', 'bow-frost': 'hub', 'bow-wind': 'line', 'bow-storm': 'line',
};
/** Tanecik alan kadar değil, bu üsle büyür: iri tane oyuncak durur */
const GRAIN = 0.45;
/** Yakın büyüde yükseklik değişmez: kuşak göğüste kalır */
const TALL: Record<Growth, boolean> = { hero: false, hub: true, line: false };

/** Nesnenin kendisi çalışır, yalnız verilen yöntemler araya girer. */
const over = <T extends object>(tool: T, methods: Partial<Record<keyof T, unknown>>): T => new Proxy(tool, { get: (t, k) => (k in methods ? methods[k as keyof T] : Reflect.get(t, k)) });
/** Kalıbın alanlarını çağrı boyunca değiştirir; kalıp paylaşıldığı için sonra geri koyar. */
const lend = <T extends object>(spec: T, change: Partial<T>, use: (spec: T) => void): void => {
  const first: Partial<T> = {}; for (const k in change) first[k] = spec[k]; use(Object.assign(spec, change)); Object.assign(spec, first);
};

export const enlarge = (id: SpellId, stage: Stage, k: number): Stage => (a) => {
  const growth = GROWTH[id], tall = TALL[growth], hub = growth === 'hub' ? (a.num.weapon === 'bow' ? aim(a).to.clone() : a.num.weapon === 'staff' ? a.target : a.target.clone()) : a.origin.clone(), low = growth === 'hub' ? a.ground(hub.x, hub.z) : a.origin.y, floor = (): number => (a.num.weapon === 'staff' ? hub.y : low), grain = k ** GRAIN, center = new THREE.Vector3();
  const near = (x: number, z: number): boolean => growth === 'hero' || (growth === 'hub' && Math.hypot(x - hub.x, z - hub.z) <= Math.hypot(x - a.origin.x, z - a.origin.z));
  const x = (v: number): number => hub.x + (v - hub.x) * k, z = (v: number): number => hub.z + (v - hub.z) * k, y = (v: number): number => (tall ? floor() + (v - floor()) * k : v);

  type Lift = (part: never) => object;
  const LIFTS: Record<string, Lift> = {
    strokes: (brush: { add(s: StrokeSpec): void }) => over(brush, { add: (s: StrokeSpec) => {
      const here = near(s.center.x, s.center.z), long = s.sweep || here ? k : 1; center.copy(s.center); if (here) s.center.set(x(center.x), y(center.y), z(center.z));
      lend(s, { r0: s.r0 * long, r1: s.r1 * long, width: s.width * k }, (t) => brush.add(t)); s.center.copy(center);
    } }),
    tongues: (flames: { add(s: TongueSpec): void }) => over(flames, { add: (s: TongueSpec) => {
      if (near(s.x, s.z)) lend(s, { x: x(s.x), y: y(s.y), z: z(s.z), vx: s.vx * k, vy: s.vy * k, vz: s.vz * k, length: s.length * k, width: s.width * k }, (t) => flames.add(t)); else flames.add(s);
    } }),
    crystals: (ice: { add(s: CrystalSpec): void; flash: THREE.Vector4 }) => over(ice, { add: (s: CrystalSpec) => {
      if (blocksEye(a, near(s.x, s.z) ? x(s.x) : s.x, near(s.x, s.z) ? z(s.z) : s.z, s.length * k)) return; if (!ice.flash.w) ice.flash.set(hub.x, floor() + a.num.radius * 0.5, hub.z, ICE_LIGHT);
      if (near(s.x, s.z)) lend(s, { x: x(s.x), y: y(s.y), z: z(s.z), length: s.length * k, width: s.width * k }, (t) => ice.add(t)); else lend(s, { length: s.length * grain, width: s.width * grain }, (t) => ice.add(t));
    } }),
    motes: (dust: { fling(...n: Fling): void; orbit(...n: Orbit): void }) => over(dust, {
      fling: (s: ParticleSpec, px: number, py: number, pz: number, vx: number, vy: number, vz: number, life: number, delay = 0) => {
        if (near(px, pz)) lend(s, { size: s.size * grain, endSize: s.endSize * grain }, (t) => dust.fling(t, x(px), y(py), z(pz), vx * k, vy * grain, vz * k, life, delay)); else dust.fling(s, px, py, pz, vx, vy, vz, life, delay);
      },
      orbit: (s: ParticleSpec, px: number, py: number, pz: number, angle: number, radius: number, out: number, rise: number, turn: number, life: number, delay = 0) => lend(s, { size: s.size * grain, endSize: s.endSize * grain }, (t) => dust.orbit(t, x(px), y(py), z(pz), angle, radius * k, out * k, rise * k, turn, life, delay)),
    }),
    'funnel-wind': (well: { shape(...n: [number, number, number, number]): void }) => over(well, { shape: (height: number, foot: number, mouth: number, lean: number) => well.shape(height * k, foot * k, mouth * k, lean * k) }),
  };
  const take = <T extends Part>(key: string, make: () => T): T => {
    const [kind, shape, size, tint] = key.split('-'); if (kind === 'stain') { const r = Number((Number(size) * k).toFixed(2)); return a.take(`stain-${shape}-${r}-${tint}`, () => new Stain(shape as StainKind, r, tint || undefined)) as unknown as T; }
    const part = a.take(key, make), lift = LIFTS[key]; return lift ? lift(part as never) as T : part;
  };
  /** İzler de büyür; etki alanını dolduran iz zaten kademenin satırından büyüktür. */
  const mark: Act['mark'] = (m) => { const here = near(m.x, m.z); a.mark({ ...m, x: here ? x(m.x) : m.x, z: here ? z(m.z) : m.z, radius: Math.max(m.radius, Math.min(m.radius * k, a.num.radius)) }); };
  return stage(over(a, { take, mark }));
};

type Fling = [ParticleSpec, number, number, number, number, number, number, number, number?];
type Orbit = [ParticleSpec, number, number, number, number, number, number, number, number, number, number?];
