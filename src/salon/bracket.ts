/** Üç ile sekiz kişi arası turnuva ağacı: çeyrek finaller, yarı finaller, final ve üçüncülük. Saf; oyuncular 0..7 sıralarıdır. */
import { MOST_PLAYERS, type GameId, type Pair, type Side } from './protocol';

export interface Slot { /** İlki odayı kurar; oyuncusu henüz belli olmayan koltuk -1. */ seats: Pair; winner: Side | null }
export type Tree = Partial<Record<GameId, Slot>>;
const slot = (a = -1, b = -1): Slot => ({ seats: [a, b], winner: null });
const QUARTERS = ['q0', 'q1', 'q2', 'q3'] as const;
type Seat = [GameId, Side];
/** Kazananın ve kaybedenin oturacağı koltuk. */
const NEXT: Partial<Record<GameId, { win: Seat; lose?: Seat }>> = {
  q0: { win: ['s0', 0] }, q1: { win: ['s0', 1] }, q2: { win: ['s1', 0] }, q3: { win: ['s1', 1] },
  s0: { win: ['f', 0], lose: ['t', 0] }, s1: { win: ['f', 1], lose: ['t', 1] },
};

/** İki oyuncusu da belli: oynanabilir. */
export const full = (s: Slot): boolean => s.seats[0] >= 0 && s.seats[1] >= 0;

/** Eşler rastgele çekilir (Fisher-Yates). Ağaç baştan bütün kurulur; en az kişi beklesin diye ilk turu atlayanlar doğrudan yarı finale (üç kişide finale) oturur. */
export function draw(random: () => number, players: number): Tree {
  if (players < 3 || players > MOST_PLAYERS) throw new Error(`turnuva ${players} kişiyle kurulmaz`);
  const order = Array.from({ length: players }, (_, i) => i);
  for (let i = players - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j]!, order[i]!]; }
  if (players === 3) return { s0: slot(order[0], order[1]), f: slot(-1, order[2]) };
  const tree: Tree = { s0: slot(), s1: slot(), f: slot(), t: slot() }, played = players - 4;
  QUARTERS.forEach((q, i) => {
    if (i < played) { tree[q] = slot(order[2 * i], order[2 * i + 1]); return; }
    const [game, side] = NEXT[q]!.win; tree[game]!.seats[side] = order[played + i]!;
  });
  return tree;
}

export const winnerOf = (s: Slot): number => s.seats[s.winner!];
export const loserOf = (s: Slot): number => s.seats[s.winner === 0 ? 1 : 0];

/** Bitenlerin oyuncularını sonraki maçlarına oturtur; iki oyuncusu da yeni belli olanların adını döner. */
export function advance(tree: Tree): GameId[] {
  // Final ve üçüncülüğü baştan tutmayan eski kayıt da sürer.
  if (tree.s0 && tree.s1) { tree.f ??= slot(); tree.t ??= slot(); }
  const next: GameId[] = [];
  for (const [id, to] of Object.entries(NEXT) as [GameId, { win: Seat; lose?: Seat }][]) {
    const from = tree[id]; if (!from || from.winner === null) continue;
    for (const [at, who] of [[to.win, winnerOf(from)], [to.lose, loserOf(from)]] as const) {
      const game = at && tree[at[0]]; if (!game || game.seats[at[1]] >= 0) continue;
      game.seats[at[1]] = who; if (full(game)) next.push(at[0]);
    }
  }
  return next;
}

/** Birinciden sonuncuya; turnuva bitmediyse null. Çeyrek finalde elenenler sona, maç sırasıyla. */
export function ranking(tree: Tree): number[] | null {
  const { f, t, s0 } = tree;
  if (!f || f.winner === null || (tree.s1 && (!t || t.winner === null))) return null;
  return [winnerOf(f), loserOf(f), ...(t ? [winnerOf(t), loserOf(t)] : [loserOf(s0!)]), ...QUARTERS.flatMap((q) => (tree[q] ? [loserOf(tree[q])] : []))];
}
