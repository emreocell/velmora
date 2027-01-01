/** Düellonun oyununu kurar: çizen uç bütün arenayla, kör uç yalnız zemin ve katılarla. İkisinde de aynı kahraman ve aynı savaş çalışır. */
import { Object3D, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { inSlices, warmAll, warmPart } from '../app/warmup';
import { raiseCover } from '../combat/cover';
import { STILL, type Nature } from '../core/nature';
import type { Lang, Quality } from '../contracts';
import { Game } from '../core/game';
import { createSave, type Save } from '../core/save';
import { prepareAtlas } from '../fx/particles/atlas';
import { Player } from '../player';
import type { HeroBody } from '../player/figure';
import { createHeroBody, type HeroFigure } from '../player/hero/body';
import { windAt, type Sky } from './arena/isles';
import { planOf, type ArenaPlan } from './arena/plan';
import { ArenaStage } from './arena/stage';
import { Bout, fence, type Ground } from './bout';
import type { DuelClient } from './client';
import { clearSight } from './visibility';
import { RANK } from './foeSpells';
import type { ArenaId } from './terms';

export interface Side {
  client: DuelClient; /** Saniye; iki uç aynı saati paylaşmak zorunda değildir. */ clock: () => number;
  seed?: number; lang?: Lang; quality?: Quality; save?: Save;
}
export interface Table { game: Game; player: Player; bout: Bout }
export interface Seen extends Table { stage: ArenaStage; mine: HeroFigure; his: HeroFigure }
export interface Screen { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; /** Yükleme payı, 0..1. */ loading?(k: number): void; /** Çekirdek hazır, arena daha yok: ekranlar burada açılır. */ begun?(table: Table): Promise<void>; /** Her şey yerinde, son derlemeden önce. */ framed?(table: Table): void }

const ARMS = { sword: RANK, staff: RANK, bow: RANK } as const;
const SHARE = { fight: 0.2, stage: 0.55, hero: 0.68 };

/** Hikâyenin kaydına dokunmayan, sayfayla birlikte unutulan defter. */
export const forgetful = (): Save => { const kept = new Map<string, string>(); return createSave({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) }); };

/** Çizmeyen ekran kartı: sorulan yeteneği söyler, gerisini yutar. */
const KNOWN: Record<string, unknown> = { extensions: { has: () => false }, capabilities: { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 1 }, domElement: { width: 640, height: 360 }, getRenderTarget: () => null };
export const DUMB = new Proxy(KNOWN, { get: (t, k) => (k in t ? t[k as string] : () => undefined) }) as unknown as WebGLRenderer;
const HAND = new Vector3(0, 1.2, 0);
export const bare = (player: Player): HeroBody => ({ object: new Object3D(), update() {}, settle() {}, hold() {}, dispose() {}, tail: (out) => out.copy(player.position), tip: (out) => out.copy(player.position).add(HAND) });

/** Adaların havası: yükselen sütunlar ve altta bulut denizi. */
const natureOf = ({ winds, cloud }: Sky): Nature => ({ cloudAt: () => cloud, air: (x, y, z, out) => windAt(winds, x, y, z, out) });
/** Oyunun bastığı arena: arazi, saat ve katılar birlikte değişir. */
class Standing implements Ground {
  plan!: ArenaPlan;
  constructor(private readonly game: Game, id: ArenaId) { this.move(id); }
  move(id: ArenaId): void {
    const { game } = this; for (const s of this.plan?.solids ?? []) game.solids.remove(s); for (const d of this.plan?.field.decks ?? []) game.solids.removeDeck(d);
    const plan = this.plan = planOf(id); game.provide('terrain', plan.ground); game.air.hour = plan.field.hour; for (const s of plan.solids) game.solids.add(s); for (const d of plan.field.decks ?? []) game.solids.addDeck(d);
    raiseCover(game.solids, plan.field.solids.length > 0); game.solids.roofs = plan.field.sky !== undefined; game.nature = plan.field.sky ? natureOf(plan.field.sky) : STILL;
  }
}

function sit({ renderer, scene, camera }: Pick<Screen, 'renderer' | 'scene' | 'camera'>, { client, clock, seed = 1, lang, quality, save = forgetful() }: Side): Table {
  const game = new Game({ renderer, scene, camera, seed, save, ...(lang && { lang }), ...(quality && { quality }) });
  const place = new Standing(game, client.terms.arena), player = new Player(game); return { game, player, bout: new Bout(game, player, client, place, clock) };
}

/** Robotun ve sınamanın ucu. */
export async function openBlind(side: Side): Promise<Table> {
  const table = sit({ renderer: DUMB, scene: new Scene(), camera: new PerspectiveCamera(50, 16 / 9, 0.1, 4000) }, side), { game, player, bout } = table;
  await game.systems.add(bout); await game.systems.add(player); player.wear(bare(player)); await game.systems.add(fence(bout)); return table;
}

/** Oyuncunun ucu. Büyülerin ışıkları arena derlenmeden önce sahnededir; ışık sayısı bir daha değişmez. */
export async function openSeen(screen: Screen, side: Side): Promise<Seen> {
  const table = sit(screen, side), { game, player, bout } = table, { systems, ctx } = game, tell = screen.loading ?? ((): void => undefined);
  systems.adopt({ id: 'arena-gorus', dispose: clearSight(ctx.scene, player.position) });
  // İlk oda haberi iki oyuncuyu da yerleştirir. Gövdeler inene dek geçici gövde yeter.
  await systems.add(bout); await systems.add(player); await systems.add(fence(bout));
  const stage = new ArenaStage(ctx, () => game.fx.gray);
  stage.prepare(bout.plan);
  const atlas = prepareAtlas(ctx.renderer);
  const actors = Promise.all([
    createHeroBody(ctx, player.motionView, side.client.gear.outfit, ARMS),
    createHeroBody(ctx, bout.foe.view, undefined, ARMS),
  ]);
  await Promise.all([screen.begun?.(table), atlas]);
  const fight = inSlices(bout.fight.combat.rehearse()).then(() => tell(SHARE.fight));
  const [[mine, his]] = await Promise.all([actors, stage.show(bout.plan, fight)]);
  tell(SHARE.stage);
  player.wear(mine); bout.foe.wear(his); bout.tailor = async ({ view }, outfit) => { const body = await createHeroBody(ctx, view, outfit, ARMS); await warmPart(ctx, body.object); return body; }; systems.adopt(stage); game.draw = () => stage.draw();
  screen.framed?.(table); game.advance(0); tell(SHARE.hero);
  await warmAll(game, (k) => tell(SHARE.hero + (1 - SHARE.hero) * k), true);
  stage.effects();
  void game.marks.prepare(ctx.renderer);
  return { ...table, stage, mine, his };
}
