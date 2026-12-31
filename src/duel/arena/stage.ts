/** Arenanın görüntüsü: ressam hep durur, arazi, örtü, yapı ve ışıklar arenayla birlikte değişir. */
import { Group, HemisphereLight, Mesh, type Material, type Object3D, type PerspectiveCamera } from 'three';
import type { GameContext, Quality, Solid } from '../../contracts';
import { warmPart } from '../../app/warmup';
import type { PhasedSystem } from '../../core/systems';
import { Painter } from '../../render';
import { lampsOf } from '../../world/settlements/details';
import { KeepMap } from '../../world/settlements/keep';
import { Kit } from '../../world/settlements/kit';
import { Lamps } from '../../world/settlements/lamps';
import { SiteView } from '../../world/settlements/view';
import { regionSampler, Scatter, type LandLayer, type LandMaps } from '../../world/vegetation';
import type { ArenaId } from '../terms';
import { look as halka } from './halka/view';
import type { ArenaPlan } from './plan';

const VIEW_FAR = 7000;
/** Bitkinin serpildiği kare, m. */
const PLANTED = 640;
/** Karşılaşmada göğün mührü bütündür. */
const SEALED = 1;
const GROWING = new Set<LandLayer>(['meadow', 'wheat', 'moss', 'flower']);

export interface Site { readonly ctx: GameContext; readonly plan: ArenaPlan; readonly maps: LandMaps; readonly kit: Kit }
/** Bir arenanın kendi görüntüsü. */
export interface Look {
  /** Bulut gölgesinin payı, 0..1. */ readonly shade: number;
  /** Gök kararınca açılan tozlu ışık. */ readonly dust: { readonly sky: string; readonly ground: string; readonly power: number };
  maps(plan: ArenaPlan): LandMaps;
  /** Bitkisiz yer: döşeme. */ bare(x: number, z: number): boolean;
  build(site: Site): readonly Object3D[] | Promise<readonly Object3D[]>;
  /** Kendi kıpırtısı; kamera yerleştikten sonra. */ animate?(time: number, dt: number): void;
  /** Ortak boya değerlerini geri verir. */ dispose?(): void;
}
/** Halka ilk açılıştır; ötekiler yalnız seçilince iner. */
const LOOKS: Record<ArenaId, () => Look | Promise<Look>> = { halka: () => halka, gok: async () => (await import('./gok/view')).look, avlu: async () => (await import('./avlu/view')).look, ova: async () => (await import('./ova/view')).look };

/** Kurulu tek arena. Bırakılınca kartta hiçbir şeyi kalmaz. */
class Scenery {
  private readonly root = new Group();
  private readonly kit: Kit;
  private readonly dust: HemisphereLight;
  /** Kayaların ve gövdelerin sonradan eklenen katıları. */ private readonly solids: Solid[] = [];
  private scatter: Scatter | null = null;
  private lamps: Lamps | null = null;
  private view: SiteView | null = null;

