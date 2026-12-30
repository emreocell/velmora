/** Bütün denge sayıları. Kılıç: en kısa bekleme, en kısa menzil. Asa: en geniş alan, kalabalığa en iyisi. Yay: tek vuruşta en yüksek hasar. Bir dakikada tek hedefe üçü birbirine yakındır; ölçen `olcum.test.ts`. */
import type { Element, Weapon } from '../contracts';

export interface Row {
  weapon: Weapon | null; element: Element | null;
  /** Bütün vuruşların toplamı. */ damage: number;
  mana: number; cooldown: number;
  /** Etki yarıçapı ve hedefin en çok uzaklığı, m */ radius: number; range: number;
  /** Etkinin indiği an ve oyuncunun meşgul kaldığı süre, sn */ impactAt: number; duration: number;
  /** 0..1 */ stagger: number;
  /** İlk hız, m/s */ push: number;
  /** Vuruş durması, sn; 0,04-0,09 */ stop: number;
}

export type ArmedRow = Row & { weapon: Weapon };

export const WEAPONS: readonly Weapon[] = ['sword', 'staff', 'bow'];
export const ELEMENTS: readonly Element[] = ['fire', 'frost', 'wind', 'storm'];

export const MANA = { max: 100, perSecond: 5, perHit: 3 } as const;

export const SPELLS = {
  'sword-fire': { weapon: 'sword', element: 'fire', damage: 42, mana: 14, cooldown: 2.4, radius: 4.4, range: 4.4, impactAt: 0.2, duration: 0.5, stagger: 0.5, push: 7, stop: 0.06 },
  'sword-frost': { weapon: 'sword', element: 'frost', damage: 36, mana: 15, cooldown: 3.2, radius: 1.8, range: 8, impactAt: 0.14, duration: 0.42, stagger: 0.7, push: 2, stop: 0.05 },
  'sword-wind': { weapon: 'sword', element: 'wind', damage: 40, mana: 15, cooldown: 3, radius: 4, range: 4, impactAt: 0.14, duration: 0.6, stagger: 0.35, push: 5, stop: 0.04 },
  'sword-storm': { weapon: 'sword', element: 'storm', damage: 54, mana: 20, cooldown: 4, radius: 1.8, range: 14, impactAt: 0.12, duration: 0.4, stagger: 0.8, push: 4, stop: 0.08 },
  'staff-fire': { weapon: 'staff', element: 'fire', damage: 118, mana: 36, cooldown: 8.4, radius: 9, range: 45, impactAt: 1.5, duration: 1.7, stagger: 0.9, push: 11, stop: 0.08 },
  'staff-frost': { weapon: 'staff', element: 'frost', damage: 94, mana: 34, cooldown: 8.8, radius: 9.5, range: 40, impactAt: 1.35, duration: 1.8, stagger: 1, push: 0, stop: 0.06 },
  'staff-wind': { weapon: 'staff', element: 'wind', damage: 100, mana: 34, cooldown: 9.2, radius: 8.5, range: 40, impactAt: 0.8, duration: 2.5, stagger: 0.6, push: 6, stop: 0.04 },
  'staff-storm': { weapon: 'staff', element: 'storm', damage: 152, mana: 46, cooldown: 11, radius: 14, range: 120, impactAt: 3.35, duration: 4.2, stagger: 1, push: 0, stop: 0.09 },
  'bow-fire': { weapon: 'bow', element: 'fire', damage: 128, mana: 26, cooldown: 5.5, radius: 2.8, range: 70, impactAt: 0.34, duration: 0.55, stagger: 0.7, push: 5, stop: 0.07 },
  'bow-frost': { weapon: 'bow', element: 'frost', damage: 100, mana: 24, cooldown: 6, radius: 1.6, range: 70, impactAt: 0.42, duration: 0.7, stagger: 1, push: 0, stop: 0.09 },
  'bow-wind': { weapon: 'bow', element: 'wind', damage: 104, mana: 28, cooldown: 6, radius: 1.3, range: 75, impactAt: 0.4, duration: 0.8, stagger: 0.5, push: 9, stop: 0.05 },
  'bow-storm': { weapon: 'bow', element: 'storm', damage: 165, mana: 36, cooldown: 8, radius: 0.9, range: 220, impactAt: 0.55, duration: 0.8, stagger: 0.8, push: 6, stop: 0.09 },
} as const satisfies Record<string, Row>;
export type SpellId = keyof typeof SPELLS;

