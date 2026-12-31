import { PlaneGeometry, Group, InstancedMesh, HemisphereLight, type Object3D } from 'three';
import type { GameContext, Quality } from '../contracts';
import type { PhasedSystem } from '../core/systems';
import type { Painter } from '../render';
import { Rocks } from '../world/vegetation/rocks';
import { Trees } from '../world/vegetation/trees';
import { breath, submit } from './warmup';
import type { World } from './world';

/** Fırtına dumanının dolgu ışığı: karanlık göğün altında duman kül değil, ılık mor bir hacim olur. */
const DUST = { sky: '#d9b7e6', ground: '#c98a6a', power: 1.55 };

/** Resim ve dünya parçaları. Hepsi kameranın o kareki yerini okur; bu yüzden kamera yerleştikten sonra, `late`te yürürler. */
export class Stage implements PhasedSystem {
  readonly id = 'sahne';
  /** Büyünün duman ışığı sahnedeki son gök ışığından okunur; boyalı malzemeler bundan etkilenmez. */
  private readonly dust = new HemisphereLight(DUST.sky, DUST.ground, 0);
  private dt = 0;
  private time = 0;

  constructor(private readonly ctx: GameContext, readonly painter: Painter, private readonly world: World, /** Rengin solması ve mührün doluluğu 0..1. */ private readonly look: { gray(): number; seal(): number; patched(): boolean }) {
    ctx.scene.add(this.dust);
  }
  async assemble(sky: Object3D[], tick: (k: number) => void, mark?: (step: string) => void): Promise<void> {
    // Yerleşim dosyaları arazi kurulurken iner. Su, buz yüksekliğini bitki planından önce bağlar.
    const { ctx, world } = this, before = new Set(ctx.scene.children);
    const homes = world.homes.init(ctx).then(() => submit(ctx, world.homes.samples()));
    const first = new Group();
    // Yerleşim planı henüz yokken bile taş ve gövdenin programı belli.
    const samples = [...Rocks.samples(ctx.quality), ...Trees.samples()], shape = new PlaneGeometry();
    first.children.push(...sky, ...samples.map((m) => new InstancedMesh(shape, m, 0)));
    submit(ctx, first);
    let done = 0;
    for (const part of world.parts) {
      if (part === world.homes) continue;
      if (part.id === 'scatter') {
        first.children = ctx.scene.children.filter((root) => !before.has(root));
        for (const root of first.children) before.add(root);
        // Büyü ışıkları ve fenerler artık sabit. Sürücü, serpme sürerken havuzu derlesin.
        if (ctx.quality !== 'ultra' && ctx.renderer.extensions.has('KHR_parallel_shader_compile')) {
          for (const root of ctx.scene.children) if (root.name === 'spells') first.children.push(root);
        }
        submit(ctx, first);
      }
      if (ctx.quality === 'ultra') {
        if (part.id === 'terrain' || part.id === 'scatter') await this.painter.waitForPrograms();
        else await breath();
      }
      await part.init?.(ctx); mark?.(part.id);
      tick(++done / world.parts.length);
    }
    await homes;
    if (ctx.quality === 'ultra') await breath();
    first.children = ctx.scene.children.filter((root) => !before.has(root));
    submit(ctx, first);
    for (const m of samples) m.dispose();
    shape.dispose();
  }
  setQuality(q: Quality): void { this.painter.setQuality(q); for (const part of this.world.parts) part.setQuality?.(q); }
  update(dt: number, time: number): void { this.dt = dt; this.time = time; }
  late(): void {
    const { atmosphere } = this.ctx;
    this.dust.intensity = DUST.power * Math.max(atmosphere.darken, atmosphere.gather.amount);
    this.painter.setGray(this.look.gray());
    this.painter.sealProgress = this.look.seal(); this.painter.sealPatched = this.look.patched();
    this.painter.update(this.dt, this.time);
    for (const part of this.world.parts) part.update?.(this.dt, this.time);
  }
  dispose(): void { for (const part of [...this.world.parts].reverse()) part.dispose?.(); this.dust.removeFromParent(); this.painter.dispose(); }
}
