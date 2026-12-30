/** Ustalık: her element ayrı ayrı, beş basamakta güçlenir. Saf mantık; olayları `game/mastery.ts` dinler, büyüye etkisini `CombatSystem` verir. */
import type { Element } from '../contracts';
import { ELEMENTS, type HeldTier } from './balance';

export type Rank = 1 | 2 | 3 | 4 | 5;
export const TOP_RANK = 5;
/** Basamağa varmak için toplam puan; ilki başlangıçtır. */
export const STEPS: readonly number[] = [0, 6, 27, 64, 120];
/** Basamak başına hasar katı. */
export const MIGHT_PER_RANK = 1.08;
/** Son basamağın elementinden doğan tepkime bu kadar güçlüdür. */
export const REACTION_AT_TOP = 1.25;
/** Basılı tutmanın iki kademesini, ek vuruşu ve son biçimi açan basamaklar. */
export const HOLD_RANK: Record<HeldTier, Rank> = { 1: 2, 2: 4 };
export const EXTRA_RANK = 3;

/** `hit`: atış başına değen her hedef. `first`: elementin bir türe ilk değişinde eklenir. `again`: yeniden doğan koruyucuyu yenmek. */
export const GAIN = { hit: 1, first: 4, reaction: 3, again: 14 } as const;
/** Aynı türden bu kadar kazanç, sonrakini yarıya indirir; `least` tabandır. Tepkime iki element ister, daha geç eskir. */
const WEAR = { hit: 14, reaction: 9, least: 0.08 } as const;
/** Bir koruyucu yatışınca eskimenin kalan payı: yol ilerledikçe tanıdık düşman yeniden öğretir. */
const REFRESHED = 0.4;
/** Aynı koruyucuyu art arda yenmenin her seferinde kalan payı ve tabanı. */
const REPEAT = { keep: 0.55, least: 0.1 } as const;

/** Koruyucunun armağan ettiği element; `null` en geride kalana gider. */
export const GUARDIAN_ELEMENT: Record<string, Element | null> = {
  'stone-sentinel': 'storm', 'cliff-crane': 'wind', 'root-mother': 'fire', 'frost-stag': 'frost', 'last-guardian-storm': 'storm', 'last-guardian-crown': null,
};

export interface MasterySave { points: Record<Element, number>; worn: Record<string, number>; felled: string[]; again: { kind: string; times: number } | null }

export const rankAt = (points: number): Rank => { let rank = 1; while (rank < TOP_RANK && points >= STEPS[rank]!) rank++; return rank as Rank; };
/** Basamağın içindeki yol, 0..1; son basamakta 1. */
export const shareAt = (points: number): number => { const rank = rankAt(points); return rank === TOP_RANK ? 1 : (points - STEPS[rank - 1]!) / (STEPS[rank]! - STEPS[rank - 1]!); };
const pointsAt = (rank: Rank, share: number): number => (rank >= TOP_RANK ? STEPS[TOP_RANK - 1]! : STEPS[rank - 1]! + share * (STEPS[rank]! - STEPS[rank - 1]!));
export const mightOf = (rank: number): number => MIGHT_PER_RANK ** (rank - 1);
/** Tepkimede iki elementten birinin son basamakta olması yeter. */
export const reactionMight = (a: number, b: number): number => (Math.max(a, b) >= TOP_RANK ? REACTION_AT_TOP : 1);

const four = (value: number): Record<Element, number> => ({ fire: value, frost: value, wind: value, storm: value });

export class Mastery {
  readonly points = four(0);
  private worn: Record<string, number> = {};
  private felled: string[] = [];
  private again: MasterySave['again'] = null;

  /** `rise` her yeni basamakta bir kez çağrılır. */
  constructor(private readonly rise: (element: Element, rank: Rank) => void = () => undefined) {}

