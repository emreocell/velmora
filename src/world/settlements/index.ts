/** Yedi bölgenin yerleşimleri: plan ve katılar açılışta, modeller yaklaşınca kurulur; uzakta siluet durur. */
import { type Group, type Mesh, MeshBasicMaterial, type MeshLambertMaterial, type Vector3 } from 'three';
import type { GameContext, Quality, Solid, System, Terrain } from '../../contracts';
import { paintMaterial } from '../../render';
import type { LandMaps, TreePlace } from '../vegetation';
import { SITES } from './data';
import { lampsOf, smokeOf } from './details';
import { Houses, type SiteState } from './houses';
import { KeepMap } from './keep';
import { clampColor, Kit } from './kit';
import { Lamps } from './lamps';
import { isCrafted } from './parts';
import { planSite } from './plan';
import { Sight, type Walls } from './sight';
import { silhouette } from './silhouette';
import { makeSmoke } from './smoke';
import { solidsOf, spanSolids } from './solids';
import type { LampSpot, Placed, SiteData } from './types';
import { moorings, SiteView } from './view';

export type { LampSpot, Placed, SiteData } from './types';
export { SITES } from './data';
export { moorings } from './view';

/** Yerin kenarından bu kadar uzakta gerçek parçalar görünür; bırakma payı titremeyi önler. */
const NEAR: Record<Quality, number> = { low: 130, mid: 200, high: 260, ultra: 900 }, LEAVE = 60;
/** Uçarken kurulum bu kadar metre erken başlar (ayrıntılı, sade); siluet ancak kurulum bitince kalkar. */
const HEAD_START = [30, 80] as const;
const BUILD_MS = 1.6, MOVE_WITHIN = 140;
/** Ağır modelli yerler (`koy3`) oyuncu bu kadar yaklaşınca iner, m; siluet görünürken yetişir. */
const APPROACH = 100;
/** Bir yerin aynı anda inen parça sayısı. */
const LANES = 4;

/** Bundan yakında bütün ayrıntı, ötesinde birleşik sade örgü. */
const DETAIL: Record<Quality, number> = { low: 6, mid: 22, high: 42, ultra: 170 };
const FINE = 0, PLAIN = 1;

interface Site { data: SiteData; placed: Placed[]; far: Mesh; /** Ayrıntılı ve sade görünüm. */ views: [SiteView | null, SiteView | null]; loaded: boolean; /** Yaklaşınca iner. */ late: boolean; coming: Promise<void> | null }

const keepMap = new KeepMap();
/** 0..1: yapı ve meydanların yerinde bitkiyi keser. `new Settlements(terrain)` çağrılınca dolar; sorgu ondan sonra yapılır. */
export const keepAt = (x: number, z: number): number => keepMap.at(x, z);
/** Bahçe ve meydanlara elle konmuş ağaçlar; `openRealm`in `landmarks`ına verilir. */
export const gardenTrees: readonly TreePlace[] = SITES.flatMap((s) => (s.trees ?? []).map(([kind, x, z, scale]) => ({ kind, x, z, scale, turn: (x * 1.7 + z * 2.9) % (Math.PI * 2) })));

/** Bölge köprülerini de kurar ve katılarını ekler; ayrıca köprü kurmak gerekmez. */
export class Settlements implements System {
  readonly id = 'settlements';
  readonly sites: readonly { data: SiteData; placed: Placed[] }[];
  readonly lampSpots: readonly LampSpot[];
  readonly solids: readonly Solid[];
  /** Bahçe ağaçları; `Scatter`ın `landmarks` listesine eklenir. */
  readonly trees = gardenTrees;
  private readonly keep = keepMap;
  private readonly live: Site[] = [];
  private ctx!: GameContext;
  private kit!: Kit;
  private houses!: Houses;
  private readonly states: SiteState[] = [];
  private lamps!: Lamps;
  private smoke!: ReturnType<typeof makeSmoke>;
  private farPaint!: MeshLambertMaterial;
  /** Ekrana yazmaz, yalnız gölge geçişinde iş görür. */
  private readonly shade = new MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  private quality: Quality = 'high';
  private gone = false;
  /** Sonraki kare kurulumu süreye bölmez. */ private hurry = true;

