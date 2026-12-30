/** Koruyucunun oyuncuya bıraktığı yer: aşama ilerledikçe daralan alan ve uzaktan, havadan, köşeden güvenle dövüşmenin karşılığı. Saf hesap; çizim `eruption`dadır. */
import { MathUtils } from 'three';

/** Aşamaya göre dövüşün temposu: dolanış sn, vuruşun zincirle sürme payı, yerin yarılma aralığı sn ve sayısı. */
export interface Tempo { pace: number; chain: number; every: number; spots: number }
export const TEMPO: readonly Tempo[] = [{ pace: 0.9, chain: 0.6, every: Infinity, spots: 0 }, { pace: 0.5, chain: 0.9, every: 7.5, spots: 3 }, { pace: 0.24, chain: 1, every: 5.5, spots: 4 }];
/** Uzaktan atış: bu uzaklıktan sonra hasar azalır, m; bu kadar sn uzakta kalana ulaşan hamleler sıklaşır. */
export const FAR = { from: 27, to: 46, least: 0.2, camp: 20, patience: 4 };
/** Havada duran: bu kadar sn sonra altından sütun fışkırır, sonra bu aralıkla. */
export const HOVER = { patience: 5, every: 3.4, spots: 2, cool: 2 };
/** Dibine yapışan: bu kadar sn sonra çevresini süpüren hamleler sıklaşır. */
export const HUG = { patience: 4.5 };
/** Üst üste çöküş zorlaşır: her çöküşün payı ve en çok katı; kalkınca bu kadar sn duruşu dolmaz. */
export const RISEN = { harder: 0.22, most: 1.9, firm: 4 };
/** Tek vuruş, ya da bu kadar sn içinde üst üste binen vuruşlar, canın bu payını geçmez. */
export const MERCY = { share: 0.35, window: 0.5 };

interface Stay { far: number; air: number; near: number }

export class Pressure {
  /** Oyuncunun kaçındığı dövüş; hamle seçimi buna göre kayar. */ readonly mood = { away: false, aloft: false, hugging: false };
  /** Kişi başına uzakta, havada ve dipte geçen süre; tek kişide bir tanedir. */ private readonly stays: Stay[] = [{ far: 0, air: 0, near: 0 }];
  private at = 0;
  private due = 0;
  private falls = 0;
  private firm = 0;
  private dealt = 0;
  private dealtAt = -Infinity;

  reset(): void { for (const s of this.stays) s.far = s.air = s.near = 0; this.at = this.falls = this.firm = this.dealt = 0; this.due = TEMPO[1]!.every / 2; this.dealtAt = -Infinity; this.mood.away = this.mood.aloft = this.mood.hugging = false; }

  /** Bakılan kişi değişti: hesabı onunkidir. */
  attend(i: number): void { this.at = i; }
  /** Bakılmayanın da süresi işler. */
  linger(i: number, dt: number, gap: number, high: boolean, reach: number): void {
    const s = this.stays[i] ??= { far: 0, air: 0, near: 0 };
    s.far = gap > FAR.camp ? s.far + dt : 0;
    s.near = gap < reach && !high ? s.near + dt : 0;
    s.air = high ? s.air + dt : Math.max(0, s.air - HOVER.cool * dt);
  }
  /** Her karede; `gap` oyuncuya uzaklık, görünmüyorsa null. Bu karede yarılacak yerlerin sayısını verir. `busy`: çökmüş ya da kükrüyor. */
  step(dt: number, gap: number | null, high: boolean, reach: number, tempo: Tempo, busy: boolean): number {
    const { mood } = this;
    this.firm = Math.max(0, this.firm - dt);
    if (gap === null) return 0;
    this.linger(this.at, dt, gap, high, reach); const s = this.stays[this.at]!;
    mood.away = s.far > FAR.patience; mood.aloft = s.air > HOVER.patience; mood.hugging = s.near > HUG.patience;
    if (busy) return 0;
    const every = mood.aloft ? Math.min(HOVER.every, tempo.every) : tempo.every;
    if (every === Infinity) { this.due = 0; return 0; }
    this.due = Math.min(this.due, every) - dt;
    if (this.due > 0) return 0;
    this.due = every;
    return Math.max(tempo.spots, mood.aloft ? HOVER.spots : 0);
  }
  /** Uzaktan gelen vuruşun işleyen payı; koruyucunun görmediği yerden gelen en azıdır. */
  share(gap: number | undefined): number { return gap === undefined ? FAR.least : 1 - (1 - FAR.least) * MathUtils.smoothstep(gap, FAR.from, FAR.to); }
  /** Duruşu yıpratan vuruşun işleyen payı. */
  strain(): number { return this.firm > 0 ? 0 : 1 / Math.min(RISEN.most, 1 + RISEN.harder * this.falls); }
  /** Çöktü ve kalkacak. */
  fell(down: number): void { this.falls++; this.firm = down + RISEN.firm; }
  /** Vuruşun oyuncuya işleyeni. */
  temper(amount: number, maxHp: number, time: number): number {
    if (time - this.dealtAt > MERCY.window) { this.dealt = 0; this.dealtAt = time; }
    const given = Math.max(0, Math.min(amount, maxHp * MERCY.share - this.dealt));
    this.dealt += given;
    return given;
  }
}
