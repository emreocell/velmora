/** Takım oyununu kurar: çizen uç bütün arenayla, kör uç (sınama) yalnız zemin ve katılarla. İkisinde de aynı kahraman ve aynı savaş çalışır. */
import { PerspectiveCamera, Scene, type WebGLRenderer } from 'three';
import { inSlices, warmAll, warmPart } from '../app/warmup';
import { raiseCover } from '../combat/cover';
import type { Lang, Quality } from '../contracts';
import { Game } from '../core/game';
import { STILL } from '../core/nature';
import { planOf, type ArenaPlan } from '../duel/arena/plan';
import { ArenaStage } from '../duel/arena/stage';
import type { Ground } from '../duel/bout';
import { RANK } from '../duel/foeSpells';
import { DUMB, bare, forgetful } from '../duel/open';
import type { ArenaId } from '../duel/terms';
import { clearSight } from '../duel/visibility';
import { prepareAtlas } from '../fx/particles/atlas';
import { Player } from '../player';
import { createHeroBody, type HeroFigure } from '../player/hero/body';
import type { Tailor } from './bodies';
import { Bout, fence } from './bout';
import type { TeamClient } from './client';
import { SealView } from './seal';

export interface Side { client: TeamClient; /** Saniye. */ clock: () => number; seed?: number; lang?: Lang; quality?: Quality }
export interface Table { game: Game; player: Player; bout: Bout }
export interface Seen extends Table { stage: ArenaStage; mine: HeroFigure; seal: SealView }
export interface Screen { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; /** Yükleme payı, 0..1. */ loading?(k: number): void; /** Çekirdek hazır, arena daha yok: ekranlar burada açılır. */ begun?(table: Table): Promise<void> }

const ARMS = { sword: RANK, staff: RANK, bow: RANK } as const;
/** Yükleme payları: savaş, arena, gövdeler; gerisi ısınma. */
const SHARE = { fight: 0.2, stage: 0.5, hero: 0.68 };

/** Oyunun bastığı arena: arazi, saat ve katılar birlikte değişir. Takım arenalarında gök adası yoktur. */
class Standing implements Ground {
  plan!: ArenaPlan;
  constructor(private readonly game: Game, id: ArenaId) { this.move(id); }
  move(id: ArenaId): void {
    const { game } = this; for (const s of this.plan?.solids ?? []) game.solids.remove(s); for (const d of this.plan?.field.decks ?? []) game.solids.removeDeck(d);
    const plan = this.plan = planOf(id); game.provide('terrain', plan.ground); game.air.hour = plan.field.hour; for (const s of plan.solids) game.solids.add(s); for (const d of plan.field.decks ?? []) game.solids.addDeck(d);
    raiseCover(game.solids, plan.field.solids.length > 0); game.solids.roofs = false; game.nature = STILL;
  }
}

function sit({ renderer, scene, camera }: Pick<Screen, 'renderer' | 'scene' | 'camera'>, { client, clock, seed = 1, lang, quality }: Side, sew?: (game: Game) => Tailor): Table {
  const game = new Game({ renderer, scene, camera, seed, save: forgetful(), ...(lang && { lang }), ...(quality && { quality }) }), place = new Standing(game, client.plan.arena), player = new Player(game);
  return { game, player, bout: new Bout(game, player, client, place, clock, sew?.(game)) };
}

/** Sınamanın ucu. */
export async function openBlind(side: Side): Promise<Table> {
  const table = sit({ renderer: DUMB, scene: new Scene(), camera: new PerspectiveCamera(50, 16 / 9, 0.1, 4000) }, side), { game, player, bout } = table;
  await game.systems.add(bout); await game.systems.add(player); player.wear(bare(player)); await game.systems.add(fence(bout)); return table;
}

/** Oyuncunun ucu. Büyülerin ışıkları arena derlenmeden önce sahnededir; ışık sayısı bir daha değişmez. */
export async function openSeen(screen: Screen, side: Side): Promise<Seen> {
  let warm = false;
  const table = sit(screen, side, ({ ctx }) => async ({ view }, outfit) => {
    const body = await createHeroBody(ctx, view, outfit, ARMS); if (warm) await warmPart(ctx, body.object); return body; // İlk kadroyu `warmAll` topluca ısıtır.
  }), { game, player, bout } = table, { systems, ctx } = game, tell = screen.loading ?? ((): void => undefined);
  systems.adopt({ id: 'arena-gorus', dispose: clearSight(ctx.scene, player.position) });
  await systems.add(bout); await systems.add(player); await systems.add(fence(bout));
  const stage = new ArenaStage(ctx, () => game.fx.gray), seal = new SealView(ctx); systems.adopt({ id: 'takim-muhur', dispose: () => seal.dispose() }); stage.prepare(bout.plan);
  const atlas = prepareAtlas(ctx.renderer), hero = createHeroBody(ctx, player.motionView, side.client.gear.outfit, ARMS); bout.cloak();
  await Promise.all([screen.begun?.(table), atlas]);
  const fight = inSlices(bout.fight.combat.rehearse()).then(() => tell(SHARE.fight)), first = bout.plan;
  const [mine] = await Promise.all([hero, stage.show(first, fight), ...bout.figures.map((f) => f.dressing)]); tell(SHARE.stage);
  player.wear(mine); systems.adopt(stage); game.draw = () => stage.draw(); warm = true;
  game.advance(0); tell(SHARE.hero); await warmAll(game, (k) => tell(SHARE.hero + (1 - SHARE.hero) * k), true);
  stage.effects(); void game.marks.prepare(ctx.renderer);
  return { ...table, stage, mine, seal };
}
