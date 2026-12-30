/** Büyü sınamaları için ekransız dünya: her çağrıyı günlüğe yazar, ekran kartı kaynaklarını sayar. Yalnız sınamalar kullanır. */
import * as THREE from 'three';
import type { Combatant, Damage, GameContext, GameEvents, MarkInput } from '../contracts';
import { createRng } from '../core/rng';
import { Solids } from '../core/solids';

const inert = (): unknown => new Proxy(function none() { /* çizim yok */ }, { get: (_t, k) => (k === Symbol.toPrimitive ? () => 0 : inert()), apply: () => inert(), set: () => true });
export const stubCanvas = (): void => { Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: inert }) } }); };

export class Puppet implements Combatant {
  readonly team = 'enemy'; readonly radius = 0.5; readonly height = 1.8; readonly maxHp = 1e6; hp = 1e6; taken = 0; readonly alive = true;
  constructor(readonly id: string, readonly position: THREE.Vector3) {}
  hit(d: Damage): void { this.taken += d.amount; this.hp -= d.amount; }
}

export interface TestWorld { ctx: GameContext; log: string[]; units: Puppet[]; damage: Damage[]; marks: MarkInput[]; events: Map<string, unknown[]> }

export const testWorld = (seed = 1): TestWorld => {
  const log: string[] = [], units: Puppet[] = [], damage: Damage[] = [], marks: MarkInput[] = [], events = new Map<string, unknown[]>(), handlers = new Map<string, Set<(e: never) => void>>();
  const say = (name: string) => (...a: unknown[]): void => { log.push(`${name}:${a.map((x) => (typeof x === 'number' ? x.toFixed(3) : typeof x === 'string' ? x : '')).join(',')}`); };
  const renderer = new Proxy({ capabilities: { isWebGL2: true, maxTextureSize: 4096 }, domElement: { width: 640, height: 360 } } as Record<string, unknown>, { get: (t, k) => (k in t ? t[k as string] : k === 'getRenderTarget' ? () => null : () => undefined) });
  const strike = (u: Puppet, d: Damage): void => { u.hit(d); damage.push(d); log.push(`hasar:${u.id},${d.amount.toFixed(3)},${d.element ?? '-'}`); };
  const ctx: GameContext = {
    scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), renderer: renderer as unknown as THREE.WebGLRenderer, quality: 'low', lang: 'tr', rng: createRng(seed), solids: new Solids(),
    events: {
      on: (k, f) => { const s = handlers.get(k) ?? new Set(); s.add(f as never); handlers.set(k, s); return () => s.delete(f as never); },
      emit: (k, e: GameEvents[typeof k]) => { log.push(`olay:${k}`); events.set(k, [...(events.get(k) ?? []), e]); handlers.get(k)?.forEach((f) => f(e as never)); },
    },
    terrain: { heightAt: () => 0, normalAt: (_x, _z, o) => o.set(0, 1, 0), waterAt: () => -Infinity, regionAt: () => null, raycast: () => null },
    marks: {
      texture: new THREE.Texture(), origin: { x: -128, z: -128 }, size: 256, add: (m) => { marks.push({ ...m }); log.push(`iz:${m.kind},${m.x.toFixed(2)},${m.z.toFixed(2)}`); },
      sample: (x, z, kind) => marks.reduce((a, m) => (m.kind === kind && Math.hypot(x - m.x, z - m.z) < m.radius ? Math.max(a, m.strength) : a), 0), serialize: () => '', restore: () => undefined,
    },
    atmosphere: { darken: 0, tint: new THREE.Color(1, 1, 1), gather: { x: 0, z: 0, amount: 0 }, flash: 0, wind: { x: 1, z: 0, strength: 0.5 }, impulse: say('itme'), rain: 0, hour: 12 },
    cameraFx: { shake: say('sarsıntı'), slowmo: say('yavaş'), punch: say('açı'), desaturate: say('gri') },
    combat: {
      register: () => () => undefined,
      query: (p, r, team, out) => { out.length = 0; if (team === 'enemy') for (const u of units) if (u.position.distanceTo(p) <= r + u.radius) out.push(u); return out; },
      blast: (p, r, d) => { for (const u of units) if (u.position.distanceTo(p) <= r + u.radius) strike(u, { ...d, point: u.position.clone(), dir: u.position.clone().sub(p).normalize() }); },
    },
    audio: { play: (id) => { log.push(`ses:${id}`); }, duck: say('kıs') },
    loadModel: () => Promise.reject(new Error('sınamada model yok')), loadTexture: () => Promise.reject(new Error('sınamada doku yok')),
  };
  return { ctx, log, units, damage, marks, events };
};

type Disposable = THREE.EventDispatcher<{ dispose: object }>;
const isTexture = (v: unknown): v is THREE.Texture => v instanceof THREE.Texture;

/** Sahnedeki bütün geometri, malzeme ve dokuları izler; dönen işlev bırakılmayanların sayısını verir. */
export const watchLeaks = (scene: THREE.Scene): (() => number) => {
  const open = new Set<Disposable>();
  const watch = (o: Disposable): void => { if (open.has(o)) return; open.add(o); o.addEventListener('dispose', () => open.delete(o)); };
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    watch(o.geometry as unknown as Disposable);
    for (const m of [o.material].flat() as THREE.Material[]) {
      watch(m as unknown as Disposable);
      for (const v of [...Object.values(m), ...Object.values(m instanceof THREE.ShaderMaterial ? m.uniforms : {}).map((u) => (u as THREE.IUniform).value as unknown)]) if (isTexture(v)) watch((v.renderTarget ?? v) as unknown as Disposable);
    }
  });
  return () => open.size;
};

/** Sahnedeki bütün köşe verisinin parmak izi. */
export const fingerprint = (scene: THREE.Scene): number => {
  let h = 17;
  scene.traverse((o) => { if (o instanceof THREE.Mesh) for (const a of Object.values((o.geometry as THREE.BufferGeometry).attributes)) { const d = (a as THREE.BufferAttribute).array; for (let i = 0; i < d.length; i++) h = (Math.imul(h, 31) + Math.round(d[i]! * 1000)) | 0; } });
  return h;
};