  constructor(terrain: Terrain) {
    this.sites = SITES.map((data) => ({ data, placed: planSite(terrain, data) }));
    for (const s of this.sites) this.keep.site(s.data, s.placed);
    this.lampSpots = this.sites.flatMap((s) => s.placed.flatMap((p) => lampsOf(p, s.data.region)));
    this.solids = this.sites.flatMap((s) => [...s.placed.filter((p) => !p.deck).flatMap(solidsOf), ...(s.data.spans ?? []).flatMap(spanSolids)]);
  }

  /** Bu yerin çevresinde görüşü kesen yapılar; konuşma kamerası sorar. */
  walls(centre: Vector3, reach: number): Walls { return this.sight.gather(centre, reach); }
  /** Aynısı, karelere bölünerek; dövüş kamerası sorar. */
  scan(centre: Vector3, reach: number): Generator<void, Walls, void> { return this.sight.gathering(centre, reach); }
  private get sight(): Sight { return (this.looks ??= new Sight(this.sites, (part) => (isCrafted(part) ? this.houses : this.kit).mesh(part))); }
  private looks: Sight | null = null;

  /** 1 = bitki serbest, 0 = yapı ya da meydan. */
  readonly keepAt = keepAt;

  /** Arazi boyası ve ot için: verilen haritanın üstüne basılmış toprak ve patikalar işlenir. */
  ground(maps: LandMaps): LandMaps { return this.keep.over(maps); }

  async init(ctx: GameContext): Promise<void> {
    this.ctx = ctx; this.quality = ctx.quality; this.kit = new Kit(ctx); this.houses = new Houses(ctx, this.sites);
    for (const s of this.solids) ctx.solids.add(s);
    this.farPaint = clampColor(paintMaterial({ vertexColors: true, brush: 0.9, rim: 0.3 })); this.farPaint.customProgramCacheKey = () => 'yerlesim-siluet';
    this.lamps = new Lamps(ctx.scene, this.lampSpots, ctx.quality); this.smoke = makeSmoke(this.sites.flatMap((s) => s.placed.map(smokeOf).filter((c) => c !== null))); ctx.scene.add(this.smoke);
    for (const { data, placed } of this.sites) { const far = silhouette(placed, this.farPaint); ctx.scene.add(far); this.live.push({ data, placed, far, views: [null, null], loaded: false, late: placed.some((p) => p.part.startsWith('koy3/')), coming: null }); this.states.push({ shown: false, casts: false }); }
    await this.fetch(this.nearest()!);
    if (!this.patient) void this.rest();
  }

  /** `true` ise kalan yerler `rest` çağrılınca iner; açılış ekranı onları beklemez. */
  patient = false;
  /** Kalan yerleri indirir; her seferinde kameraya en yakın olan öne geçer. Ağır yerler yaklaşılınca iner. */
  rest(): Promise<void> { return (this.resting ??= (async () => { for (let s = this.nearest(true); s && !this.gone; s = this.nearest(true)) await this.fetch(s); if (!this.gone) await this.houses.details(); })()); }
  private resting: Promise<void> | null = null;
  /** İnmiş yerlerin boyaları, ilk görünüşten önce derlensin diye. */
  samples(): Group { const list = this.kit.samples(); list.children.push(...this.houses.samples()); return list; }
  /** Kameranın yanındaki yer inmiş ve kurulmuş mu. */
  get settled(): boolean {
    const eye = this.ctx.camera.position;
    return this.live.every((s) => distance(s.data, eye) > NEAR[this.quality] || !!s.views[PLAIN]?.ready);
  }

