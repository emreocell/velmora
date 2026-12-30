import type { MarkInput, MarkKind } from '../contracts';
import { Grid } from './grid';

export const MARK_KINDS: readonly MarkKind[] = ['scorch', 'glass', 'frost', 'cut', 'wet', 'crater'];
/** Doku kanalı: R yanık/cam/krater, G buz, B kesik, A ıslak. */
export const MARK_CHANNEL: Record<MarkKind, number> = { scorch: 0, glass: 0, crater: 0, frost: 1, cut: 2, wet: 3 };
export const CUT_ASPECT = 0.16;
const CELL = 16;
const CAPACITY = 6000;
const TRIM = 600;
const FORMAT = 1;
const STRIDE = 7;

/** İzlerin listesi: kayıt ve oyun sorguları buradan, ekran kartı hiç okunmadan. */
export class MarkLog {
  readonly list: MarkInput[] = [];
  private grid = new Grid<MarkInput>(CELL);

  /** Sığmayan eski izler atıldıysa true; doku baştan çizilmeli. */
  add(m: MarkInput): boolean {
    this.list.push(m);
    this.grid.insert(m, m.x, m.z, m.radius);
    if (this.list.length <= CAPACITY) return false;
    this.replace(this.list.slice(TRIM));
    return true;
  }

  sample(x: number, z: number, kind: MarkKind): number {
    let best = 0;
    const cell = this.grid.at(x, z);
    if (cell) for (const m of cell) if (m.kind === kind) best = Math.max(best, coverage(m, x, z));
    return best;
  }

  serialize(): string {
    const flat: number[] = [FORMAT];
    for (const m of this.list) flat.push(MARK_KINDS.indexOf(m.kind), round(m.x, 10), round(m.z, 10), round(m.radius, 100), round(m.strength, 100), m.seed, round(m.angle ?? 0, 100));
    return JSON.stringify(flat);
  }

  /** Tanınmayan veri sessizce boş liste olur. */
  restore(data: string): void {
    let flat: unknown = null;
    try { flat = JSON.parse(data); } catch { /* bozuk kayıt */ }
    const marks: MarkInput[] = [];
    if (Array.isArray(flat) && flat[0] === FORMAT && flat.every(Number.isFinite)) {
      for (let i = 1; i + STRIDE <= flat.length; i += STRIDE) {
        const [k, x, z, radius, strength, seed, angle] = flat.slice(i, i + STRIDE) as [number, number, number, number, number, number, number];
        const kind = MARK_KINDS[k];
        if (kind) marks.push({ kind, x, z, radius, strength, seed, angle });
      }
    }
    this.replace(marks);
  }

  private replace(marks: MarkInput[]): void {
    this.list.length = 0;
    this.grid.clear();
    for (const m of marks) { this.list.push(m); this.grid.insert(m, m.x, m.z, m.radius); }
  }
}

const round = (v: number, k: number): number => Math.round(v * k) / k;
const coverage = (m: MarkInput, x: number, z: number): number => {
  let dx = x - m.x, dz = z - m.z;
  if (m.kind === 'cut') {
    const c = Math.cos(m.angle ?? 0), s = Math.sin(m.angle ?? 0);
    [dx, dz] = [dx * c + dz * s, (dz * c - dx * s) / CUT_ASPECT];
  }
  return m.strength * Math.min(1, 2 * Math.max(0, 1 - Math.hypot(dx, dz) / m.radius));
};
