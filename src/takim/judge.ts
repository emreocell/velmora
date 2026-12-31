/** Kalabalıkta hedef ve pay: çember kimi kovalar, bir atış kime ne kadar vurur. Yer, mana ve an hesabı düellonun hakemindedir. */
import { ROWS } from '../duel/balance';
import type { Judge } from '../duel/judge';
import type { Cast } from '../duel/protocol';
import { SPREAD } from './balance';

/** Çemberi hedefini kovalayan atış: elementli asa büyüsü. */
export const hunts = (id: string): boolean => { const row = ROWS[id]!; return row.weapon === 'staff' && row.element !== null; };

/** Atanın o an gördüğü yerlere göre nişana en yakın koltuk; kovalamayan atışta ve kimse yoksa -1. `marks`: vurulabilecek olanlar, koltuk sırasıyla. */
export function preyOf(c: Cast, marks: readonly (Judge | null)[]): number {
  if (!hunts(c.id)) return -1;
  let best = -1, least = Infinity;
  for (let s = 0; s < marks.length; s++) {
    const p = marks[s]?.poseAt(c.t - (c.lag ?? 0))?.p; if (!p) continue;
    const far = Math.hypot(p[0] - c.a[0], p[2] - c.a[2]); if (far < least) { least = far; best = s; }
  }
  return best;
}

/** Bir atışın kurban başına hesabı. */
export class Tab {
  /** Çemberin avı; yoksa -1. */ readonly to: number;
  /** Kurbanın ekranının geriliği, koltuk sırasıyla, sn. */ readonly late: number[] = [];
  private readonly purses: ({ spent: number } | undefined)[] = [];
  private readonly order: number[] = [];
  constructor(to: number) { this.to = to; }
  purse(seat: number): { spent: number } { return this.purses[seat] ??= { spent: 0 }; }
  /** İlk değen tam, sonrakiler azalan pay alır. */
  part(seat: number): number { if (!this.order.includes(seat)) this.order.push(seat); return this.order[0] === seat ? 1 : SPREAD; }
}