  private nearest(light = false): Site | undefined {
    const eye = this.ctx.camera.position;
    return this.live.filter((s) => !s.loaded && !(light && s.late)).sort((a, b) => distance(a.data, eye) - distance(b.data, eye))[0];
  }
  private fetch(site: Site): Promise<void> { return (site.coming ??= this.bring(site)); }
  private async bring(site: Site): Promise<void> {
    const parts = [...new Set(site.placed.map((p) => p.part))];
    await Promise.all(Array.from({ length: LANES }, async () => { for (let part = parts.pop(); part && !this.gone; part = parts.pop()) await (isCrafted(part) ? this.houses : this.kit).load(part); }));
    site.loaded = !this.gone;
  }

  update(dt: number, time: number): void {
    const eye = this.ctx.camera.position, near = NEAR[this.quality], detail = DETAIL[this.quality], until = this.hurry ? Infinity : performance.now() + BUILD_MS;
    const jump = this.hurry; this.hurry = false;
    for (const [i, s] of this.live.entries()) {
      const d = distance(s.data, eye); if (!s.loaded) { if (this.resting && !s.coming && d < near + APPROACH) void this.fetch(s); continue; }
      this.tend(s, PLAIN, d, near, until); this.tend(s, FINE, d, detail, until);
      const [fine, plain] = s.views, shown = fine?.ready && (d < detail || !plain?.ready) ? fine : plain?.ready && d < near ? plain : null;
      if (fine) fine.group.visible = shown === fine; if (plain) plain.group.visible = shown === plain;
      // Sade görünümün gölgesini siluet düşürür: üç gölge kademesine sade örgünün onda biri girer. Düşükte yakın görünüm de böyledir.
      const lent = shown !== null && !shown.casts;
      s.far.visible = !shown || lent; s.far.castShadow = lent; s.far.material = shown ? this.shade : this.farPaint;
      const state = this.states[i]!; state.shown = shown !== null; state.casts = shown !== null && shown.casts;
      if (shown && (d < MOVE_WITHIN || moorings.ground)) shown.animate(time, this.ctx.atmosphere.wind.strength);
    }
    this.houses.update(dt, time, this.ctx.camera, this.ctx.atmosphere.wind.strength, this.lamps.level, this.quality, this.states, jump, this.resting !== null);
    this.lamps.update(dt, this.ctx.camera, this.ctx.atmosphere);
  }

  /** Görünümü erken kurar, uzaklaşınca bırakır. */
  private tend(site: Site, kind: typeof FINE | typeof PLAIN, d: number, reach: number, until: number): void {
    let view = site.views[kind];
    if (!view) { if (d >= reach + HEAD_START[kind]) return; view = site.views[kind] = new SiteView(this.kit, site.placed, kind === PLAIN); }
    if (d > reach + HEAD_START[kind] + LEAVE) { view.dispose(); site.views[kind] = null; return; }
    if (!view.ready) { view.step(until); if (view.ready) this.ctx.scene.add(view.group); }
  }

  /** Işınlanma ve lab başa sarma: inmiş yer tek karede kurulur, ışıklar sönmeyi beklemeden yeni yere geçer. */
  snap(): void { this.hurry = true; this.lamps.reset(); }
  setQuality(q: Quality): void { this.quality = q; this.lamps.setQuality(q); void this.houses.setQuality(q); }

  dispose(): void {
    this.gone = true; for (const s of this.live) { for (const v of s.views) v?.dispose(); s.far.removeFromParent(); s.far.geometry.dispose(); }
    this.smoke.removeFromParent(); this.smoke.geometry.dispose(); this.smoke.material.dispose(); this.farPaint.dispose(); this.shade.dispose(); this.lamps.dispose(); this.houses.dispose(); this.kit.dispose();
  }
}

const distance = (data: SiteData, eye: Vector3): number => Math.max(0, Math.hypot(eye.x - data.centre[0], eye.z - data.centre[1]) - data.radius);
