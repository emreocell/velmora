/** Koruyucunun dikkati: sırayla değil, yakınlığa ve öfkesine göre döner. Saf hesap. */
import type { Vector3 } from 'three';
import type { Combatant, Rng } from '../contracts';
import { HEED } from './balance';

export class Heed {
  /** Bakılan koltuk ve ikinci hedef; yoksa -1. */ who = -1;
  mate = -1;
  private readonly heat: number[] = [];
  /** Üst üste kaç hamledir bakılıyor; bakılmayınca söner. */ private readonly stale: number[] = [];

  reset(): void { this.who = this.mate = -1; this.heat.length = this.stale.length = 0; }
  /** Koltuğun götürdüğü can, bütünün payı. */
  anger(seat: number, share: number): void { this.heat[seat] = (this.heat[seat] ?? 0) + share; }
  cool(dt: number): void { const k = Math.exp(-dt / HEED.fade); for (let s = 0; s < this.heat.length; s++) this.heat[s] = (this.heat[s] ?? 0) * k; }

  /** Bir hamle bitti: ayaktakilerden birine döner. */
  turn(units: readonly (Combatant | undefined)[], at: Vector3, rng: Rng): void {
    let first = -1, second = -1, best = -Infinity, next = -Infinity, all = 0;
    for (const h of this.heat) all += h ?? 0;
    units.forEach((u, s) => {
      if (!u?.alive) return;
      const gap = Math.hypot(u.position.x - at.x, u.position.z - at.z);
      const k = HEED.near / (1 + gap / HEED.reach) + (all > 0 ? (HEED.heat * (this.heat[s] ?? 0)) / all : 0) - HEED.stale * (this.stale[s] ?? 0) + HEED.whim * rng.next();
      if (k > best) { second = first; next = best; first = s; best = k; } else if (k > next) { second = s; next = k; }
    });
    units.forEach((_, s) => { this.stale[s] = s === first ? (this.stale[s] ?? 0) + 1 : (this.stale[s] ?? 0) * 0.5; });
    this.who = first; this.mate = second;
  }
}
