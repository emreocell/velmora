/** Nal evresi: sesi, tozu, çiçeği ve kameranın salınımını klibin gerçek basışlarına bağlar. Sabit evreleri ses labı kullanır. */
import type { Gait } from '../../creatures/at/gait';

interface Beat { /** Nalın yere değdiği evre, 0..1. */ at: number; foot: number; /** Gövdenin ortasından ileri ve sağa, m. */ fore: number; side: number; gain: number }
const FORE = 1.31, HIND = 0.02, SIDE = 0.17;
const beat = (at: number, end: number, side: number, gain: number): Beat => ({ at, foot: (end === FORE ? 0 : 2) + Number(side > 0), fore: end, side: side * SIDE, gain });
/** Yürüyüş dört eşit, tırıs iki çapraz, eşkin üç, dörtnal dört kümeli vuruş; en ağırı gövdeyi taşıyan ayak. */
export const BEATS: Record<Gait, readonly Beat[]> = {
  yuruyus: [beat(0.215, FORE, -1, 0.5), beat(0.435, HIND, 1, 0.4), beat(0.715, FORE, 1, 0.5), beat(0.96, HIND, -1, 0.4)],
  tiris: [beat(0.468, FORE, -1, 0.58), beat(0.975, FORE, 1, 0.66)],
  eskin: [beat(0.24, FORE, 1, 0.85), beat(0.52, FORE, -1, 0.7), beat(0.99, HIND, 1, 0.55)],
  dortnal: [beat(0.005, HIND, 1, 0.62), beat(0.105, HIND, -1, 0.72), beat(0.325, FORE, 1, 1), beat(0.455, FORE, -1, 0.85)],
  tamhiz: [beat(0.01, HIND, 1, 0.68), beat(0.115, HIND, -1, 0.8), beat(0.32, FORE, 1, 1), beat(0.47, FORE, -1, 0.86)],
};

export class Hooves {
  private readonly previous = new Float64Array(4);
  private known = false;

  /** Karışımda da aynı nalı izle. Uzayan uçuşta basış biraz gecikir. */
  update(clip: string, contacts: ArrayLike<number> | null, strike: (b: Beat) => void): void {
    const beats = BEATS[clip as Gait];
    if (!contacts || !beats) { this.known = false; return; }
    if (this.known) for (const b of beats) {
      const was = this.previous[b.foot]!, now = contacts[b.foot]!;
      if (was < 0 && now >= 0 && now - was < 0.5) strike(b);
    }
    this.previous.set(contacts);
    this.known = true;
  }
}
export type { Beat };
