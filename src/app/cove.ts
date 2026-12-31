/** Ayna Koyu'nun gerçek parçaları: gölgelendiricileri sahne dışında derlenir, ilk görünüşte oyun takılmaz. */
import { BoxGeometry, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedMesh } from 'three';
import type { GameContext } from '../contracts';
import { Glassback } from '../creatures/glassback';
import { Hush } from '../creatures/hush';
import type { CoveParts, Sea } from '../game/cove';
import { paintMaterial } from '../render/paintMaterial';
import { makeLight } from '../world/ebb';
import { lampLit } from '../world/ebb/lamp';
import { warmPart } from './warmup';

const POLL = 100;
const shelved = (ctx: GameContext, shelf: Group): GameContext => Object.create(ctx, { scene: { value: shelf } }) as GameContext;

/** Yatak tek karede belirir. Taş, ot, cam, iskele ve tekne programlarını atlasları taşımadan çiz. */
export async function warmBed(ctx: GameContext): Promise<void> {
  const shelf = new Group(), shape = new BoxGeometry(), hull = new BoxGeometry(), map = new DataTexture(new Uint8Array(4), 1, 1);
  const colors = (g: BoxGeometry, channels: number): void => {
    g.setAttribute('color', new Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * channels), channels));
  };
  colors(shape, 3); colors(hull, 4);
  map.needsUpdate = true;
  const samples = [
    lampLit(paintMaterial({ vertexColors: true })),
    lampLit(paintMaterial({ vertexColors: true, side: DoubleSide })),
    paintMaterial({ vertexColors: true, side: DoubleSide }),
    paintMaterial({ vertexColors: true, grain: 'along' }),
    lampLit(paintMaterial({ map, vertexColors: true, side: DoubleSide })),
  ].map((m) => new InstancedMesh(m.map ? hull : shape, m, 1));
  shelf.add(...samples);
  try { await warmPart(ctx, shelf); }
  finally {
    for (const sample of samples) sample.dispose();
    shape.dispose(); hull.dispose(); map.dispose();
  }
}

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
export async function readyCove(ctx: GameContext, stopped: () => boolean, warm: (root: Group) => Promise<void>): Promise<void> {
  const shelf = new Group(), spare = new Hush(ctx);
  while (!spare.ready && !spare.failed && !stopped()) await new Promise((next) => { setTimeout(next, POLL); });
  shelf.add(spare.object, makeLight(ctx).object);
  if (!stopped()) await warm(shelf);
}
