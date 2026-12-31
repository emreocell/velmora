/** Bütün bitki örtüsünün tek girişi: haritaya bakıp ağaç, çalı ve kayayı yerleştirir, ot ve çiçek halkalarını sürer.
 *  Plan açılışta dilim dilim bir kez kurulur; oyunda yalnız kamera çevresi güncellenir. */
import type { BufferGeometry } from 'three';
import type { GameContext, Quality, RegionId, Rng, Solid, System } from '../../contracts';
import { breath } from '../../core/assets';
import { REGION_IDS } from '../../render/mood';
import type { Forest } from './forest';
import { Field } from './field';
import { FLORA, GIANT, WILD_REGION } from './flora';
import { bindRegionTints, type LandMaps } from './land';
import { fenceGeometry, planRoadside, rootGeometry, wallGeometry } from './roadside';
import { type Prop, type RockLook, type RockPlace, Rocks } from './rocks';
import { type TreeKind, type TreePlace, Trees } from './trees';
import { SHAPES } from './treeShape';

export interface ScatterOptions {
  maps: LandMaps; forest?: Promise<Forest | undefined>;
  /** Ortak çözünürlüklü bölge katmanlarını tek adresle okur. */
  pickRegion?(x: number, z: number, roll: number): RegionId | undefined;
  /** Kare alan: sol üst köşe ve kenar (m). */ area: { x: number; z: number; size: number };
  /** Elle konmuş ağaçlar (ör. gözlemevinin büyük ağacı). */ landmarks?: readonly TreePlace[];
  /** 0..1: yapı ve meydanlarda bitkiyi keser. */ keep?: (x: number, z: number) => number;
}
export interface Plan { trees: TreePlace[]; rocks: RockPlace[]; solids: Solid[] }

const MAX_TREES = Math.max(...Object.values(FLORA).map((f) => f.trees));
const TREE_CELL = 6, SHRUB_CELL = 4, ROCK_CELL = 5, CLING_CELL = 4, SCREE_CELL = 5;
/** Ağaç bu eğimden dik yerde tutunmaz; kaya daha dik yerde de durur. */
const TREE_SLOPE = 0.85, SHRUB_SLOPE = 1.35, ROCK_SLOPE = 1.6, SOFT_SLOPE = 0.6;
/** Uçuruma tutunan bitki: yamaç bu eğimler arasında, durduğu raf iki yanından bu kat yatık olmalı. */
const CLING = { slope: [0.9, 3.2], shelf: 0.95, chance: 0.3, tree: 0.3, side: 2.5 } as const;
/** Uçurum dibine düşmüş blok: bu kadar metre yukarı bakınca duvar en az şu kadar yükselir. */
const SCREE = { look: 11, wall: 5.5, slope: 0.8, chance: 0.2, size: [0.4, 2.4] } as const;
/** Yarıçapı from metreyi geçen taşın çevresindeki kırıklar. */
const CRUMBS = { from: 0.7, most: 5, chance: 0.7 } as const;
/** Ağaçlık yerde çalı bu kadar sıklaşır. */
const SHRUB_COVER = 2.6;
/** Plan bu kadar milisaniyede bir ana iş parçacığını bırakır. */
const SLICE_MS = 24;
/** Gövdesi ya da yarıçapı bundan ince olan katı sayılmaz. */
const SOLID_TRUNK = 0.24, SOLID_ROCK = 0.75;
/** Katılar bu boyda parçalarla, kamera yaklaşınca ve kare başına bir parça olarak eklenir. */
const CHUNK = 48, CHUNK_REACH = 2;
/** Ağaç ya da kaya listesi yenilenen karede ota kalan süre. */
const REST_MS = 0.1;
/** Duvar ve çidin eleğe verdiği yarıçap: uzaklık sınırları bununla çarpılır. */
const PROP_REACH = 0.8;
const TAU = Math.PI * 2;

