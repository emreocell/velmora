import { type Mesh, MeshStandardMaterial, PointLight } from 'three';
import type { GameContext } from '../contracts';
import { Sentinel } from '../creatures/sentinel';
import { toPaint } from '../render';

/** Modelin taş gövdesi. */
const BODY = 'Citadel';
/** Göğüsteki çan: model lambasını buna asar. */
const CORE = 'core_bell';
const LOOK = { brush: 0.85, moss: 0.4, rim: 0.7, space: 'object' } as const;

/** Taş Nöbetçi, dünyayla aynı ışık, gölge ve siste: kendi taş deseni kalır, aydınlatmasını boyalı malzeme yapar. */
export class PaintedSentinel extends Sentinel {
  override async init(ctx: GameContext): Promise<void> {
    await super.init(ctx);
    // Işık sayısı değişse bütün boyalı malzemeler yeniden derlenir ve oyun takılır; parıltı halesi yeter.
    for (const core of ctx.scene.getObjectsByProperty('name', CORE)) core.remove(...core.children.filter((o) => o instanceof PointLight));
    for (const o of ctx.scene.getObjectsByProperty('name', BODY)) {
      const body = o as Mesh, stone = body.material;
      if (!(stone instanceof MeshStandardMaterial)) continue;
      const painted = toPaint(stone, LOOK), light = painted.onBeforeCompile;
      painted.onBeforeCompile = (shader, renderer) => { stone.onBeforeCompile(shader, renderer); light(shader, renderer); };
      painted.customProgramCacheKey = () => 'paint-sentinel';
      body.material = painted;
      stone.dispose();
    }
  }
}
