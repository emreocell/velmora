/** Diyar: gerçek arazi, su ve bitkinin tek kapısı. Biçim `world/terrain`den, bütün resim `render` ve `world/vegetation`dan gelir.
 *  Çağıran `ctx.terrain`i dönen `terrain`e bağlar, `painter.init()`ten sonra `parts`ı sırayla `init` eder ve her karede `painter`dan sonra günceller. */
import { type Object3D, type PerspectiveCamera, WebGLRenderTarget } from 'three';
import type { GameContext, System, Terrain } from '../../contracts';
import { paintUniforms, type Painter } from '../../render';
import { compilePasses } from '../../render/fullscreen';
import { CLOUD_LEVEL, PADS, REGIONS } from '../layout';
import { WorldTerrain } from '../terrain';
import { EXTENT } from '../terrain/field';
import { type LandLayer, type LandMaps, regionSampler, Scatter, type TreePlace } from '../vegetation';
import { prepare } from '../prepare';
import type { Forest } from '../vegetation/forest';
import { WorldWater } from '../water';

export interface RealmOptions { /** Tam dünyada ağaçlar planı beklemeden büyür. */ seed?: number; /** 0..1: yapıların yerinde bitkiyi keser; yapı alanları zaten boştur. */ keep?: (x: number, z: number) => number; /** Elle konmuş ağaçlar. */ landmarks?: readonly TreePlace[] }
export interface Realm { terrain: Terrain; maps: LandMaps; parts: System[] }

/** Uzak dağlar ve deniz ufka kadar görünsün. */
const VIEW_FAR = 7000;
const CLOUD_SHADE = 0.38;
/** Ağaç ve kayanın yapı alanının kenarından uzaklığı (m). */
const PAD_MARGIN = 3;
/** `keep` ile kesilen örtü. */
const GROWING = new Set<LandLayer>(['meadow', 'wheat', 'moss', 'flower']);

const padKeep = (x: number, z: number): number => {
  let keep = 1;
  for (const p of PADS) {
    const radius = p.r + PAD_MARGIN;
    if (Math.abs(x - p.x) < radius && Math.abs(z - p.z) < radius) keep = Math.min(keep, Math.max(0, Math.hypot(x - p.x, z - p.z) - p.r) / PAD_MARGIN);
  }
  return keep;
};

/** Kule ve deniz dişlerine çarpılır; üstlerine konulur. */
class Colliders implements System {
  readonly id = 'crags';
  constructor(private readonly land: WorldTerrain) {}
  init(ctx: GameContext): void { for (const c of this.land.rocks.colliders) ctx.solids.add({ x: c.x, z: c.z, bottom: c.bottom, top: c.top, radius: c.r }); }
}

/** Her malzemeyi açılışta bir kez çizdirir; derleme uçuş sırasında kareyi durdurmaz. */
class WarmUp implements System {
  readonly id = 'warm-up';
  private readonly linear = new WebGLRenderTarget(1, 1);
  constructor(private readonly painter: Painter, private readonly parts: readonly System[]) {}
  /** Derleme sürücüde koşut yürür; hedef, sahnenin çizildiği gibi doğrusal renklidir. */
  compile(ctx: GameContext): Promise<unknown> {
    ctx.renderer.setRenderTarget(this.linear); const ready = ctx.renderer.compileAsync(ctx.scene, ctx.camera); compilePasses(ctx.renderer); ctx.renderer.setRenderTarget(null);
    return ready;
  }
  async init(ctx: GameContext): Promise<void> {
    const shown: [Object3D, boolean, boolean][] = [], ready = this.compile(ctx);
    for (const s of [this.painter, ...this.parts]) s.update?.(0, 0);
    ctx.scene.traverse((o) => { shown.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    await ready;
    this.painter.render(); this.linear.dispose();
    for (const [o, visible, culled] of shown) { o.visible = visible; o.frustumCulled = culled; }
  }
}

export async function openRealm(ctx: GameContext, painter: Painter, options: RealmOptions = {}): Promise<Realm> {
  const land = new WorldTerrain();
  const forest = options.seed === undefined ? undefined : prepare<Forest>(
    () => new Worker(new URL('../vegetation/forest.worker.ts', import.meta.url), { type: 'module' }), options.seed);
  // Şerit çözümü arazi verisini beklemez. Hata init'te yüzeye çıkar.
  void land.prepare(ctx).catch(() => {});
  const terrain = await land.load(), { maps } = land, { keep } = options;
  const camera = ctx.camera as PerspectiveCamera, teeth = REGIONS.find((r) => r.id === 'windteeth')!;
  if (camera.far < VIEW_FAR) { camera.far = VIEW_FAR; camera.updateProjectionMatrix(); }
  painter.mood.source = regionSampler(maps); painter.cloudShade = CLOUD_SHADE;
  paintUniforms.uCloudSea.value.set(teeth.x, teeth.z, teeth.rx, teeth.rz); paintUniforms.uCloudTop.value = CLOUD_LEVEL;
  const grown: LandMaps = keep ? { sample: (layer, x, z) => maps.sample(layer, x, z) * (GROWING.has(layer) ? keep(x, z) : 1) } : maps;
  /** Bitki, çağıran `ctx.terrain`i henüz bağlamamış olsa da gerçek araziye oturur. */
  const grounded = Object.create(ctx, { terrain: { value: terrain } }) as GameContext;
  const scatter = new Scatter(grounded, { forest, maps: grown, pickRegion: maps.pickRegion.bind(maps), area: { x: -EXTENT / 2, z: -EXTENT / 2, size: EXTENT }, landmarks: options.landmarks ?? [], keep: (x, z) => padKeep(x, z) * (keep?.(x, z) ?? 1) });
  const parts = [land, new Colliders(land), new WorldWater(land), scatter], warm = new WarmUp(painter, parts);
  // Arazinin ve suyun derlemesi, bitki yerleşirken arkada sürer.
  const ahead: System = { id: 'compile', init: (c) => { void warm.compile(c); } };
  return { terrain, maps, parts: [...parts.slice(0, -1), ahead, scatter, warm] };
}