const hash = (x: number, z: number, i: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(z, 0x165667b1) ^ Math.imul(i, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const pick = <K>(mix: readonly (readonly [K, number, number, number])[], dice: number): readonly [K, number, number, number] => {
  let left = dice * mix.reduce((a, m) => a + m[1], 0);
  return mix.find((m) => (left -= m[1]) < 0) ?? mix[mix.length - 1]!;
};

export async function planScatter(ctx: Pick<GameContext, 'terrain' | 'atmosphere' | 'rng'>, o: ScatterOptions): Promise<Plan> {
  const { terrain } = ctx, { maps, area } = o, salt = Math.floor(ctx.rng.fork('serpme').next() * 1e6), trees: TreePlace[] = [...(o.landmarks ?? [])], rocks: RockPlace[] = [], solids: Solid[] = [];
  /** Yatık ağaçların arkası rüzgâr altına bakar. */
  const downwind = Math.atan2(-ctx.atmosphere.wind.z, ctx.atmosphere.wind.x);
  let rested = performance.now();
  const walk = async (cell: number, seed: number, visit: (x: number, z: number, dice: (n: number) => number) => void): Promise<void> => {
    const count = Math.floor(area.size / cell);
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < count; i++) {
        const dice = (n: number): number => hash(i, j, salt + seed * 101 + n);
        visit(area.x + (i + 0.08 + dice(0) * 0.84) * cell, area.z + (j + 0.08 + dice(1) * 0.84) * cell, dice);
      }
      if (performance.now() - rested > SLICE_MS) { await breath(); rested = performance.now(); }
    }
  };
  const regionAt = (x: number, z: number, dice: number): RegionId => {
    if (o.pickRegion) return o.pickRegion(x, z, dice) ?? WILD_REGION;
    for (const id of REGION_IDS) { dice -= maps.sample(id, x, z); if (dice < 0) return id; }
    return WILD_REGION;
  };
  const slope = (x: number, z: number): number => Math.hypot(terrain.heightAt(x + 1, z) - terrain.heightAt(x - 1, z), terrain.heightAt(x, z + 1) - terrain.heightAt(x, z - 1)) / 2;
  const dry = (x: number, z: number): boolean => maps.sample('depth', x, z) < 0.01 && terrain.waterAt(x, z) < terrain.heightAt(x, z) - 0.15;
  const keep = (x: number, z: number): number => o.keep?.(x, z) ?? 1;
  const plant = (kind: TreeKind, x: number, z: number, scale: number, spin: number): void => {
    const turn = SHAPES[kind].form === 'swept' ? downwind + (spin - 0.5) * 0.6 : spin * TAU;
    trees.push({ kind, x, z, y: terrain.heightAt(x, z), scale, turn });
  };

  const sites: { x: number; z: number; rank: number; scale: number; spin: number }[] = [];
  await walk(GIANT.cell, 1, (x, z, dice) => {
    if (trees.some((t) => t.kind === GIANT.kind && Math.hypot(t.x - x, t.z - z) < GIANT.cell * 0.7) || maps.sample(GIANT.region, x, z) < 0.55 || slope(x, z) > 0.4 || !dry(x, z) || maps.sample('road', x, z) > 0.05 || keep(x, z) < 1) return;
    sites.push({ x, z, rank: dice(4), scale: GIANT.scale[0] + (GIANT.scale[1] - GIANT.scale[0]) * dice(2), spin: dice(3) });
  });
  sites.sort((a, b) => a.rank - b.rank).slice(0, GIANT.most).forEach((s) => plant(GIANT.kind, s.x, s.z, s.scale, s.spin));
  const reserved = trees.map((t) => ({ x: t.x, z: t.z, r: t.kind === GIANT.kind ? GIANT.clear * t.scale : SHAPES[t.kind].crown[0] * t.scale }));
  const free = (x: number, z: number): boolean => reserved.every((t) => (t.x - x) ** 2 + (t.z - z) ** 2 > t.r ** 2);

  await walk(TREE_CELL, 2, (x, z, dice) => {
    const wanted = maps.sample('tree', x, z) * TREE_CELL ** 2, roll = dice(2);
    if (roll > wanted * MAX_TREES) return;
    const region = regionAt(x, z, dice(3)), flora = FLORA[region];
    if (roll > wanted * flora.trees * keep(x, z) * (1 - 2 * Math.max(maps.sample('road', x, z), maps.sample('wheat', x, z))) || slope(x, z) > TREE_SLOPE || !dry(x, z) || !free(x, z)) return;
    const [kind, , small, large] = pick(flora.treeMix, dice(4));
    plant(kind, x, z, small + (large - small) * dice(5), dice(6));
  });
  await walk(SHRUB_CELL, 3, (x, z, dice) => {
    const roll = dice(2);
    if (roll > 0.2) return;
    const flora = FLORA[regionAt(x, z, dice(3))], clear = 1 - 1.6 * Math.max(maps.sample('road', x, z), maps.sample('wheat', x, z), maps.sample('rock', x, z) * 0.3);
    if (roll > flora.shrubs * SHRUB_CELL ** 2 * clear * (0.4 + SHRUB_COVER * maps.sample('tree', x, z)) * keep(x, z) || slope(x, z) > SHRUB_SLOPE || !dry(x, z)) return;
    const [kind, , small, large] = pick(flora.shrubMix, dice(4));
    plant(kind, x, z, small + (large - small) * dice(5), dice(6));
  });
  await walk(ROCK_CELL, 4, (x, z, dice) => {
    const wanted = maps.sample('rocks', x, z) * ROCK_CELL ** 2, roll = dice(2);
    if (roll > wanted * 0.03) return;
    const flora = FLORA[regionAt(x, z, dice(3))];
    if (roll > wanted * flora.rocks * (1 - maps.sample('road', x, z) * 2) * keep(x, z) || slope(x, z) > ROCK_SLOPE || terrain.waterAt(x, z) > terrain.heightAt(x, z) + 0.6) return;
    const [look, , small, large] = pick(flora.rockMix, dice(4));
    if (SOFT_LOOKS.has(look) && slope(x, z) > SOFT_SLOPE) return;
    // Büyük taş seyrek, küçük taş çok.
    const s = small + (large - small) * dice(5) ** 3.2, size = PROPORTION[look](s, dice(6), dice(7));
    rocks.push({ look, x, z, y: terrain.heightAt(x, z) + size[1] * (1 - 2 * SINK[look]), size, turn: dice(8) * TAU, tilt: UPRIGHT_LOOKS.has(look) ? (dice(9) - 0.5) * 0.2 : (dice(9) - 0.5) * 0.44 });
  });
  /** Yokuş yukarı birim yön. */
  const uphill = (x: number, z: number): [number, number] => { const dx = terrain.heightAt(x + 2, z) - terrain.heightAt(x - 2, z), dz = terrain.heightAt(x, z + 2) - terrain.heightAt(x, z - 2), d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d]; };
  await walk(CLING_CELL, 5, (x, z, dice) => {
    if (dice(2) > CLING.chance || maps.sample('rock', x, z) < 0.3 || !dry(x, z)) return;
    const here = slope(x, z); if (here < CLING.slope[0] || here > CLING.slope[1]) return;
    const [ux, uz] = uphill(x, z), side = CLING.side, flora = FLORA[regionAt(x, z, dice(3))];
    if (dice(7) > flora.cling || here > CLING.shelf * Math.max(slope(x + ux * side, z + uz * side), slope(x - ux * side, z - uz * side)) || keep(x, z) < 1) return;
    const tree = dice(8) < CLING.tree, [kind, , small, large] = pick(tree ? flora.treeMix : flora.shrubMix, dice(4)), scale = small + (large - small) * dice(5);
    plant(kind, x, z, tree ? scale * 0.5 : scale, dice(6));
  });
  await walk(SCREE_CELL, 6, (x, z, dice) => {
    if (dice(2) > SCREE.chance || maps.sample('road', x, z) > 0.02 || maps.sample('wheat', x, z) > 0.3 || slope(x, z) > SCREE.slope) return;
    const [ux, uz] = uphill(x, z), y = terrain.heightAt(x, z);
    if (terrain.heightAt(x + ux * SCREE.look, z + uz * SCREE.look) - y < SCREE.wall || terrain.waterAt(x, z) > y + 0.6 || keep(x, z) < 1) return;
    const flora = FLORA[regionAt(x, z, dice(3))], look = pick(flora.rockMix.filter((m) => !SOFT_LOOKS.has(m[0])), dice(4))[0], size = PROPORTION[look](SCREE.size[0] + (SCREE.size[1] - SCREE.size[0]) * dice(5) ** 2.4, dice(6), dice(7));
    rocks.push({ look, x, z, y: y + size[1] * (1 - 2 * SINK[look]), size, turn: dice(8) * TAU, tilt: (dice(9) - 0.5) * (UPRIGHT_LOOKS.has(look) ? 0.3 : 0.7) });
  });
  // Büyük taşın dibine ondan kopmuş küçükler dökülür.
  rocks.filter((r) => Math.min(r.size[0], r.size[2]) > CRUMBS.from && !SOFT_LOOKS.has(r.look!)).forEach((r, n) => {
    for (let i = 0; i < CRUMBS.most; i++) {
      const dice = (k: number): number => hash(n, i, salt + 707 + k); if (dice(0) > CRUMBS.chance) continue;
      const a = dice(1) * TAU, reach = Math.max(r.size[0], r.size[2]) * (0.95 + dice(2) * 0.6), x = r.x + Math.cos(a) * reach, z = r.z + Math.sin(a) * reach;
      if (maps.sample('road', x, z) > 0.02 || slope(x, z) > SCREE.slope || !dry(x, z)) continue;
      const size = PROPORTION[r.look!](Math.min(...r.size) * (0.16 + dice(3) ** 2 * 0.4), dice(4), dice(5));
      rocks.push({ look: r.look!, x, z, y: terrain.heightAt(x, z) + size[1] * (1 - 2 * SINK[r.look!]), size, turn: dice(6) * TAU, tilt: (dice(7) - 0.5) * 0.6 });
    }
  });

  for (const t of trees) {
    const shape = SHAPES[t.kind], bottom = t.y ?? terrain.heightAt(t.x, t.z), stone = shape.form === 'stone', radius = (stone ? shape.crown[2] * 0.85 : shape.trunk * (shape.form === 'giant' ? 1.5 : 1.1)) * t.scale;
    if (radius > SOLID_TRUNK) solids.push({ x: t.x, z: t.z, bottom: bottom - 1, top: bottom + (stone ? shape.crownY + shape.crown[1] * 0.8 : shape.crownY * 0.8) * t.scale, radius });
  }
  for (const r of rocks) {
    const wide = Math.min(r.size[0], r.size[2]);
    if (wide > SOLID_ROCK && !SOFT_LOOKS.has(r.look!)) solids.push({ x: r.x, z: r.z, bottom: r.y! - r.size[1], top: r.y! + r.size[1] * (r.look === 'crag' || r.look === 'slate' ? 1.1 : 0.72), radius: wide * 0.78 });
  }
  return { trees, rocks, solids };
}

