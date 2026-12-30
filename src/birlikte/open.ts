/** Çizmeyen uç: robotun ve sınamanın oyunu. Aynı kahraman, aynı koruyucu, aynı savaş; yalnız zemin dışarıdan gelir. */
import { PerspectiveCamera, Scene } from 'three';
import type { GameContext, Terrain } from '../contracts';
import { Game } from '../core/game';
import { DUMB, bare, forgetful } from '../duel/open';
import type { Places } from '../game/places';
import { Player } from '../player';
import { Bout, fence } from './bout';
import type { CoopClient } from './client';
import { Lair } from './lair';

export interface Table { game: Game; player: Player; bout: Bout }
export interface Side { client: CoopClient; clock: () => number; terrain: Terrain; places: Pick<Places, 'anchor'>; seed?: number; hosting?: () => boolean; loadModel?: GameContext['loadModel'] }

export async function openBlind({ client, clock, terrain, places, seed = 1, hosting = () => false, loadModel }: Side): Promise<Table> {
  const game = new Game({ renderer: DUMB, scene: new Scene(), camera: new PerspectiveCamera(50, 16 / 9, 0.1, 4000), seed, save: forgetful(), quality: 'low' }), { systems } = game; game.provide('terrain', terrain);
  if (loadModel) (game.ctx as { loadModel: GameContext['loadModel'] }).loadModel = loadModel;
  const player = new Player(game), bout = new Bout(game, player, client, new Lair(game.ctx, places), clock, hosting);
  await systems.add(bout); await systems.add(player); player.wear(bare(player)); await systems.add(fence(bout)); return { game, player, bout };
}
