/** Robot maçları dizisi: aynı maçın iki ekranda yazılan bütün tur sonuçları, sınama ve denge sayıları için. */
import type { Weapon } from '../contracts';
import { ELEMENTS } from '../game/spellbook';
import { ROWS } from './balance';
import { readGear, type Gear, type MatchView } from './protocol';
import { MATCH, other, type Seat } from './rules';
import { USUAL, mostRounds, roundSeconds, type Terms } from './terms';
import { arena, verdict } from './testkit';

/** Turun kapandığı anda bir ekranda yazan. */
export interface Tally { round: number; wins: [number, number]; hp: [number, number]; last: Seat | null }
export interface Played {
  seed: number; gears: readonly [Gear, Gear]; rounds: [Tally[], Tally[]]; ends: [ReturnType<typeof verdict>, ReturnType<typeof verdict>];
  /** Kahramanların başındaki ve çubuklardaki can: [benim, onun], koltuk sırasıyla. */ bars: [number, number][];
  /** Maçın süresi ve iki ekranın aynı sonucu yazması arasındaki en uzun an, sn. */ seconds: number; apart: number;
  /** Bir oyuncunun aralıksız kilitli kaldığı en uzun süre, sn. */ locked: number;
  /** Koltuk koltuk: her silahla yapılan hasar ve değişim sayısı. */ dealt: [Record<Weapon, number>, Record<Weapon, number>]; swaps: [number, number];
  /** Silah eldeyken geçen süre (sn) ve yenen hasar. */ held: Record<Weapon, number>; taken: Record<Weapon, number>;
  lost: number; denied: number; dodged: number; hits: number;
}

const ARMS: readonly Weapon[] = ['staff', 'sword', 'bow'], LOSS = 0.02, JITTER = 0.012, STEP = 1 / 60;
/** Bütün turlar uzasa bile maçın sığdığı süre, sn. */
const limit = (t: Terms): number => mostRounds(t) * (MATCH.count + roundSeconds(t) + MATCH.rest);
/** Son iletiler iki uca da varsın diye, sn. */
const SETTLE = 2;
/** Tohum silah ve elementleri de seçer: dokuz ardışık tohum bütün silah eşlerini dolaşır. */
const gearsOf = (seed: number): [Gear, Gear] => [
  readGear({ weapon: ARMS[seed % 3]!, element: ELEMENTS[seed % 4]!, outfit: 'cirak' }),
  readGear({ weapon: ARMS[Math.floor(seed / 3) % 3]!, element: ELEMENTS[(seed + 1) % 4]!, outfit: 'gokcizer' }),
];

export async function play(seed: number, delay: number, terms: Terms = USUAL): Promise<Played> {
  const gears = gearsOf(seed), rounds: Played['rounds'] = [[], []], marks: [number[], number[]] = [[], []]; let now = 0, denied = 0, dodged = 0, hits = 0, locked = 0; const none = (): Record<Weapon, number> => ({ sword: 0, staff: 0, bow: 0 }), dealt: Played['dealt'] = [none(), none()], swaps: Played['swaps'] = [0, 0], held = none(), taken = none();
  const listen = ([0, 1] as const).map((seat) => ({
    match: (view: MatchView, was: MatchView) => { if (view.phase !== was.phase && (view.phase === 'rest' || view.phase === 'done')) { rounds[seat].push({ round: view.round, wins: [...view.wins], hp: [...view.hp], last: view.last }); marks[seat].push(now); } },
    deny: () => { denied++; }, dodged: () => { if (seat === 0) dodged++; }, swap: (s: Seat) => { if (s !== seat) swaps[s]++; },
    struck: (m: { seat: Seat; id: string; damage: number }) => { if (seat !== 0) return; hits++; const { weapon } = ROWS[m.id]!; if (weapon) dealt[other(m.seat)][weapon] += m.damage; taken[tables[m.seat].bout.vitals.weapon] += m.damage; },
  })) as unknown as Parameters<typeof arena>[3];
  const a = await arena(seed, { delay, jitter: JITTER, loss: LOSS }, gears, listen, terms), { clients, tables, room } = a, bound = [0, 0];
  for (const c of clients) c.wear(c.gear, true);
  const watch = (): void => { now += STEP; tables.forEach(({ bout }, i) => { if (bout.fighting) held[bout.vitals.weapon] += STEP; bound[i] = bout.fighting && bout.bound > 0 ? bound[i]! + STEP : 0; locked = Math.max(locked, bound[i]!); }); };
  while (now < limit(terms) && clients.some((c) => c.view.phase !== 'done')) a.run(STEP, watch); const seconds = now; a.run(SETTLE, watch);
  const bars = tables.map(({ bout }): [number, number] => [bout.player.hp, bout.foe.hp]); for (const t of tables) t.game.dispose();
  return { seed, gears, rounds, ends: [verdict(clients[0]), verdict(clients[1])], bars, seconds, apart: Math.max(0, ...marks[0].map((t, i) => Math.abs(t - (marks[1][i] ?? Infinity)))), locked, lost: room.wires.reduce((n, w) => n + w.lost, 0), denied, dodged, hits, dealt, swaps, held, taken };
}
/** Bir ekranın gözüyle canlar, ötekinin sırasına çevrilmiş. */
export const swapped = ([mine, his]: [number, number]): [number, number] => [his, mine];
