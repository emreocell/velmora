/** Çizmeden iki robotla bütün maç: iki gerçek kahraman, iki gerçek savaş, bir oda ve gecikmeli hatlar. */
import { stubCanvas } from '../combat/testkit';
import { STEP } from '../core/loop';
import type { Weather } from '../net/memory';
import { Bot } from './bot';
import { DuelClient, type DuelEvents } from './client';
import { LocalRoom } from './local';
import { openBlind, type Table } from './open';
import type { Gear, MatchView } from './protocol';
import { USUAL, type Terms } from './terms';

export interface Arena { room: LocalRoom; clients: [DuelClient, DuelClient]; tables: [Table, Table]; bots: [Bot, Bot]; frame(): void; run(seconds: number, each?: () => void): void }

export async function arena(seed: number, weather: Weather, gears: readonly [Gear, Gear], listen: [DuelEvents, DuelEvents] = [{}, {}], terms: Terms = USUAL): Promise<Arena> {
  stubCanvas(); const room = new LocalRoom(seed, weather), clients: Arena['clients'] = [new DuelClient(), new DuelClient()]; clients[0].gear = gears[0]; clients[1].gear = gears[1]; clients[0].propose(terms);
  const settle = (): void => { for (let k = 0; k < 90; k++) { room.step(STEP); for (const c of clients) c.update(room.now, STEP); } };
  room.join(clients[0], '', 'Ada'); settle(); room.join(clients[1], clients[0].code, 'Deniz'); settle();
  const tables: Arena['tables'] = [await openBlind({ client: clients[0], clock: room.clock, seed: seed * 10 }), await openBlind({ client: clients[1], clock: room.clock, seed: seed * 10 + 1 })];
  const bots = tables.map((t, i) => { const bot = new Bot(t, room.rng.fork(`robot-${i}`)), mine = listen[i]!; t.bout.hooks = { ...mine, cast: (c) => { bot.sees(c); mine.cast?.(c); } }; return bot; }) as Arena['bots'];
  const frame = (): void => { room.step(STEP); tables.forEach((t, i) => { bots[i]!.step(STEP); t.game.advance(STEP); }); };
  return { room, clients, tables, bots, frame, run: (seconds, each) => { for (let k = 0; k < Math.round(seconds / STEP); k++) { frame(); each?.(); } } };
}
/** Bir ekranın maç sonunda yazdığı her şey. */
export const verdict = ({ view }: DuelClient): Pick<MatchView, 'phase' | 'round' | 'wins' | 'hp' | 'winner' | 'end'> => ({ phase: view.phase, round: view.round, wins: [...view.wins] as [number, number], hp: [...view.hp] as [number, number], winner: view.winner, end: view.end });
