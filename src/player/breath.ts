import { clamp, lerp, smooth, toward } from './maths';
import { BREATH, FLY, GLIDE, WING } from './tuning';

/** Bir uçuş adımında harcanan ve kazanılan emek. */
export interface Effort {
  /** 0..1 gaz; Shift basılı mı. */ throttle: number; boost: boolean;
  /** Yükselme tuşu basılı ya da burun yukarıda, 0..1. */ climb: number;
  /** Burnun ufkun altına eğimi, 0..1 (sinüs). */ dive: number;
  speed: number; clearance: number;
  /** Yükselen akımın dikey hızı, m/s. */ lift: number;
}

/** Uçuşun soluğu: hareket harcar; dalış, akım, halka ve yer geri verir. Çizimi ve sesi bilmez. */
export class Breath {
  value = 1;
  /** Tükendi: toparlanana ya da yere değene kadar geniş süzülüş. */ winded = false;
  private tiring = true;
  /** Uçuş basamağıyla derinleşir: her harcama buna bölünür; `deep` iken dalış ve çekiş soluğu geri doldurur. */ depth = 1;
  deep = false;
  /** Dalışta biriken, çekişte bir solukta boşalan hız payı, 0..1. */ charge = 0;
  /** Yükün üstünde olduğu süre: boşta yere yakın bekleyiş, sn. */ private idle = 0;

  /** Ayar kapalıysa hiç yorulmaz, asa eskisi gibi havada asılı kalır. */
  get tires(): boolean { return this.tiring; }
  set tires(on: boolean) { this.tiring = on; if (!on) this.reset(); }
  reset(): void { this.value = 1; this.winded = false; this.charge = this.idle = 0; }
  get ready(): boolean { return !this.tires || this.value >= BREATH.takeOff; }
  /** Son çeyrekte 0'dan 1'e yükselen uyarı; ışık, iz ve beden bunu izler. */
  get fatigue(): number { return !this.tires ? 0 : this.winded ? 1 : 1 - smooth(BREATH.low * 0.3, BREATH.low, this.value); }

  /** Lokma: hüner için öder. Tükenmişken alınamaz. */
  bite(cost: number): boolean {
    if (!this.tires) return true;
    if (this.winded) return false;
    this.add(-cost / this.depth);
    return true;
  }
  give(share: number): void { if (this.tires) this.add(share); }
  /** Ayak yerde: çabuk dolar. */
  rest(dt: number): void { this.idle = this.charge = 0; this.winded = false; this.add(dt / BREATH.rest); }

  fly(dt: number, e: Effort): void {
    this.charge = e.dive > GLIDE.diveFrom ? Math.min(1, this.charge + dt / GLIDE.chargeSeconds * smooth(FLY.cruise, FLY.max, e.speed)) : toward(this.charge, 0, dt / GLIDE.chargeFade);
    if (!this.tires) return;
    this.add(this.rate(e) * dt);
  }
  /** Saniyedeki değişim; artı kazançtır. */
  rate(e: Effort): number {
    const carried = 1 - BREATH.momentum * smooth(FLY.cruise * 0.8, FLY.boost, e.speed), working = e.boost || e.throttle > 0 || e.climb > 0;
    const lift = smooth(BREATH.liftFrom, BREATH.liftFull, e.lift), dive = smooth(GLIDE.diveFrom, GLIDE.diveFull, e.dive) * smooth(FLY.cruise * 0.7, FLY.boost, e.speed);
    const skim = smooth(BREATH.skimClear * 1.6, BREATH.skimClear, e.clearance) * smooth(BREATH.skimSpeed, FLY.boost, e.speed);
    const gain = (dive * (this.deep ? WING.diveGain : 1)) / BREATH.dive + lift / BREATH.lift + skim / BREATH.skim;
    if (this.winded) return gain + 1 / BREATH.recover;
    const idle = e.clearance < FLY.cushion && !working ? 1 / BREATH.hover : 1 / BREATH.glide;
    const level = working ? lerp(idle, 1 / BREATH.level, Math.max(e.throttle, Number(e.boost))) : idle;
    const push = e.boost ? 1 / BREATH.boost - 1 / BREATH.level : 0, climb = Math.pow(e.climb, BREATH.steep) * carried * (1 / BREATH.climb - 1 / BREATH.level);
    // Akım ve dalış gövdeyi kendisi taşır; asa o sırada dinlenir.
    return gain - ((level + push + climb * (1 - lift)) * (1 - 0.8 * Math.max(dive, lift))) / this.depth;
  }

  /** Yer çekiminin payı, m/s: kanat hızla tutar, yastık yumuşatır, akım taşır. */
  sink(throttle: number, boost: boolean, climbing: boolean, speed: number, cushion: number, lift: number): number {
    if (!this.tires) return 0;
    const wing = smooth(GLIDE.stall, FLY.cruise, speed);
    let fall = this.winded ? lerp(GLIDE.windedSlow, GLIDE.winded, wing) : climbing ? 0 : lerp(lerp(GLIDE.fall, GLIDE.sail, wing), GLIDE.level * (1 - smooth(FLY.cruise, FLY.boost, speed)), boost ? 1 : throttle);
    fall *= 1 - cushion;
    return fall * (1 - smooth(0, BREATH.liftFull, lift));
  }

  /** Boşta yere yakın kısa bekleyiş bitince konma isteği; tükenmişse beklemez. */
  settles(dt: number, idle: boolean, near: boolean): boolean {
    if (!this.tires) return false;
    this.idle = idle && near ? this.idle + dt : 0;
    return near && (this.winded || this.idle > GLIDE.hoverHold);
  }

  /** Çekiş: dalışta biriken yükü boşaltır, 0..1 payını döndürür. */
  release(): number { const c = this.charge; this.charge = 0; return c > GLIDE.chargeLeast ? c : 0; }

  private add(share: number): void {
    this.value = clamp(this.value + share, 0, 1);
    if (this.value === 0) this.winded = this.tires;
    else if (this.value >= BREATH.recovered) this.winded = false;
  }
}
