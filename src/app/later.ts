/** İlk ekranı bekletmeyenler: açılış göründükten sonra oyun sürerken sırayla iner ve takılmadan derlenir. */
import { Group, Mesh, Points, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import type { Den } from '../creatures/small';
import { SentinelFoe } from '../game/sentinel';
import { Paper, SkyLine } from '../game/skyline';
import { StandInFoe } from '../game/standin/foes';
import { makeTrace } from '../game/standin/trace';
import { Threads } from '../game/threads';
import type { HeroFigure } from '../player/hero/body';
import { OUTFITS, type Outfit } from '../player/outfits';
import type { BagStage } from '../ui/bag/stage';
import type { Settlements } from '../world/settlements';
import { warmBed } from './cove';
import { folkFiles } from './folk';
import type { Guardians } from './guardians';
import { PaintedSentinel } from './sentinel';
import { compile, frame, warmPart, warmEffects } from './warmup';

/** Yedek nöbetçinin durduğu yer; sahneye hiç girmez. */
const NOWHERE = new Vector3(0, -400, 0);

/** Köyden çıkınca son kullanıcısı kaybolan boya ile gözlemevinin ilk çizgileri. */
async function readyJourney(ctx: GameContext): Promise<void> {
  const shelf = new Group(), seal = new Vector3(0, 0, -1), origin = { x: 0, y: 0 };
  new StandInFoe(Object.create(ctx, { scene: { value: shelf } }) as GameContext,
    { kind: 'ink-hound', at: NOWHERE, yaw: 0, opened: false, seed: 0 });
  const sky = new Group();
  sky.add(new SkyLine(seal, origin, origin, [0, 1]).object, new Paper().object,
    new Threads(ctx, seal, [0, 1]).object, makeTrace(ctx, 'touch').object);
  shelf.add(sky);
  await warmPart(ctx, shelf);
  // Çizgi ve izlerin programları kalsın, örnek ağlar bırakılsın.
  sky.traverse((o) => { if (o instanceof Mesh || o instanceof Points) o.geometry.dispose(); });
}

/** Yedek nöbetçi: modeli bellekte, gölgelendiricisi derlenmiş kalsın; hikâyedeki nöbetçi beklemeden doğar. */
async function readySentinel(ctx: GameContext): Promise<SentinelFoe> {
  const shelf = new Group(), spare = new SentinelFoe(Object.create(ctx, { scene: { value: shelf } }) as GameContext, new PaintedSentinel(NOWHERE.clone()), false);
  await spare.ready;
  await warmPart(ctx, shelf);
  return spare;
}

/** Yedek silah ve kıyafetler, küçük yaratıklar ve nöbetçi, sonra uzak yerler; en son halk ve koruyucular. */
export async function fetchLater(ctx: GameContext, homes: Settlements, den: Den, guardians: Guardians, hero: HeroFigure, bag: BagStage, worn: Outfit, gone: () => boolean): Promise<void> {
  const light = ctx.quality === 'low';
  const steps = [
    async () => { if (light) await warmPart(ctx, homes.samples()); },
    () => hero.complete().then(() => warmPart(ctx, hero.object), () => undefined),
    async () => { await den.load(); await warmPart(ctx, den.stage); den.show(); },
    async () => { if (!light) guardians.keep(await readySentinel(ctx)); },
    () => readyJourney(ctx),
    () => warmBed(ctx),
    // Kıyafetler: törende ve çantada ilk kez derlenip takılmasın.
    ...OUTFITS.filter((o) => !light && o !== worn).map((o) => () => hero.hero.wardrobe.prepare(o).then(() => warmPart(ctx, hero.object), () => undefined)),
    () => bag.warm(frame),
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
  const effects = warmEffects(ctx, gone);
  for (const step of steps) { await frame(); if (gone()) break; await step(); }
  await effects;
}
