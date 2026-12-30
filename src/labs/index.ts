/** Deney sahnesi sunucusu: lab.html?lab=<ad>&q=high&seed=1&terrain=hills|flat. Oyunun geri kalanı olmadan tek modül çalıştırır. */
import { Solids } from '../core/solids';
import * as THREE from 'three';
import { modelLoader } from '../core/modelLoader';
import type { Combatant, GameContext, GameEvents, Lab, MarkInput, Quality, Rng } from '../contracts';

export const makeRng = (seed: number): Rng => {
  let s = seed >>> 0;
  const next = (): number => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, range: (a, b) => a + (b - a) * next(), fork: (l) => { let h = seed ^ 0x9e3779b9; for (const c of l) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193); return makeRng(h); } };
};

const query = new URLSearchParams(location.search);
const name = query.get('lab') ?? '';
const labs = import.meta.glob<{ default: Lab }>(['./*.ts', '!./index.ts']);

async function main(): Promise<void> {
  const load = labs[`./${name}.ts`];
  if (!load) { document.body.innerHTML = `<pre style="color:#fff">${Object.keys(labs).join('\n') || 'lab yok'}</pre>`; return; }
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
  document.getElementById('app')!.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 4000);
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  const hills = query.get('terrain') === 'hills';
  const h = (x: number, z: number): number => (hills ? 6 * Math.sin(x * 0.013) * Math.cos(z * 0.011) + 2.2 * Math.sin(x * 0.041 + z * 0.03) : 0);
  const handlers = new Map<string, Set<(e: never) => void>>();
  const units = new Set<Combatant>();
  const calls: string[] = [];
  const markCanvas = new THREE.DataTexture(new Uint8Array(512 * 512 * 4), 512, 512);
  markCanvas.magFilter = markCanvas.minFilter = THREE.LinearFilter;
  const SIZE = 256;
  const paint = (m: MarkInput): void => {
    const d = markCanvas.image.data as Uint8Array; const ch = { scorch: 0, glass: 0, crater: 0, frost: 1, cut: 2, wet: 3 }[m.kind];
    const r = (m.radius / SIZE) * 512, cx = (m.x / SIZE + 0.5) * 512, cy = (m.z / SIZE + 0.5) * 512;
    for (let y = Math.max(0, cy - r | 0); y < Math.min(512, cy + r); y++) for (let x = Math.max(0, cx - r | 0); x < Math.min(512, cx + r); x++) {
      const k = 1 - Math.hypot(x - cx, y - cy) / r; if (k > 0) { const i = (y * 512 + x) * 4 + ch; d[i] = Math.max(d[i]!, Math.min(1, k * 2) * m.strength * 255); }
    }
    markCanvas.needsUpdate = true;
  };
  const marksLog: MarkInput[] = [];
  const loader = modelLoader(); const texLoader = new THREE.TextureLoader();
  const ctx: GameContext = {
    solids: new Solids(),
    scene, camera, renderer, quality: (query.get('q') as Quality) ?? 'high', lang: 'tr', rng: makeRng(Number(query.get('seed') ?? 1)),
    events: {
      on: (k, f) => { const s = handlers.get(k) ?? new Set(); s.add(f as never); handlers.set(k, s); return () => s.delete(f as never); },
      emit: (k, e: GameEvents[typeof k]) => { calls.push(`event:${k}`); handlers.get(k)?.forEach((f) => f(e as never)); },
    },
    terrain: {
      heightAt: h, waterAt: () => -Infinity, regionAt: () => null,
      normalAt: (x, z, o) => o.set(h(x - 0.5, z) - h(x + 0.5, z), 1, h(x, z - 0.5) - h(x, z + 0.5)).normalize(),
      raycast: (o, d, max, out) => { for (let t = 0; t < max; t += 0.25) { out.copy(d).multiplyScalar(t).add(o); if (out.y <= h(out.x, out.z)) return out; } return null; },
    },
    marks: {
      texture: markCanvas, origin: { x: -SIZE / 2, z: -SIZE / 2 }, size: SIZE, add: (m) => { marksLog.push(m); paint(m); },
      sample: (x, z, kind) => marksLog.reduce((a, m) => (m.kind === kind ? Math.max(a, m.strength * Math.max(0, 1 - Math.hypot(x - m.x, z - m.z) / m.radius)) : a), 0),
      serialize: () => JSON.stringify(marksLog), restore: (s) => (JSON.parse(s) as MarkInput[]).forEach((m) => { marksLog.push(m); paint(m); }),
    },
    atmosphere: { darken: 0, tint: new THREE.Color(1, 1, 1), gather: { x: 0, z: 0, amount: 0 }, flash: 0, wind: { x: 1, z: 0.3, strength: 0.6 }, impulse: () => { calls.push('impulse'); }, rain: 0, hour: 17.5 },
    cameraFx: { shake: () => { calls.push('shake'); }, slowmo: () => { calls.push('slowmo'); }, punch: () => { calls.push('punch'); }, desaturate: () => { calls.push('desaturate'); } },
    combat: {
      register: (c) => { units.add(c); return () => units.delete(c); },
      query: (p, r, team, out) => { out.length = 0; for (const u of units) if (u.alive && u.team === team && u.position.distanceTo(p) <= r + u.radius) out.push(u); return out; },
      blast: (p, r, d) => { for (const u of units) { const l = u.position.distanceTo(p); if (u.alive && l <= r + u.radius) u.hit({ ...d, amount: d.amount * (1 - 0.6 * Math.min(1, l / r)), point: u.position.clone(), dir: u.position.clone().sub(p).normalize() }); } },
    },
    audio: { play: (id) => { calls.push(`audio:${id}`); }, duck: () => { calls.push('duck'); } },
    loadModel: async (u) => (await loader.loadAsync(u)).scene,
    loadTexture: async (u, o) => { const t = await texLoader.loadAsync(u); if (o?.srgb !== false) t.colorSpace = THREE.SRGBColorSpace; if (o?.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; },
  };

  const lab = (await load()).default;
  const run = await lab.start({ ctx, query, setView: (p, l, fov = 50) => { camera.position.set(...p); camera.fov = fov; camera.updateProjectionMatrix(); camera.lookAt(...l); } });
  let time = 0; let frozen = false;
  const step = (dt: number): void => { time += dt; run.update(dt, time); };
  const draw = (): void => { const r = run as { render?(): void }; if (r.render) r.render(); else renderer.render(scene, camera); };
  /** `t` anına gider. reset() varsa geriye de gidilebilir; yoksa sayfa yeniden açılmalı. */
  const seek = (t: number): void => {
    frozen = true;
    if (t < time) { if (!run.reset) throw new Error('reset() yok, geri gidilemez'); run.reset(); time = 0; }
    while (time < t - 1e-6) step(Math.min(1 / 60, t - time));
    draw();
  };
  const bench = (frames = 120): number => { const gl = renderer.getContext(); const px = new Uint8Array(4); const a = performance.now(); for (let i = 0; i < frames; i++) { step(1 / 60); draw(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); } return (performance.now() - a) / frames; };
  const stats = (): object => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, log: [...new Set(calls)] });
  Object.assign(window, { __lab: { ready: true, seek, stats, bench, duration: lab.duration } });
  let last = performance.now();
  renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (frozen) return; step(dt); if (run.reset && time > lab.duration) { run.reset(); time = 0; } draw(); });
}
main().catch((e: unknown) => { console.error(e); Object.assign(window, { __lab: { error: String(e instanceof Error ? e.stack : e) } }); });