/** Basılı tutulan büyünün kademeleri, sırayla: taban satırın katları. İkincisi adı ve biçimi ayrı üst yetenektir. */
export const HELD_TIERS = [{ damage: 1.5, radius: 1.2, mana: 1.3, cooldown: 1 }, { damage: 2.4, radius: 1.5, mana: 1.7, cooldown: 1.25 }] as const;
export type HeldTier = 1 | 2;
export type HeldId = `${SpellId}-${HeldTier}`;
export type HeldRow = Row & { weapon: Weapon; element: Element };
export const heldId = (id: SpellId, tier: HeldTier): HeldId => `${id}-${tier}`;
/** Çarpanların uymadığı büyüye özel sayılar. Kırağı Adımı'nda alan yolun enidir, yol da uzar. */
const HELD_OWN: Partial<Record<HeldId, Partial<Omit<Row, 'weapon' | 'element'>>>> = { 'sword-frost-1': { range: 9.5 }, 'sword-frost-2': { range: 12 } };
const heldRow = (id: SpellId, tier: HeldTier): HeldRow => {
  const base: HeldRow = SPELLS[id], by = HELD_TIERS[tier - 1]!, radius = base.radius * by.radius;
  return { ...base, damage: base.damage * by.damage, radius, range: Math.max(base.range, radius), mana: Math.min(MANA.max, Math.round(base.mana * by.mana)), cooldown: base.cooldown * by.cooldown, ...HELD_OWN[heldId(id, tier)] };
};
export const SPELL_IDS = Object.keys(SPELLS) as SpellId[];
/** Kimlik `<silah>-<element>-<kademe>`. */
export const HELD = Object.fromEntries(SPELL_IDS.flatMap((id) => ([1, 2] as const).map((tier) => [heldId(id, tier), heldRow(id, tier)]))) as Record<HeldId, HeldRow>;
export const isHeld = (id: string): id is HeldId => id in HELD;
/** Kademeli büyünün tabanı; bekleme ve arayüz yuvası ortaktır. Başka kimlik olduğu gibi döner. */
export const baseOf = (id: string): string => (isHeld(id) ? id.slice(0, -2) : id);

/** Büyük Mühürler bütün manayı ister. */
export const SEALS = {
  'sword-seal': { weapon: 'sword', element: null, damage: 336, mana: 100, cooldown: 60, radius: 11, range: 16, impactAt: 3.1, duration: 4.2, stagger: 1, push: 9, stop: 0.09 },
  'staff-seal': { weapon: 'staff', element: null, damage: 420, mana: 100, cooldown: 75, radius: 22, range: 70, impactAt: 2.6, duration: 5.6, stagger: 1, push: 12, stop: 0.09 },
  'bow-seal': { weapon: 'bow', element: null, damage: 560, mana: 100, cooldown: 70, radius: 6, range: 160, impactAt: 4.3, duration: 5, stagger: 1, push: 10, stop: 0.09 },
} as const satisfies Record<string, Row>;
export type SealId = keyof typeof SEALS;

/** Temel saldırılar mana istemez. Kılıç zinciri üç vuruştur, ilk ikisi hedefi menzilde tutacak kadar iter; yayın hasarı gerilmeyle çarpılır. */
export const ATTACKS = {
  'sword-1': { weapon: 'sword', element: null, damage: 9, mana: 0, cooldown: 0.3, radius: 2.5, range: 2.5, impactAt: 0.09, duration: 0.3, stagger: 0.2, push: 1.2, stop: 0.04 },
  'sword-2': { weapon: 'sword', element: null, damage: 10, mana: 0, cooldown: 0.32, radius: 2.6, range: 2.6, impactAt: 0.09, duration: 0.32, stagger: 0.25, push: 1.5, stop: 0.045 },
  'sword-3': { weapon: 'sword', element: null, damage: 17, mana: 0, cooldown: 0.55, radius: 3, range: 3, impactAt: 0.16, duration: 0.5, stagger: 0.75, push: 9, stop: 0.09 },
  'staff-shot': { weapon: 'staff', element: null, damage: 16, mana: 0, cooldown: 0.38, radius: 1.6, range: 34, impactAt: 0.12, duration: 0.3, stagger: 0.2, push: 2.5, stop: 0.04 },
  'bow-shot': { weapon: 'bow', element: null, damage: 34, mana: 0, cooldown: 0.4, radius: 0.5, range: 80, impactAt: 0.02, duration: 0.3, stagger: 0.45, push: 5, stop: 0.06 },
} as const satisfies Record<string, Row>;
export type AttackId = keyof typeof ATTACKS;