/** Kayanın yarı ölçüleri: s taban, a ve b rastgele. */
const block = (s: number, a: number, b: number): [number, number, number] => [s * (1 + 0.45 * a), s * (0.6 + 0.35 * b), s];
const fang = (s: number, a: number, b: number): [number, number, number] => [s * (0.75 + 0.4 * a), s * (0.8 + 0.7 * b), s * 0.7];
const PROPORTION: Record<RockLook, (s: number, a: number, b: number) => [number, number, number]> = {
  stone: block, pale: block, mossy: block, char: block, crag: fang, slate: fang,
  cushion: (s, a, b) => [s * (1.1 + 0.6 * a), s * (0.4 + 0.2 * b), s], drift: (s, a, b) => [s * (1.4 + 0.9 * a), s * (0.24 + 0.14 * b), s], basalt: (s, a, b) => [s * (0.85 + 0.3 * a), s * (0.8 + 0.9 * b), s * 0.9],
};
const SINK: Record<RockLook, number> = { stone: 0.34, pale: 0.34, mossy: 0.36, char: 0.36, crag: 0.24, slate: 0.24, cushion: 0.42, drift: 0.42, basalt: 0.4 };
/** Yığın ve yastık: katı değildir, dik yamaçta durmaz. */
const SOFT_LOOKS = new Set<RockLook>(['drift', 'cushion']);
const UPRIGHT_LOOKS = new Set<RockLook>(['crag', 'slate', 'cushion', 'drift', 'basalt']);

