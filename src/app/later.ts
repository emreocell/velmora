/** İlk ekranı bekletmeyenler: açılış göründükten sonra oyun sürerken sırayla iner ve takılmadan derlenir. */
import { Group, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import type { Den } from '../creatures/small';
import { SentinelFoe } from '../game/sentinel';
import type { HeroFigure } from '../player/hero/body';
import { OUTFITS, type Outfit } from '../player/outfits';
import type { Mount } from '../player/steed';
import type { BagStage } from '../ui/bag/stage';
import type { Settlements } from '../world/settlements';
import { readyCove } from './cove';
import { folkFiles } from './folk';
import type { Guardians } from './guardians';
import { PaintedSentinel } from './sentinel';
import { compile, frame, warmPart } from './warmup';

/** Yedek nöbetçinin durduğu yer; sahneye hiç girmez. */
const NOWHERE = new Vector3(0, -400, 0);

/** Yedek nöbetçi: modeli bellekte, gölgelendiricisi derlenmiş kalsın; hikâyedeki nöbetçi beklemeden doğar. */
async function readySentinel(ctx: GameContext): Promise<SentinelFoe> {
  const shelf = new Group(), spare = new SentinelFoe(Object.create(ctx, { scene: { value: shelf } }) as GameContext, new PaintedSentinel(NOWHERE.clone()), false);
  await spare.ready;
  await warmPart(ctx, shelf);
  return spare;
}

/** At, kahramanın öteki silahları ve kıyafetleri, küçük yaratıklar ve nöbetçi, sonra uzak yerler; en son halk ve koruyucular. */
export async function fetchLater(ctx: GameContext, homes: Settlements, den: Den, guardians: Guardians, hero: HeroFigure, bag: BagStage, worn: Outfit, mount: Mount, gone: () => boolean): Promise<void> {
  const light = ctx.quality === 'low';
  const steps = [
    // At ilk ıslıkta takılmadan gelsin.
    () => mount.prepare((root) => warmPart(ctx, root)),
    async () => { if (light) await warmPart(ctx, homes.samples()); },
    () => hero.complete().then(() => warmPart(ctx, hero.object), () => undefined),
    async () => { await den.load(); await warmPart(ctx, den.stage); den.show(); },
    async () => { if (!light) guardians.keep(await readySentinel(ctx)); },
    // Kıyafetler: törende ve çantada ilk kez derlenip takılmasın.
    ...OUTFITS.filter((o) => !light && o !== worn).map((o) => () => hero.hero.wardrobe.prepare(o).then(() => warmPart(ctx, hero.object), () => undefined)),
    () => { if (!light) return readyCove(ctx, gone); },
    () => bag.warm(),
    async () => {
      await homes.rest();
      const samples = homes.samples();
      // Telefonda uzak yerleşimlerin atlasları yaklaşınca yüklenir.
      if (light) await compile(ctx, samples, () => {}, frame);
      else await warmPart(ctx, samples);
    },
    async () => { for (const file of folkFiles()) if (!gone()) await (await fetch(file, { priority: 'low' })).arrayBuffer(); },
    () => guardians.fetch(gone),
  ];
  for (const step of steps) { await frame(); if (gone()) break; await step(); }
}