/** Yüklü saldırılar, sırayla birinci ve ikinci kademe. Tek hedefte düz vuruşa yakın, kalabalıkta ve tepkimede üstündür; az vuruş az mana doldurur. */
export const CHARGED = {
  'sword-arc': { weapon: 'sword', element: null, damage: 26, mana: 0, cooldown: 0.7, radius: 4.2, range: 4.6, impactAt: 0.12, duration: 0.5, stagger: 0.8, push: 8, stop: 0.08 },
  'sword-rift': { weapon: 'sword', element: null, damage: 58, mana: 0, cooldown: 1, radius: 4.2, range: 11, impactAt: 0.12, duration: 0.65, stagger: 1, push: 7, stop: 0.09 },
  'staff-star': { weapon: 'staff', element: null, damage: 30, mana: 0, cooldown: 0.6, radius: 3.4, range: 36, impactAt: 0.12, duration: 0.4, stagger: 0.6, push: 6, stop: 0.06 },
  'staff-well': { weapon: 'staff', element: null, damage: 70, mana: 0, cooldown: 1.2, radius: 6, range: 36, impactAt: 0.14, duration: 0.55, stagger: 0.7, push: 7, stop: 0.07 },
  'bow-pierce': { weapon: 'bow', element: null, damage: 34, mana: 0, cooldown: 0.4, radius: 0.5, range: 90, impactAt: 0.02, duration: 0.3, stagger: 0.55, push: 5, stop: 0.07 },
  'bow-gale': { weapon: 'bow', element: null, damage: 62, mana: 0, cooldown: 0.9, radius: 0.8, range: 110, impactAt: 0.03, duration: 0.45, stagger: 0.9, push: 8, stop: 0.09 },
} as const satisfies Record<string, Row>;
export type ChargedId = keyof typeof CHARGED;

/** Atlı hamleler: at üstünde bırakılan yüklü vuruş. Her düşman bir kez yer; ikinci kademe `RIDDEN` katıdır, hız ayrıca güçlendirir. */
export const MOUNTED = {
  'sword-reap': { weapon: 'sword', element: null, damage: 30, mana: 0, cooldown: 0.9, radius: 4.6, range: 4.6, impactAt: 0.1, duration: 0.65, stagger: 0.85, push: 9, stop: 0.05 },
  'staff-crest': { weapon: 'staff', element: null, damage: 24, mana: 0, cooldown: 1, radius: 4.4, range: 26, impactAt: 0.14, duration: 0.5, stagger: 0.7, push: 9, stop: 0.05 },
  'bow-fan': { weapon: 'bow', element: null, damage: 34, mana: 0, cooldown: 0.6, radius: 0.7, range: 60, impactAt: 0.02, duration: 0.35, stagger: 0.6, push: 6, stop: 0.06 },
} as const satisfies Record<string, Row>;
export const RIDDEN = [1, 1.9] as const;

/** Dalış vuruşu: `damage` ve `radius` en alçak dalış içindir, `PLUNGE` yükseklikle büyütür. */
export const PLUNGES = {
  'sword-plunge': { weapon: 'sword', element: null, damage: 30, mana: 0, cooldown: 1.6, radius: 3.2, range: 3.2, impactAt: 0.02, duration: 0.5, stagger: 1, push: 6, stop: 0.09 },
  'staff-plunge': { weapon: 'staff', element: null, damage: 32, mana: 0, cooldown: 1.4, radius: 4.6, range: 4.6, impactAt: 0.02, duration: 0.55, stagger: 0.8, push: 9, stop: 0.08 },
  'bow-plunge': { weapon: 'bow', element: null, damage: 26, mana: 0, cooldown: 1.6, radius: 3.8, range: 3.8, impactAt: 0.02, duration: 0.4, stagger: 0.6, push: 4, stop: 0.07 },
} as const satisfies Record<string, Row>;
export type PlungeId = keyof typeof PLUNGES;

/** Tepkimeler: `key` içindeki sıra ELEMENTS sırasıdır. */
export const REACTIONS = {
  'fire-wind': { weapon: null, element: 'fire', damage: 60, mana: 0, cooldown: 5, radius: 5.5, range: 0, impactAt: 0.25, duration: 3.2, stagger: 0.5, push: 4, stop: 0.05 },
  'frost-storm': { weapon: null, element: 'storm', damage: 66, mana: 0, cooldown: 5, radius: 9, range: 9, impactAt: 0.06, duration: 0.9, stagger: 0.8, push: 2, stop: 0.07 },
  'fire-frost': { weapon: null, element: null, damage: 48, mana: 0, cooldown: 5, radius: 6.5, range: 0, impactAt: 0.1, duration: 4.5, stagger: 0.7, push: 8, stop: 0.06 },
  'wind-storm': { weapon: null, element: 'storm', damage: 72, mana: 0, cooldown: 6, radius: 8, range: 0, impactAt: 0.5, duration: 3.4, stagger: 0.5, push: 3, stop: 0.05 },
  'frost-wind': { weapon: null, element: 'frost', damage: 54, mana: 0, cooldown: 5, radius: 7.5, range: 0, impactAt: 0.3, duration: 3.6, stagger: 0.6, push: 3, stop: 0.04 },
  'fire-storm': { weapon: null, element: 'fire', damage: 70, mana: 0, cooldown: 6, radius: 4.5, range: 0, impactAt: 0.12, duration: 4, stagger: 0.8, push: 4, stop: 0.08 },
} as const satisfies Record<string, Omit<Row, 'weapon'> & { weapon: null }>;
export type ReactionId = keyof typeof REACTIONS;

