/** Dört kişilik turnuva ağacı: iki yarı final, sonra final ve üçüncülük. Saf; oyuncular 0..3 sıralarıdır. */
import type { GameId, Pair, Side } from './protocol';

export interface Slot { /** İlki odayı kurar. */ seats: Pair; winner: Side | null }
export type Tree = Partial<Record<GameId, Slot>>;
const slot = (a: number, b: number): Slot => ({ seats: [a, b], winner: null });

/** Eşler rastgele çekilir (Fisher-Yates). */
export function draw(random: () => number): Tree {
  const order = [0, 1, 2, 3];
  for (let i = 3; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  return { s0: slot(order[0]!, order[1]!), s1: slot(order[2]!, order[3]!) };
}

export const winnerOf = (s: Slot): number => s.seats[s.winner!];
export const loserOf = (s: Slot): number => s.seats[s.winner === 0 ? 1 : 0];

/** İki yarı final de bittiyse ikinci turu ekler; eklenenlerin adını döner. */
export function advance(tree: Tree): GameId[] {
  const { s0, s1, f } = tree;
  if (f || !s0 || !s1 || s0.winner === null || s1.winner === null) return [];
  tree.f = slot(winnerOf(s0), winnerOf(s1)); tree.t = slot(loserOf(s0), loserOf(s1));
  return ['f', 't'];
}

/** Birinciden dördüncüye; turnuva bitmediyse null. */
export const ranking = ({ f, t }: Tree): number[] | null => (f && t && f.winner !== null && t.winner !== null ? [winnerOf(f), loserOf(f), winnerOf(t), loserOf(t)] : null);
