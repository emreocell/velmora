import { MANA as COMBAT_MANA, WEAPONS } from '../combat/balance';
import type { Weapon } from '../contracts';
import { OUTFITS, outfitAt, type Outfit } from '../player/outfits';
import { REST } from '../player/steed/tuning';
import { CALM_AFTER, GRAND, HEAL, MANA } from './tuning';

type Four<T> = [T, T, T, T];
type Tiers = Record<Weapon, number>;
/** Silahın her kademesi hasarı bu katla çarpar. */
export const MIGHT = 1.08;
/** Eski kayıtta tek ödül giysisi vardı ve hikâyenin bu kıyafetinin yerinde kazanılırdı. */
const OLD_CAPE = OUTFITS.indexOf('gokcizer') + 1;
/** Oyuncunun seçtiği görünüş; `top` ve `robes` seçim yapılırken kazanılmış olanlardır, sonradan gelen ödül böyle anlaşılır. */
export interface WornSave { worn: Tiers; top: Tiers; outfit: Outfit; /** Kazanılmış kıyafet sayısı; eski kayıtta yerinde `cape` durur. */ robes?: number; cape?: boolean }
export interface VitalsSave { hp: number; mana: number; weapon: Weapon; grand: number; /** Eski kayıtlarda yoktur. */ gear?: WornSave }

/** Kazanılanlardan ve kayıttaki seçimden kuşanılacak olanlar; bozuk kayıt en yeniyi verir. */
export function chosenOf(tiers: Tiers, robes: number, kept: WornSave | null): { worn: Tiers; outfit: Outfit; robes: number } {
  const worn = { ...tiers };
  for (const w of WEAPONS) {
    const chosen = kept && tiers[w] <= (kept.top?.[w] ?? 0) ? Math.round(Number(kept.worn?.[w])) : tiers[w];
    if (chosen >= 1) worn[w] = Math.min(chosen, tiers[w]);
  }
  // Eski kayıtta pelerini almış olan bütün kıyafetleri almış sayılır.
  const old = kept?.robes === undefined, had = old ? (kept?.cape || robes >= OLD_CAPE ? OUTFITS.length : 1) : Math.min(OUTFITS.length, Math.round(Number(kept.robes)) || 1), own = Math.max(robes, had);
  const picked = OUTFITS.indexOf(kept?.outfit as Outfit) + 1, stays = old ? !!kept?.cape && picked === 1 : robes <= had && picked >= 1 && picked <= own;
  return { worn, outfit: outfitAt(stays ? picked : own), robes: own };
}

/** Oyuncunun kaynakları: can, mana, silah, Büyük Mühür dolumu ve savaş hâli. Savaş sırasındaki manayı `CombatSystem` işler. */
export class Vitals {
  mana: number = COMBAT_MANA.max;
  weapon: Weapon = 'sword';
  /** 0..1 */ grand = 0;
  /** Kalan bekleme, 0..1. */ readonly cooldowns: Four<number> = [0, 0, 0, 0];
  /** Silahların kazanılmış en yüksek kademesi, 1..4; hasarı yalnız bu belirler. */ readonly tiers: Tiers = { sword: 1, staff: 1, bow: 1 };
  /** Kuşanılan kademe: görünüşü, yüklü saldırıyı ve dalışı belirler. */ readonly worn: Tiers = { sword: 1, staff: 1, bow: 1 };
  outfit: Outfit = 'cirak';
  /** Kazanılmış kıyafet sayısı, 1..4; ilki çırak giysisidir. */ robes = 1;
  /** Düşmanların dayanıklılığı: oyuncudan gelen hasarı böler, hikâyeyle artar. */ grit = 1;
  private calmFor = Infinity;
  /** Kayıttan gelen, daha yerine konmamış seçim. */ private kept: WornSave | null = null;

  constructor(private readonly body: { hp: number; readonly maxHp: number }) {}

  might(weapon: Weapon): number { return MIGHT ** (this.tiers[weapon] - 1); }

  get fighting(): boolean { return this.calmFor < CALM_AFTER; }

  step(dt: number): void {
    this.calmFor += dt;
    if (this.fighting) return;
    this.mana = Math.min(COMBAT_MANA.max, this.mana + MANA.calm * dt);
    if (this.body.hp > 0) this.body.hp = Math.min(this.body.maxHp, this.body.hp + HEAL.calm * dt);
  }

  /** Eyerde toparlanır; savaşta da. */
  ride(dt: number): void {
    this.mana = Math.min(COMBAT_MANA.max, this.mana + REST.mana * dt);
    if (this.body.hp > 0) this.body.hp = Math.min(this.body.maxHp, this.body.hp + REST.health * dt);
  }

  /** Vuran da vurulan da savaştadır. */
  stir(): void { this.calmFor = 0; }
  /** `amount`: ultiye yazılan can (`Toll`). */ dealt(amount: number): void { this.stir(); this.charge(amount * GRAND.perDamage); }
  gain(mana: number): void { this.mana = Math.min(COMBAT_MANA.max, this.mana + mana); }
  charge(amount: number): void { this.grand = Math.min(1, this.grand + amount); }

  /** Kazanılanlar belli olunca: kayıttaki seçim geri gelir; seçim yoksa ya da ondan sonra ödül kazanıldıysa en yenisi kuşanılır. */
  rewear(): void {
    const { worn, outfit, robes } = chosenOf(this.tiers, this.robes, this.kept);
    Object.assign(this.worn, worn); this.outfit = outfit; this.robes = robes;
    this.kept = null;
  }

  /** Kalkış: dolu can ve mana. Büyük Mühür dolumu kalır, düşmenin cezası yok. */
  revive(): void {
    this.body.hp = this.body.maxHp;
    this.mana = COMBAT_MANA.max;
    this.calmFor = Infinity;
  }
  save(): VitalsSave {
    const { tiers, worn, outfit, robes } = this;
    return { hp: this.body.hp, mana: this.mana, weapon: this.weapon, grand: this.grand, gear: { worn: { ...worn }, top: { ...tiers }, outfit, robes } };
  }
  restore(s: VitalsSave): void {
    this.revive();
    this.body.hp = Math.max(1, Math.min(this.body.maxHp, s.hp));
    this.mana = s.mana;
    this.grand = s.grand;
    this.kept = s.gear ?? null;
    if (WEAPONS.includes(s.weapon)) this.weapon = s.weapon;
  }
  /** Yeni oyun: kılıç elde, eski seçim unutulur. */
  reset(): void { this.revive(); this.grand = 0; this.weapon = 'sword'; this.kept = null; }
}