  constructor(private readonly ctx: GameContext, private readonly painter: Painter, readonly plan: ArenaPlan, private readonly look: Look) {
    this.kit = new Kit(ctx); this.root.name = 'arena'; this.dust = new HemisphereLight(look.dust.sky, look.dust.ground, 0);
  }
  async build(before: Promise<unknown>): Promise<void> {
    const { ctx, plan, kit, painter, look, root, solids } = this, { placed, site } = plan;
    const keep = new KeepMap(); keep.site(site, placed); const maps = keep.over(look.maps(plan));
    const grown: LandMaps = { sample: (layer, x, z) => (look.bare(x, z) ? 0 : maps.sample(layer, x, z) * (GROWING.has(layer) ? keep.at(x, z) : 1)) };
    painter.mood.source = regionSampler(maps); painter.cloudShade = look.shade; painter.sealProgress = SEALED;
    await Promise.all([before, ...[...new Set(placed.map((p) => p.part))].map((part) => kit.load(part))]);
    root.add(...await look.build({ ctx, plan, maps, kit })); this.view = new SiteView(kit, placed, false); this.view.step(Infinity); this.view.group.visible = true; root.add(this.view.group); ctx.scene.add(root, this.dust);
    this.lamps = new Lamps(ctx.scene, placed.flatMap((p) => lampsOf(p, site.region)), ctx.quality);
    const landmarks = (site.trees ?? []).map(([kind, x, z, scale]) => ({ kind, x, z, scale, turn: (x * 1.7 + z * 2.9) % (Math.PI * 2) }));
    const world = Object.create(ctx, { terrain: { value: plan.surface }, solids: { value: { add: (s: Solid) => { solids.push(s); ctx.solids.add(s); } } } }) as GameContext;
    this.scatter = new Scatter(world, { maps: grown, area: { x: -PLANTED / 2, z: -PLANTED / 2, size: PLANTED }, landmarks, keep: keep.at }); await this.scatter.init();
  }
  setQuality(q: Quality): void { this.lamps?.setQuality(q); this.scatter?.setQuality(q); }
  late(dt: number, time: number): void {
    const { atmosphere, camera } = this.ctx, { dust } = this.look; this.dust.intensity = dust.power * Math.max(atmosphere.darken, atmosphere.gather.amount);
    this.scatter?.update(); this.lamps?.update(dt, camera, atmosphere); this.view?.animate(time, atmosphere.wind.strength); this.look.animate?.(time, dt);
  }
  dispose(): void {
    this.look.dispose?.(); for (const s of this.solids) this.ctx.solids.remove(s);
    this.scatter?.dispose(); this.lamps?.dispose(); this.view?.dispose(); for (const child of [...this.root.children]) release(child); this.root.removeFromParent(); this.dust.removeFromParent(); this.kit.dispose();
  }
}
/** Yalnız arenanın olan örgü ve boyalar karttan silinir; kit kendi parçalarını bırakır. */
const release = (child: Object3D): void => { child.removeFromParent(); child.traverse((o) => { if (!(o instanceof Mesh)) return; o.geometry.dispose(); for (const m of [o.material].flat() as Material[]) m.dispose(); }); };

export class ArenaStage implements PhasedSystem {
  readonly id = 'arena';
  readonly painter: Painter;
  private scenery: Scenery | null = null;
  /** Kurulurken çizilmez; ışık sayısı yarım kalmışken boyalar yeniden derlenmesin. */ private building = true;
  private dt = 0;
  private time = 0;

  constructor(private readonly ctx: GameContext, private readonly gray: () => number) { this.painter = new Painter(ctx); }
  /** Görünen arena. */ get plan(): ArenaPlan | null { return this.building ? null : this.scenery?.plan ?? null; }

  /** Son kare ekranda kalır; perde onun üstüne iner. */
  rest(): void { this.building = true; }
  /** Eskisini bütünüyle bırakır, yenisini kurar. İlkini açılış, sonrakileri burası ısıtır. */
  async show(plan: ArenaPlan): Promise<void> {
    const { ctx, painter } = this, camera = ctx.camera as PerspectiveCamera, first = this.scenery === null; camera.far = VIEW_FAR; camera.updateProjectionMatrix();
    this.building = true; this.scenery?.dispose(); if (!first) painter.reset();
    const begun = first ? painter.init() : Promise.resolve(), look = LOOKS[plan.field.id](), scenery = this.scenery = new Scenery(ctx, painter, plan, look instanceof Promise ? await look : look);
    await scenery.build(begun); if (!first) await warmPart(ctx, ctx.scene, undefined, false); this.building = false;
  }
  setQuality(q: Quality): void { this.painter.setQuality(q); this.scenery?.setQuality(q); }
  update(dt: number, time: number): void { this.dt = dt; this.time = time; }
  /** Kamera yerleştikten sonra: hepsi onun yerini okur. */
  late(): void { if (this.building) return; this.painter.setGray(this.gray()); this.painter.update(this.dt, this.time); this.scenery!.late(this.dt, this.time); }
  draw(): void { if (!this.building) this.painter.render(); }
  dispose(): void { this.scenery?.dispose(); this.painter.dispose(); }
}
