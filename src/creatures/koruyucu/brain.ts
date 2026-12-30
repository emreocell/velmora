import type { Element, Rng } from '../../contracts';

export interface Move {
  name: string;
  /** Hazırlık, vuruştan sonraki toparlanma, sn. */ lead: number; recovery: number;
  radius: number; damage: number; element: Element | null;
  /** En uygun olduğu düz uzaklık aralığı, m. */ near?: number; far?: number;
  /** Uçan oyuncuya yalnız bu hamleler (`only`) ya da asla bunlar (`never`). */ air?: 'only' | 'never';
  /** Dövüşün bu aşamasından sonra açılır (0 baştan). */ phase?: number;
  weight?: number;
  /** Bunun ardından gelebilen vuruş; zincir böyle kurulur. */ chain?: string;
  /** Yalnız zincirden gelir. */ link?: boolean;
  /** Hedefin oyuncuyu izlemeyi bıraktığı an, hazırlığın payı. */ lock?: number;
  /** Oyuncunun önünü kestirir, sn. */ foresee?: number;
  /** Uyarı halkası çizilir: hedefin yerinde ya da koruyucunun çevresinde. */ ring?: 'target' | 'self' | 'none';
  /** Oyuncu arkadayken de seçilebilir; `behind` yalnız o zaman. */ around?: boolean; behind?: boolean;
}
export interface Sight { /** Düz uzaklık. */ gap: number; /** Oyuncunun yerden yüksekliği. */ up: number; /** Yüzünden sapma, radyan. */ off: number; phase: number;
  /** Uzakta bekliyor, havada duruyor, dibine yapışmış: bunlara ulaşan hamleler sıklaşır. */ away?: boolean; aloft?: boolean; hugging?: boolean }

/** Bundan yüksekteki oyuncu uçuyordur, m. */
export const ALOFT = 3.5;
/** Son hamleler yeniden seçilirken payları. */
const STALE = [0, 0.3, 0.65];
/** Aralığın dışında kalan metre başına ilgi kaybı; arkadaki oyuncuya düz hamlenin payı. */
/** Kaçınılan dövüşe yanıt: ulaşan hamlenin katı; uzağa ulaşan sayılan menzil, m. */
const ANSWER = 3, REACHES = 30;
const DRIFT = 0.16, BEHIND = 0.25, SIDE = 1.2, BACK = 1.9;

/** Hamleyi uzaklık, açı, uçuş ve son hamlelere göre seçer; aynı tohum aynı dövüşü verir. */
export class Brain {
  private readonly past: string[] = [];
  constructor(private rng: Rng) {}
  reset(rng: Rng): void { this.rng = rng; this.past.length = 0; }
  remember(name: string): void { this.past.unshift(name); this.past.length = Math.min(this.past.length, STALE.length); }
  /** İki dönüş arasındaki seçimler için: -1 ya da 1. */
  side(): number { return this.rng.next() < 0.5 ? -1 : 1; }
  between(a: number, b: number): number { return this.rng.range(a, b); }
  chance(k: number): boolean { return this.rng.next() < k; }

  choose(moves: readonly Move[], s: Sight): Move | undefined {
    let sum = 0;
    for (const m of moves) sum += this.score(m, s);
    let pick = this.rng.next() * sum;
    for (const m of moves) { const k = this.score(m, s); if (k > 0 && (pick -= k) <= 0) return m; }
    return undefined;
  }
  private score(m: Move, s: Sight): number {
    const flying = s.up > ALOFT;
    if (m.link || (m.phase ?? 0) > s.phase || (m.air === 'only' && !flying) || (m.air === 'never' && flying) || (m.behind && s.off < BACK)) return 0;
    const miss = Math.max(0, (m.near ?? 0) - s.gap, s.gap - (m.far ?? Infinity)), stale = this.past.indexOf(m.name);
    if (miss * DRIFT >= 1) return 0;
    const answers = (s.away && (m.far ?? 0) >= REACHES) || (s.aloft && m.air === 'only') || (s.hugging && (m.around || m.ring === 'self'));
    return (m.weight ?? 1) * (answers ? ANSWER : 1) * (1 - miss * DRIFT) * (stale < 0 ? 1 : STALE[stale]!) * (!m.around && !m.behind && s.off > SIDE ? BEHIND : 1);
  }
}
