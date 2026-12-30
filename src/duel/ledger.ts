/** Kendi atışlarımın defteri: ekranda değen her vuruşu hangi atışın yaptığını ve toplam hasarın ne kadarı olduğunu bulur. */
import type { Damage, Element, Weapon } from '../contracts';
import { ROWS, isReaction, mostShare } from './balance';

interface Entry { n: number; id: string; weapon: Weapon | null; element: Element | null; stagger: number; full: number; from: number; until: number; left: number }
/** Atışın etkisi süresinden bu kadar sonra da sayılabilir (yankı), sn; anlık sayım payı, sn. */
const TAIL = 4, EARLY = 0.12, CROWD = 24, CRUMB = 0.02;

export class Ledger {
  private readonly shots: Entry[] = [];
  clear(): void { this.shots.length = 0; }

  add(n: number, id: string, power: number, now: number): void {
    const row = ROWS[id]!; this.shots.push({ n, id, weapon: row.weapon, element: row.element, stagger: row.stagger, full: row.damage * power, from: now + row.impactAt * 0.5 - EARLY, until: now + row.duration + TAIL, left: mostShare(id) });
    if (this.shots.length > CROWD) this.shots.shift();
  }
  /** Vuruşu yapan atış ve payı; sahibi yoksa null. */
  match(d: Damage, now: number): { n: number; share: number } | null {
    let best: Entry | null = null, rank = 0;
    for (const s of this.shots) {
      if (now < s.from || now > s.until || s.left < CRUMB || s.element !== d.element) continue;
      const same = Math.abs(s.stagger - d.stagger) < 1e-3, reaction = isReaction(s.id); if (reaction ? d.weapon !== null || !same : d.weapon === null ? !d.element : s.weapon !== d.weapon) continue;
      const score = (reaction ? 2 : 0) + (same ? 1 : 0); if (score >= rank) { best = s; rank = score; }
    }
    if (!best) return null; const share = Math.min(best.left, d.amount / best.full); best.left -= share; return share > 0 ? { n: best.n, share } : null;
  }
}