/** Asa büyüsünün kovalaması: çember hedefin altında en çok bu hızla yürür (m/sn); bundan uzağa sıçrayan hedef bırakılır, m */
export const CHASE = { pace: 11, lose: 25 } as const;
/** Büyüden sonra el, sn. `recover`: vuruş indikten sonra toplanma. `staff`: çember kendi yürüdüğünden asa büyü inmeden serbest kalır. */
export const HAND = { recover: 0.22, staff: 0.42 } as const;
/** Satırın eli tuttuğu süre: temel vuruşta bütün hareket, büyüde iniş ve toplanma, asa büyüsünde yalnız dökülüş. */
export const handBusy = (row: Row): number => (!row.element && !row.mana ? row.duration : Math.min(row.duration, row.weapon === 'staff' ? HAND.staff : row.impactAt + HAND.recover));

/** Uçarken bağ: elin tuttuğu süreye eklenen toparlanma, sn, kademeye göre; asa yerde yürürken serbesttir, havada `staff` kadar daha tutar. */
export const TETHER = { rest: [0, 0.12, 0.26], staff: 0.28 } as const;
/** Satırın uçan bedeni bağladığı süre, sn. Hafif vuruş ve ok bağlamaz. */
export const airHold = (id: string, row: Row): number => {
  const grand = id in SEALS; if (!row.element && !grand && !(id in CHARGED && row.weapon !== 'bow')) return 0;
  return handBusy(row) + TETHER.rest[grand || id.endsWith('-2') ? 2 : isHeld(id) ? 1 : 0] + (row.weapon === 'staff' && row.mana > 0 ? TETHER.staff : 0);
};
/** Bedeni kendisi taşıyan büyü: hamle ve kayma. */
export const carries = (id: string): boolean => /^sword-(frost|storm)/.test(id);

/** İki element bu süre içinde buluşursa tepkime olur, sn */
export const REACTION_WINDOW = 4;
/** Aynı yerde ikinci tepkime için bekleme (sn) ve "aynı yer" uzaklığı (m) */
export const REACTION_REST = 1.6;
export const REACTION_APART = 7;
/** Yayı tam germek için süre (sn) ve hafif bırakışta hasar payı */
export const DRAW = { seconds: 0.7, least: 0.35 } as const;
/** Yükleme: tuş bundan uzun basılırsa başlar; kademeler basıştan ölçülür, sn. Yayda birinci kademe tam gerilmedir. */
export const HOLD = { from: 0.28, tiers: { sword: [0.6, 1.3], staff: [0.6, 1.3], bow: [DRAW.seconds, 1.4] } } as const satisfies { from: number; tiers: Record<Weapon, readonly [number, number]> };
/** Basılı büyünün kademeleri her silahta aynıdır, basıştan ölçülür, sn */
export const HOLD_SPELL = [0.6, 1.3] as const;
/** Bu kadar sersemleten darbe büyü yüklemesini bozar; hafif çizikler bozmaz */
export const HEAVY_BLOW = 0.6;
export const TIERS = { sword: ['sword-arc', 'sword-rift'], staff: ['staff-star', 'staff-well'], bow: ['bow-pierce', 'bow-gale'] } as const satisfies Record<Weapon, readonly [ChargedId, ChargedId]>;
/** Yüklü vuruşun hedefte beklettiği elementten doğan tepkime bu kadar güçlüdür. */
export const BRACED = 1.5;
/** Dalış: `from` m'den alçakta başlamaz, `most` m'de tavana varır; tavanda hasar `power`, alan `wide` katıdır. `seek`: hedefin yatay arandığı yer, m. */
export const PLUNGE = { from: 3, most: 22, power: 2.2, wide: 1.6, seek: 10 } as const;
/** Düşülen yüksekliğin 0..1 payı. */
export const plungeShare = (fallen: number): number => Math.min(1, Math.max(0, (fallen - PLUNGE.from) / (PLUNGE.most - PLUNGE.from)));
/** Kılıç zinciri bu süre boş kalırsa başa döner, sn */
export const CHAIN_REST = 0.75;
