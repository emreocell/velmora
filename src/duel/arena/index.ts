/** Halka Tepesi: arazi, örtü, yapı, ışık ve resim. Kör uçta yalnız zemin ve katılar kullanılır. */
import { Group, HemisphereLight, type PerspectiveCamera } from 'three';
import type { GameContext, Quality, Solid } from '../../contracts';
import type { PhasedSystem } from '../../core/systems';
import { Painter } from '../../render';
import { lampsOf } from '../../world/settlements/details';
import { KeepMap } from '../../world/settlements/keep';
import { Kit } from '../../world/settlements/kit';
import { Lamps } from '../../world/settlements/lamps';
import { planSite } from '../../world/settlements/plan';
import { solidsOf } from '../../world/settlements/solids';
import { SiteView } from '../../world/settlements/view';
import { regionSampler, Scatter, type LandLayer, type LandMaps } from '../../world/vegetation';
import { Field } from '../../world/vegetation/field';
import type { Ring } from '../bout';
import { floor } from './floor';
import { ArenaGround, arenaMaps, FLOOR, groundView } from './ground';
import { inlay } from './inlay';
import { ARENA } from './site';

/** Karşılıklı başlangıç yerlerinin merkeze uzaklığı, m. */
const APART = 8;
/** Hazırlıkta yan yana: aradaki pay, kubbeli yıkığın önündeki yer ve hafif içe dönüş. */
const MEET = { side: 0.95, z: -1.5, inward: 0.22 };
export const RING: Ring = { radius: FLOOR.walk, meet: (seat) => { const s = seat === 0 ? -1 : 1; return { x: s * MEET.side, z: MEET.z, yaw: Math.PI + s * MEET.inward }; }, spawn: (seat) => (seat === 0 ? { x: 0, z: APART, yaw: 0 } : { x: 0, z: -APART, yaw: Math.PI }) };

const GOLDEN_HOUR = 17.5, VIEW_FAR = 7000, CLOUD_SHADE = 0.38;
const DUST = { sky: '#d9b7e6', ground: '#c98a6a', power: 1.55 };
/** Bitkinin serpildiği kare, m. */
const PLANTED = 640;
/** Karşılaşmada göğün mührü bütündür. */
const SEALED = 1;
const GROWING = new Set<LandLayer>(['meadow', 'wheat', 'moss', 'flower']);

/** Zemin, yerleşim ve katılar: çizmeden de kurulur. */
export class ArenaPlan {
  readonly ground = new ArenaGround();
  readonly placed = planSite(this.ground, ARENA);
  readonly solids: readonly Solid[] = this.placed.flatMap(solidsOf).filter((s) => Math.hypot(s.x, s.z) > FLOOR.walk);
}

export class ArenaStage implements PhasedSystem {
  readonly id = 'arena';
  readonly painter: Painter;
  private readonly kit: Kit;
  private readonly dust = new HemisphereLight(DUST.sky, DUST.ground, 0);
  private readonly root = new Group();
  private scatter!: Scatter;
  private lamps!: Lamps;
  private view!: SiteView;
  private dt = 0;
  private time = 0;

  constructor(private readonly ctx: GameContext, private readonly plan: ArenaPlan, private readonly gray: () => number) { this.painter = new Painter(ctx); this.kit = new Kit(ctx); this.root.name = 'arena'; }

  async init(): Promise<void> {
    const { ctx, plan, kit, painter } = this, { ground, placed } = plan, camera = ctx.camera as PerspectiveCamera; camera.far = VIEW_FAR; camera.updateProjectionMatrix();
    const keep = new KeepMap(); keep.site(ARENA, placed); const base = arenaMaps(ground), maps = keep.over(base);
    const grown: LandMaps = { sample: (layer, x, z) => (Math.hypot(x, z) < FLOOR.stone ? 0 : maps.sample(layer, x, z) * (GROWING.has(layer) ? keep.at(x, z) : 1)) };
    painter.mood.source = regionSampler(maps); painter.cloudShade = CLOUD_SHADE; painter.sealProgress = SEALED;
    await Promise.all([painter.init(), ...[...new Set(placed.map((p) => p.part))].map((part) => kit.load(part))]);
    this.root.add(groundView(ground, maps, Field.range(ctx.quality)), floor(), inlay()); this.view = new SiteView(kit, placed, false); this.view.step(Infinity); this.view.group.visible = true; this.root.add(this.view.group); ctx.scene.add(this.root, this.dust);
    this.lamps = new Lamps(ctx.scene, placed.flatMap((p) => lampsOf(p, ARENA.region)), ctx.quality);
    const landmarks = (ARENA.trees ?? []).map(([kind, x, z, scale]) => ({ kind, x, z, scale, turn: (x * 1.7 + z * 2.9) % (Math.PI * 2) }));
    this.scatter = new Scatter(ctx, { maps: grown, area: { x: -PLANTED / 2, z: -PLANTED / 2, size: PLANTED }, landmarks, keep: keep.at }); await this.scatter.init();
  }
  setQuality(q: Quality): void { this.painter.setQuality(q); this.lamps.setQuality(q); this.scatter.setQuality(q); }
  update(dt: number, time: number): void { this.dt = dt; this.time = time; }
  /** Kamera yerleştikten sonra: hepsi onun yerini okur. */
  late(): void {
    const { atmosphere, camera } = this.ctx; this.dust.intensity = DUST.power * Math.max(atmosphere.darken, atmosphere.gather.amount);
    this.painter.setGray(this.gray()); this.painter.update(this.dt, this.time); this.scatter.update(); this.lamps.update(this.dt, camera, atmosphere); this.view.animate(this.time, atmosphere.wind.strength);
  }
  dispose(): void { this.scatter.dispose(); this.lamps.dispose(); this.view.dispose(); this.kit.dispose(); this.root.removeFromParent(); this.dust.removeFromParent(); this.painter.dispose(); }
}
export const HOUR = GOLDEN_HOUR;
