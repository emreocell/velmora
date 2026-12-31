/** Arenaların arazisi: işlevden pişen yükseklik ızgarası ve merkezden uzağa seyrelen, boyalı örgü. */
import { BufferAttribute, BufferGeometry, Group, Mesh, type Vector3 } from 'three';
import type { RegionId, Terrain } from '../../contracts';
import { fbm2, noise2 } from '../../core/noise';
import { HillTerrain } from '../../core/terrain';
import { createTerrainMaterial } from '../../world/terrainMaterial';
import type { LandTextures } from '../../world/vegetation';

export type Shape = (x: number, z: number) => number;
/** Yakın arazinin boyanmış karesi ve uzak dağların başladığı yarıçap, m. */
export const LAND = { half: 520, res: 1024 };
const FAR_FROM = 500, FAR_TO = 3600;
/** Yükseklik ızgarası; dışı doğrudan hesaplanır. */
const GRID = { half: 360, cell: 2 };
const NEAR = { spokes: 192, rings: 110 }, FAR = { spokes: 512, rings: 84 };
/** Bitkiden sonra çizilir: örtülen yer boyanmaz. */
const BEHIND = 800;

export const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Ufuktaki sıradağ. `round` sırtın keskinliğini alır: ağın çizebileceğinden ince doruk olmaz. */
const PEAKS = { from: 520, to: 1900, size: 0.0015, base: 30, high: 620, round: 0.11 };
export function peaks(x: number, z: number, seed: number): number {
  if (x * x + z * z <= PEAKS.from * PEAKS.from) return 0;
  const warp = 160 * noise2(x * 0.0011, z * 0.0011, seed + 5), crest = 1 - Math.hypot(fbm2((x + warp) * PEAKS.size, (z - warp) * PEAKS.size, seed + 9, 3), PEAKS.round) * 1.9 + PEAKS.round * 1.9, range = mix(0.25, 1, smooth(-0.3, 0.45, noise2(x * 0.0009, z * 0.0009, seed + 17)));
  return smooth(PEAKS.from, PEAKS.to, Math.hypot(x, z)) * (PEAKS.base + PEAKS.high * range * Math.max(0, crest) ** 1.9);
}

export class Land implements Terrain {
  readonly normalAt = HillTerrain.prototype.normalAt;
  readonly raycast: (origin: Vector3, dir: Vector3, maxDist: number, out: Vector3) => Vector3 | null = HillTerrain.prototype.raycast;
  private readonly side = (GRID.half * 2) / GRID.cell + 1;
  private readonly grid = new Float32Array(this.side * this.side).fill(NaN);

  /** `exact` yarıçapının içinde ızgaraya değil işlevin kendisine bakılır: hakemle aynı yükseklik. */
  constructor(private readonly shape: Shape, private readonly exact: number, private readonly region: RegionId) {}
  /** Hakem ve oda için yalnız kullanılan köşeleri pişir. İlk okuma da 32 bit olmalı. */
  private corner(k: number, i: number, j: number): number {
    if (Number.isNaN(this.grid[k])) this.grid[k] = this.shape(i * GRID.cell - GRID.half, j * GRID.cell - GRID.half);
    return this.grid[k]!;
  }
  heightAt(x: number, z: number): number {
    if (x * x + z * z < this.exact * this.exact) return this.shape(x, z);
    const u = (x + GRID.half) / GRID.cell, v = (z + GRID.half) / GRID.cell, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= this.side - 1 || j >= this.side - 1) return this.shape(x, z);
    const f = u - i, g = v - j, k = j * this.side + i;
    return (this.corner(k, i, j) * (1 - f) + this.corner(k + 1, i + 1, j) * f) * (1 - g)
      + (this.corner(k + this.side, i, j + 1) * (1 - f) + this.corner(k + this.side + 1, i + 1, j + 1) * f) * g;
  }
  waterAt(): number { return -Infinity; }
  regionAt(): RegionId { return this.region; }
}

/** Eş merkezli halkalardan örülmüş arazi: yakında sık, uzakta seyrek. `sink`: döşemenin altında kalan toprağın inişi. */
function dish(ground: Terrain, radii: readonly number[], spokes: number, sink: Shape): BufferGeometry {
  const at = new Float32Array(radii.length * (spokes + 1) * 3), normal = new Float32Array(at.length), index: number[] = [];
  radii.forEach((r, k) => {
    const step = Math.max(0.6, r * 0.012);
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, n = (k * (spokes + 1) + i) * 3;
      const dx = ground.heightAt(x - step, z) - ground.heightAt(x + step, z), dz = ground.heightAt(x, z - step) - ground.heightAt(x, z + step), l = Math.hypot(dx, 2 * step, dz);
      at.set([x, ground.heightAt(x, z) - sink(x, z), z], n); normal.set([dx / l, (2 * step) / l, dz / l], n);
      if (k && i) { const b = k * (spokes + 1) + i, c = b - spokes - 1; index.push(c - 1, c, b, c - 1, b, b - 1); }
    }
  });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setIndex(index); return g;
}

/** Yalnız ufuktaki dağlar; yakını bulut örten arena için. */
export const farView = (ground: Terrain, land: LandTextures): Group => drawn(ground, land, 0, () => 0, false);
/** Çizilen arazi: boyalı yakın çevre ve harita dışı dağlar. */
export const landView = (ground: Terrain, land: LandTextures, plantRange: number, sink: Shape = () => 0): Group => drawn(ground, land, plantRange, sink, true);
function drawn(ground: Terrain, land: LandTextures, plantRange: number, sink: Shape, close: boolean): Group {
  const near = Array.from({ length: NEAR.rings }, (_, i) => 0.01 + (i / (NEAR.rings - 1)) ** 2.1 * FAR_FROM), far = Array.from({ length: FAR.rings }, (_, i) => FAR_FROM * (FAR_TO / FAR_FROM) ** (i / (FAR.rings - 1)));
  const group = new Group();
  for (const [name, radii, spokes, kind] of [['arena yeri', near, NEAR.spokes, undefined], ['arena dağları', far, FAR.spokes, 'outer']] as const) {
    if (!close && !kind) continue;
    const mesh = new Mesh(dish(ground, radii, spokes, sink), createTerrainMaterial({ land, plantRange, snowLine: 330, ...(kind && { kind }) }));
    mesh.name = name; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = BEHIND; if (kind) mesh.frustumCulled = false; group.add(mesh);
  }
  group.addEventListener('removed', () => { land.a.dispose(); land.b.dispose(); land.land.dispose(); });
  return group;
}