  rank(element: Element): Rank { return rankAt(this.points[element]); }
  share(element: Element): number { return shareAt(this.points[element]); }
  has(kind: string): boolean { return this.felled.includes(kind); }
  /** Yatıştırılan koruyucu sayısı. */
  get wins(): number { return this.felled.length; }

  /** `worth`: basılı büyü kademesi kadar çok öğretir. */
  hit(element: Element, kind: string, worth = 1): void { const key = `${element}:${kind}`, first = key in this.worn ? 0 : GAIN.first; this.add(element, first + GAIN.hit * worth * this.wear(key, WEAR.hit)); }
  /** Tepkime iki elemente de öğretir. */
  react(a: Element, b: Element): void { const gain = GAIN.reaction * this.wear(`${a}-${b}`, WEAR.reaction); this.add(a, gain); this.add(b, gain); }
  /** İlk kez yenilen koruyucu elementine tam bir basamak verir; içinde bulunulan basamaktaki yol korunur. */
  calm(kind: string): void {
    if (!(kind in GUARDIAN_ELEMENT) || this.has(kind)) return;
    this.felled.push(kind); for (const key in this.worn) this.worn[key]! *= REFRESHED;
    const element = this.taughtBy(kind), rank = this.rank(element);
    if (rank < TOP_RANK) this.add(element, pointsAt((rank + 1) as Rank, this.share(element)) - this.points[element]);
  }
  /** Tekrar dövüşü: art arda aynı koruyucu giderek az öğretir, araya giren başkası sayacı başa alır. */
  repeat(kind: string): void {
    if (!(kind in GUARDIAN_ELEMENT)) return;
    this.again = this.again?.kind === kind ? { kind, times: this.again.times + 1 } : { kind, times: 0 };
    this.add(this.taughtBy(kind), GAIN.again * Math.max(REPEAT.least, REPEAT.keep ** this.again.times));
  }

  save(): MasterySave { return { points: { ...this.points }, worn: { ...this.worn }, felled: [...this.felled], again: this.again && { ...this.again } }; }
  /** Sessizce yerleşir; `rise` çağrılmaz. */
  restore(kept: MasterySave): void {
    for (const e of ELEMENTS) { const p = kept.points?.[e]; this.points[e] = Number.isFinite(p) ? Math.max(0, Math.min(STEPS[TOP_RANK - 1]!, p)) : 0; }
    this.worn = { ...kept.worn }; this.felled = [...(kept.felled ?? [])]; this.again = kept.again ?? null;
  }
  clear(): void { this.restore({ points: four(0), worn: {}, felled: [], again: null }); }

  private taughtBy(kind: string): Element { return GUARDIAN_ELEMENT[kind] ?? ELEMENTS.reduce((a, b) => (this.points[b] < this.points[a] ? b : a)); }
  private wear(key: string, half: number): number { const n = this.worn[key] ?? 0; this.worn[key] = n + 1; return Math.max(WEAR.least, 1 / (1 + n / half)); }
  private add(element: Element, gain: number): void {
    const before = this.rank(element); this.points[element] = Math.min(STEPS[TOP_RANK - 1]!, this.points[element] + gain);
    const now = this.rank(element); if (now > before) this.rise(element, now);
  }
}

/** Ustalık yazılmadan önceki kayıt: yatıştırılan koruyucu sayısı genel basamağı, her koruyucu ayrıca kendi elementini yükseltir. */
const EARNED_BY_WINS: readonly Rank[] = [1, 2, 2, 3, 3, 4, 5];
export const inherited = (felled: readonly string[]): MasterySave => {
  const base = EARNED_BY_WINS[Math.min(felled.length, EARNED_BY_WINS.length - 1)]!, points = four(pointsAt(base, 0));
  for (const kind of felled) { const e = GUARDIAN_ELEMENT[kind]; if (e) points[e] = Math.max(points[e], pointsAt(Math.min(TOP_RANK, base + 1) as Rank, 0)); }
  return { points, worn: {}, felled: [...felled], again: null };
};
