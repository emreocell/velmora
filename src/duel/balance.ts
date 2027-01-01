/** Oyuncuya karşı denge. Mana ve bekleme hikâyeyle ortaktır; hasar, sersemletme ve dondurma yalnız burada yazılır. */
import { ATTACKS, CHARGED, HELD, HOLD_SPELL, PLUNGE, PLUNGES, REACTIONS, SEALS, SPELLS, baseOf, isHeld, type AttackId, type ChargedId, type HeldId, type PlungeId, type ReactionId, type Row, type SealId, type SpellId } from '../combat/balance';
import type { Weapon } from '../contracts';

export type BlowId = SpellId | HeldId | SealId | AttackId | ChargedId | PlungeId | ReactionId;
/** `damage` bütün vuruşların toplamı, `poise` dengeden götürdüğü pay, `freeze` donma süresi (sn). */
export interface Blow { damage: number; poise: number; freeze: number; weapon?: Weapon }

export const HEALTH = 100;
/** Denge dolunca sersemler; sonra bir süre ne sersemler ne donar: zincirleme kilit yok. */
export const POISE = { full: 100, stun: 0.7, guard: 3, rest: 1.2, perSecond: 22 } as const;
/** Donmaya kapalıyken buz yalnız ağırlaştırır, sn. */
export const CHILL = 0.9;
/** Kaçınma: bir basışın koruduğu süre ve sunucunun saydığı en sık aralık, sn. */
export const DODGE = { seconds: 0.26, roll: 0.62, every: 0.5 } as const;
/** Gösterişli hareketlerin sınırı: dalış ve ikinci kademe arasındaki süre, bir seferde en uzun basış, sn. */
export const LIMITS = { plungeRest: 6, topRest: 9, hold: 3.2 } as const;
/** Maçta iki silah değişimi arasındaki en kısa süre, sn. */
export const SWAP_REST = 0.4;
/** Uçuş kapalıyken dalış zıplamadan yapılır: bu yükseklikten başlar, m. */
export const LEAP_PLUNGE = 1.2;
/** Uçuş kapalıyken silah değişen odada hasarın katı: yaydan havalanarak kaçılamaz, kılıçla üstüne inilemez. */
const GROUND_DAMAGE: Record<Weapon, number> = { sword: 1.33, staff: 0.89, bow: 0.87 };
/** İki silahlı uçuşta yayın gerilme aralığı için ek hasar katı. */
export const PAIR_BOW = 1.14;
/** Tek silahta yay yakın dövüşe geçemez. Uçuşla kılıç arayı daha kolay kapatır. */
export const SOLO_FLIGHT: Record<Weapon, number> = { sword: 0.83, staff: 0.93, bow: 1.22 };
export const SOLO_GROUND: Record<Weapon, number> = { sword: 0.88, staff: 0.95, bow: 1.13 };

const SPELL_BLOWS: Record<SpellId, Blow> = {
  'sword-fire': { damage: 8.3, poise: 34, freeze: 0 },
  'sword-frost': { damage: 7.4, poise: 26, freeze: 0.45 },
  'sword-wind': { damage: 7.7, poise: 26, freeze: 0 },
  'sword-storm': { damage: 9.2, poise: 40, freeze: 0 },
  'staff-fire': { damage: 24, poise: 50, freeze: 0 },
  'staff-frost': { damage: 21.5, poise: 36, freeze: 0.8 },
  'staff-wind': { damage: 21.5, poise: 40, freeze: 0 },
  'staff-storm': { damage: 32, poise: 60, freeze: 0 },
  'bow-fire': { damage: 19.5, poise: 36, freeze: 0 },
  'bow-frost': { damage: 15.5, poise: 30, freeze: 0.9 },
  'bow-wind': { damage: 17, poise: 34, freeze: 0 },
  'bow-storm': { damage: 22.5, poise: 44, freeze: 0 },
};
/** Basılı büyünün kademe katları; hasarınki silahına göredir. */
const TIER = [{ poise: 1.15, freeze: 1.1 }, { poise: 1.3, freeze: 1.25 }] as const;
const TIER_DAMAGE: Record<Weapon, readonly [number, number]> = { sword: [1.6, 2], staff: [1.05, 1.2], bow: [1.25, 1.55] };

