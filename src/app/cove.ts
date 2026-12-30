/** Ayna Koyu'nun gerçek parçaları: gölgelendiricileri sahne dışında derlenir, ilk görünüşte oyun takılmaz. */
import { Group } from 'three';
import type { GameContext } from '../contracts';
import { Glassback } from '../creatures/glassback';
import { Hush } from '../creatures/hush';
import type { CoveParts, Sea } from '../game/cove';
import { makeLight } from '../world/ebb';
import { warmPart } from './warmup';

const POLL = 100;
const shelved = (ctx: GameContext, shelf: Group): GameContext => Object.create(ctx, { scene: { value: shelf } }) as GameContext;

export const coveParts = (sea: Sea): CoveParts => ({
  sea,
  whale: async (ctx, berth) => {
    const shelf = new Group(), whale = await Glassback.load(shelved(ctx, shelf), berth);
    await warmPart(ctx, shelf);
    ctx.scene.add(...shelf.children);
    return whale;
  },
});

/** Yedek Suskun ve fener ışığı: sahneye girmez, derlenmiş programları bellekte tutar. */
export async function readyCove(ctx: GameContext, stopped: () => boolean): Promise<void> {
  const shelf = new Group(), spare = new Hush(ctx);
  while (!spare.ready && !spare.failed && !stopped()) await new Promise((next) => { setTimeout(next, POLL); });
  shelf.add(spare.object, makeLight(ctx).object);
  if (!stopped()) await warmPart(ctx, shelf);
}
