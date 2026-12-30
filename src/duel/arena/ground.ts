/** Halka Tepesi: ortası dümdüz taş halka, çevresi çayır, aşağıda ekin vadisi, ufukta sıradağ. Yükseklik ve örtü tek yerden okunur. */
import { BufferAttribute, BufferGeometry, Group, Mesh } from 'three';
import type { Terrain } from '../../contracts';
import { fbm2, noise2 } from '../../core/noise';
import { HillTerrain } from '../../core/terrain';
import { createTerrainMaterial } from '../../world/terrainMaterial';
import { bakeLand, pointMaps } from '../../world/vegetation';

/** Oyuncunun gidebildiği yarıçap ve taş halkanın dış kenarı, m. */
export const FLOOR = { walk: 18, stone: 19.6 };
/** Uzak işaretlerin düzlükleri: kuzeyde yarık kubbe, güneyde kule. */
export const MOUNDS = { dome: { x: -34, z: -172, y: 9, r: 26 }, tower: { x: 62, z: 196, y: 2, r: 20 } } as const;
const SEED = 41;
/** Halka çevresindeki sırt, yamacın bittiği yer ve düşüşü, m. */
const HILL = { lip: 21, shoulder: 38, foot: 210, fall: 34 }, ROLL = { size: 0.0062, high: 13 }, KNOLL = { size: 0.045, high: 1.5 };
/** `round` sırtın keskinliğini alır: ağın çizebileceğinden ince doruk olmaz. */
const PEAKS = { from: 520, to: 1900, size: 0.0015, base: 30, high: 620, round: 0.11 };
/** Taş levhanın altında kalan toprak bu kadar iner, m. */
const UNDER = 0.12;
/** Yakın arazinin boyanmış karesi ve uzak dağların başladığı yarıçap, m. */
const LAND = { half: 520, res: 1024 }, FAR_FROM = 500, FAR_TO = 3600;
/** Yükseklik ızgarası; dışı doğrudan hesaplanır. */
const GRID = { half: 360, cell: 2 };
const NEAR = { spokes: 192, rings: 110 }, FAR = { spokes: 512, rings: 84 };

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

function shape(x: number, z: number): number {
  const r = Math.hypot(x, z); if (r < HILL.lip) return 0;
  const knoll = (fbm2(x * KNOLL.size, z * KNOLL.size, SEED, 2) + 0.25) * KNOLL.high * smooth(HILL.lip, HILL.shoulder, r);
  const valley = fbm2(x * ROLL.size, z * ROLL.size, SEED + 3, 3) * ROLL.high * smooth(70, 260, r) - HILL.fall * smooth(HILL.shoulder, HILL.foot, r);
  const warp = 160 * noise2(x * 0.0011, z * 0.0011, SEED + 5), crest = 1 - Math.hypot(fbm2((x + warp) * PEAKS.size, (z - warp) * PEAKS.size, SEED + 9, 3), PEAKS.round) * 1.9 + PEAKS.round * 1.9, range = mix(0.25, 1, smooth(-0.3, 0.45, noise2(x * 0.0009, z * 0.0009, SEED + 17)));
  let y = knoll + valley + smooth(PEAKS.from, PEAKS.to, r) * (PEAKS.base + PEAKS.high * range * Math.max(0, crest) ** 1.9);
  for (const m of Object.values(MOUNDS)) y = mix(m.y, y, smooth(m.r, m.r * 3.4, Math.hypot(x - m.x, z - m.z)));
  return y;
}

export class ArenaGround implements Terrain {
  readonly normalAt = HillTerrain.prototype.normalAt;
  readonly raycast = HillTerrain.prototype.raycast;
  private readonly side = (GRID.half * 2) / GRID.cell + 1;
  private readonly grid = new Float32Array(this.side * this.side);

  constructor() { for (let j = 0; j < this.side; j++) for (let i = 0; i < this.side; i++) this.grid[j * this.side + i] = shape(i * GRID.cell - GRID.half, j * GRID.cell - GRID.half); }
  heightAt(x: number, z: number): number {
    if (x * x + z * z < HILL.lip * HILL.lip) return 0;
    const u = (x + GRID.half) / GRID.cell, v = (z + GRID.half) / GRID.cell, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= this.side - 1 || j >= this.side - 1) return shape(x, z);
    const f = u - i, g = v - j, k = j * this.side + i, h = this.grid; return (h[k]! * (1 - f) + h[k + 1]! * f) * (1 - g) + (h[k + this.side]! * (1 - f) + h[k + this.side + 1]! * f) * g;
  }
  waterAt(): number { return -Infinity; }
  regionAt(): 'observatory' { return 'observatory'; }
}