export class Scatter implements System {
  readonly id = 'scatter';
  private field!: Field;
  private trees!: Trees;
  private rocks!: Rocks;
  private readonly waiting = new Map<number, Solid[]>();
  private unbind: () => void = () => {};

  constructor(private readonly ctx: GameContext, private readonly options: ScatterOptions) {}

  async init(): Promise<void> {
    const { ctx, options } = this, { maps, area } = options, side = planRoadside(ctx.terrain, maps, (x, z) => options.keep?.(x, z) ?? 1, ctx.rng.fork('yol kenarı'));
    void Trees.textures(ctx).catch(() => {});
    const pending = planScatter(ctx, { ...options, keep: (x, z) => (side.taken(x, z) ? 0 : options.keep?.(x, z) ?? 1) });
    // Ekin duvarın içinden geçmez.
    const field: LandMaps = { sample: (layer, x, z) => (layer === 'wheat' && side.taken(x, z) ? 0 : maps.sample(layer, x, z)) };
    this.field = new Field(ctx, field);
    const [plan] = await Promise.all([pending, this.field.init()]);
    plan.trees.push(...side.trees); plan.rocks.push(...side.rocks); plan.solids.push(...side.solids);
    const rng = ctx.rng.fork('yol parçaları'), prop = (key: string, make: (rng: Rng, fine: boolean) => BufferGeometry, places: Prop['places'], paint: Prop['paint'], chiselled: boolean, shade: Prop['shade']): Prop => ({ fine: make(rng.fork(key), true), coarse: make(rng.fork(key), false), places, paint: { vertexColors: true, ...paint }, chiselled, reach: PROP_REACH, shade });
    const props = [prop('duvar', wallGeometry, side.walls, { moss: 1 }, true, 'far'), prop('çit', fenceGeometry, side.fences, { moss: 0.35, brush: 0.7, brushScale: 0.5 }, false, 'near'), prop('kök', rootGeometry, side.roots, { moss: 0.5, brush: 0.7, brushScale: 0.5 }, false, 'none')];
    this.unbind = bindRegionTints(maps, area.x, area.z, area.size);
    for (const s of plan.solids) { const key = this.chunk(Math.floor(s.x / CHUNK), Math.floor(s.z / CHUNK)), list = this.waiting.get(key); if (list) list.push(s); else this.waiting.set(key, [s]); }
    this.rocks = new Rocks(ctx, plan.rocks, props);
    this.rocks.init();
    this.trees = new Trees(ctx, plan.trees, await options.forest);
    await this.trees.init();
  }

  private chunk(i: number, j: number): number { return (i + 512) * 1024 + j + 512; }

  /** Yaklaşılan ilk parçanın katılarını ekler. */
  private settle(): void {
    if (!this.waiting.size) return;
    const p = this.ctx.camera.position, ci = Math.floor(p.x / CHUNK), cj = Math.floor(p.z / CHUNK);
    for (let r = 0; r <= CHUNK_REACH; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const key = this.chunk(ci + i, cj + j), list = this.waiting.get(key);
      if (!list) continue;
      for (const s of list) this.ctx.solids.add(s);
      this.waiting.delete(key);
      return;
    }
  }

  setQuality(q: Quality): void { this.field.setQuality(q); this.trees.setQuality(q); this.rocks.setQuality(q); }
  /** Ağır işler ayrı karelere düşer: ağaç listesi, kaya listesi ya da ot karoları. */
  update(): void { this.settle(); if (this.trees.update() || this.rocks.update()) this.field.update(REST_MS); else this.field.update(); }
  /** Çevredeki ekin tamam. */ get grown(): boolean { return this.field.grown; }
  dispose(): void { this.field.dispose(); this.trees.dispose(); this.rocks.dispose(); this.unbind(); }
}