/** Uzaktan düz atış kilitliyken neredeyse hiç kaçmaz: hafiftir, mana doldurur; maçı büyü kazandırır. `basan.test.ts` korur. */
const PLAIN: Record<SealId | AttackId | ChargedId | PlungeId | ReactionId, Blow> = {
  'sword-seal': { damage: 44, poise: 100, freeze: 0 },
  'staff-seal': { damage: 46, poise: 100, freeze: 0 },
  'bow-seal': { damage: 48, poise: 100, freeze: 0 },
  'sword-1': { damage: 8.2, poise: 9, freeze: 0 },
  'sword-2': { damage: 8.8, poise: 11, freeze: 0 },
  'sword-3': { damage: 13.6, poise: 24, freeze: 0 },
  'staff-shot': { damage: 2.8, poise: 5, freeze: 0 },
  'bow-shot': { damage: 5, poise: 9, freeze: 0 },
  'sword-arc': { damage: 15, poise: 28, freeze: 0 },
  'sword-rift': { damage: 20, poise: 42, freeze: 0 },
  'staff-star': { damage: 5.5, poise: 22, freeze: 0 },
  'staff-well': { damage: 10, poise: 34, freeze: 0 },
  'bow-pierce': { damage: 8, poise: 15, freeze: 0 },
  'bow-gale': { damage: 14, poise: 36, freeze: 0 },
  'sword-plunge': { damage: 8, poise: 38, freeze: 0 },
  'staff-plunge': { damage: 7, poise: 32, freeze: 0 },
  'bow-plunge': { damage: 7, poise: 28, freeze: 0 },
  'fire-wind': { damage: 11, poise: 22, freeze: 0 },
  'frost-storm': { damage: 12, poise: 30, freeze: 0 },
  'fire-frost': { damage: 10, poise: 26, freeze: 0 },
  'wind-storm': { damage: 12, poise: 22, freeze: 0 },
  'frost-wind': { damage: 10, poise: 20, freeze: 0.5 },
  'fire-storm': { damage: 12, poise: 28, freeze: 0 },
};

const heldBlow = (id: HeldId): Blow => {
  const base = SPELL_BLOWS[baseOf(id) as SpellId], tier = id.endsWith('-2') ? 1 : 0, by = TIER[tier];
  return { damage: base.damage * TIER_DAMAGE[HELD[id].weapon][tier], poise: base.poise * by.poise, freeze: base.freeze * by.freeze };
};
export const BLOWS: Record<string, Blow> = { ...PLAIN, ...SPELL_BLOWS, ...Object.fromEntries((Object.keys(HELD) as HeldId[]).map((id) => [id, heldBlow(id)])) };
/** Bekleme, mana, menzil ve an: hikâyenin satırları. */
export const ROWS: Record<string, Row> = { ...SPELLS, ...HELD, ...SEALS, ...ATTACKS, ...CHARGED, ...PLUNGES, ...REACTIONS };

/** Düelloda tam gerilen yayın atış arası uzundur. Mühür ve dalış üç silahta da ayrı dengelenir. */
const BOW_DAMAGE = 1.13;
for (const [id, blow] of Object.entries(BLOWS)) {
  const { weapon } = ROWS[id]!;
  if (!weapon || id in SEALS) continue;
  blow.weapon = weapon;
  if (weapon === 'bow' && !(id in PLUNGES)) blow.damage *= BOW_DAMAGE;
}

/** Asanın hortumu inişte avını kaçırdıysa bu ana dek kovalamayı sürdürür, sn (sahnedeki bırakış ve düşüş). */
export const WIND_HUNT = 2.77;

/** Yerde geçen maçta bir vuruşun hasar katı; mühür ve tepkime herkese eşittir. */
export const groundMight = (id: string): number => { const { weapon } = ROWS[id]!; return weapon && !(id in SEALS) ? GROUND_DAMAGE[weapon] : 1; };

export const isPlunge = (id: string): boolean => id in PLUNGES;
export const isReaction = (id: string): id is ReactionId => id in REACTIONS;
/** Üst yetenek: ikinci kademe. */
export const isTop = (id: string): boolean => isHeld(id) && id.endsWith('-2');
/** Bir atışın bütün vuruşlarının toplam payı bunu aşamaz; dalış yükseklikle büyür. */
export const mostShare = (id: string): number => (isPlunge(id) ? PLUNGE.power : 1);
/** İkinci kademe en erken bu kadar basılınca dolar, sn. */
export const HOLD_LEAST = { 1: HOLD_SPELL[0], 2: HOLD_SPELL[1] } as const;