/** Örtü: halkada taş ve toprak, tepede çiçekli çayır, vadide ekin tarlaları ve koruluklar. */
export const arenaMaps = (ground: ArenaGround) => pointMaps((x, z, g) => {
  const r = Math.hypot(x, z), ragged = noise2(x * 0.5, z * 0.5, SEED + 1), clump = fbm2(x * 0.02, z * 0.02, SEED + 11, 2), field = fbm2(x * 0.0085, z * 0.0085, SEED + 13, 2), low = smooth(60, 130, r);
  const slope = Math.hypot(ground.heightAt(x + 1, z) - ground.heightAt(x - 1, z), ground.heightAt(x, z + 1) - ground.heightAt(x, z - 1)) / 2;
  const trail = Math.max(smooth(2.6, 1.2, Math.abs(x + 6 * Math.sin(z * 0.045)) + ragged * 0.8), 0) * smooth(150, 110, r);
  g.road = Math.max(smooth(FLOOR.stone + 1.1, FLOOR.stone - 0.4, r + ragged * 0.9), trail * 0.8);
  g.wheat = low * smooth(0.02, 0.1, field) * smooth(0.34, 0.24, slope) * (1 - g.road); g.rock = smooth(0.62, 0.95, slope); g.soil = 0.08; g.moss = smooth(0.1, 0.5, clump) * 0.3 * (1 - g.road);
  g.meadow = (1 - g.road) * (1 - g.wheat) * (1 - g.rock); g.flower = smooth(0, 0.35, clump) * (1 - low * 0.5) * g.meadow; g.ao = 1; g.shore = 1;
  g.tree = smooth(46, 80, r) * smooth(0.05, 0.3, clump) * (1 - g.wheat); g.rocks = smooth(24, 34, r) * 0.5; g.goldenfield = low; g.observatory = 1 - low;
});
export type ArenaMaps = ReturnType<typeof arenaMaps>;

/** Eş merkezli halkalardan örülmüş arazi: yakında sık, uzakta seyrek. */
function dish(ground: ArenaGround, radii: readonly number[], spokes: number): BufferGeometry {
  const at = new Float32Array(radii.length * (spokes + 1) * 3), normal = new Float32Array(at.length), index: number[] = [];
  radii.forEach((r, k) => {
    const step = Math.max(0.6, r * 0.012);
    for (let i = 0; i <= spokes; i++) {
      const a = (i / spokes) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, n = (k * (spokes + 1) + i) * 3;
      const dx = ground.heightAt(x - step, z) - ground.heightAt(x + step, z), dz = ground.heightAt(x, z - step) - ground.heightAt(x, z + step), l = Math.hypot(dx, 2 * step, dz);
      at.set([x, ground.heightAt(x, z) - UNDER * smooth(FLOOR.stone + 0.8, FLOOR.stone - 0.4, r), z], n); normal.set([dx / l, (2 * step) / l, dz / l], n);
      if (k && i) { const b = k * (spokes + 1) + i, c = b - spokes - 1; index.push(c - 1, c, b, c - 1, b, b - 1); }
    }
  });
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('normal', new BufferAttribute(normal, 3)); g.setIndex(index); return g;
}

/** Çizilen arazi: boyalı yakın tepe ve harita dışı dağlar. */
export function groundView(ground: ArenaGround, maps: { sample: ArenaMaps['sample'] }, plantRange: number): Group {
  const near = Array.from({ length: NEAR.rings }, (_, i) => 0.01 + (i / (NEAR.rings - 1)) ** 2.1 * FAR_FROM), far = Array.from({ length: FAR.rings }, (_, i) => FAR_FROM * (FAR_TO / FAR_FROM) ** (i / (FAR.rings - 1)));
  const land = bakeLand(maps, -LAND.half, -LAND.half, LAND.half * 2, LAND.res), group = new Group();
  for (const [name, radii, spokes, kind] of [['arena yeri', near, NEAR.spokes, undefined], ['arena dağları', far, FAR.spokes, 'outer']] as const) {
    const mesh = new Mesh(dish(ground, radii, spokes), createTerrainMaterial({ land, plantRange, snowLine: 330, ...(kind && { kind }) }));
    mesh.name = name; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = BEHIND; if (kind) mesh.frustumCulled = false; group.add(mesh);
  }
  return group;
}
/** Bitkiden sonra çizilir: örtülen yer boyanmaz. */
const BEHIND = 800;
