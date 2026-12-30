/** Nal evresi: sesi, tozu, çiçeği ve kameranın salınımını klibin gerçek basışlarına bağlar. Evreler `lab=at&basis=1` ile ölçülür. */
import { GAITS, type Gait } from '../../creatures/at/gait';

interface Beat { /** Nalın yere değdiği evre, 0..1. */ at: number; /** Gövdenin ortasından ileri ve sağa, m. */ fore: number; side: number; gain: number }
const FORE = 1.31, HIND = 0.02, SIDE = 0.17;
const beat = (at: number, end: number, side: number, gain: number): Beat => ({ at, fore: end, side: side * SIDE, gain });
/** Yürüyüş dört eşit, tırıs iki çapraz, eşkin üç, dörtnal dört kümeli vuruş; en ağırı gövdeyi taşıyan ayak. */
export const BEATS: Record<Gait, readonly Beat[]> = {
  yuruyus: [beat(0.215, FORE, -1, 0.5), beat(0.435, HIND, 1, 0.4), beat(0.715, FORE, 1, 0.5), beat(0.96, HIND, -1, 0.4)],
  tiris: [beat(0.468, FORE, -1, 0.58), beat(0.975, FORE, 1, 0.66)],
  eskin: [beat(0.24, FORE, 1, 0.85), beat(0.52, FORE, -1, 0.7), beat(0.99, HIND, 1, 0.55)],
  dortnal: [beat(0.005, HIND, 1, 0.62), beat(0.105, HIND, -1, 0.72), beat(0.325, FORE, 1, 1), beat(0.455, FORE, -1, 0.85)],
  tamhiz: [beat(0.01, HIND, 1, 0.68), beat(0.115, HIND, -1, 0.8), beat(0.32, FORE, 1, 1), beat(0.47, FORE, -1, 0.86)],
};

export class Hooves {
  private phase = 0;
  private clip = '';

  /** `phase` çalan klibin evresi; geçilen vuruşlarda `strike` çağrılır. */
  update(clip: string, phase: number, strike: (b: Beat) => void): void {
    const beats = BEATS[clip as Gait] as readonly Beat[] | undefined, known = this.clip in GAITS, from = this.phase;
    this.clip = clip; this.phase = phase;
    if (!beats || !known || phase === from) return;
    const to = phase < from ? phase + 1 : phase;
    for (const b of beats) if ((b.at > from && b.at <= to) || (b.at + 1 > from && b.at + 1 <= to)) strike(b);
  }
}
export type { Beat };
