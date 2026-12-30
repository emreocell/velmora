/** Çantadaki parçaların sözleri, ölçüleri ve kazanılmışlığı. Çantanın sayfası (`bag/`) buradan okur. */
import type { Localized, Weapon } from '../contracts';
import { OUTFITS } from '../player/outfits';
import { textOf, TOP_TIER, type Gift, type GearTier, type GiftText } from '../story/rewards';
import { t } from '../story/types';
import type { UiModel } from '.';
import { GIFTS, ROBES, SIGNS } from './glyphs';
import type { Drawing } from './ink';
import { TEXT } from './metin';

export type Shelf = Gift | 'horse';
export const ARMS: readonly Weapon[] = ['sword', 'staff', 'bow'];
export const SHELVES: readonly { id: Shelf; name: Localized; sign: Drawing }[] = [
  { id: 'sword', name: t('Kılıç', 'Sword'), sign: GIFTS.sword }, { id: 'staff', name: t('Asa', 'Staff'), sign: GIFTS.staff }, { id: 'bow', name: t('Yay', 'Bow'), sign: GIFTS.bow },
  { id: 'cape', name: t('Kıyafet', 'Clothes'), sign: GIFTS.cape }, { id: 'horse', name: t('At', 'Horse'), sign: SIGNS.horse },
];
export const HABIT: Record<Gift, Localized> = {
  sword: t('Yakın dövüş. Hızlı, art arda keser.', 'Close combat. Fast, one cut after another.'),
  staff: t('Geniş alan. Kalabalığı dağıtır.', 'Wide area. Breaks up a crowd.'),
  bow: t('Uzaktan vurur. Tek ok, tek düşman.', 'Strikes from afar. One arrow, one foe.'),
  cape: t('Yalnız görünüşün değişir, gücün aynı kalır.', 'Only your looks change. Your strength stays the same.'),
};
/** Erim, alan, hız; 0..1. */
export const MEASURES: Record<Weapon, readonly [reach: number, area: number, speed: number]> = { sword: [0.3, 0.55, 0.9], staff: [0.7, 0.9, 0.45], bow: [1, 0.35, 0.6] };
export const MEASURE_NAMES: readonly Localized[] = [t('Erim', 'Reach'), t('Alan', 'Area'), t('Hız', 'Speed')];

/** Raftaki parça sayısı. */
export const countOf = (shelf: Shelf): number => (shelf === 'horse' ? 0 : TOP_TIER);
export const wordsOf = (gift: Gift, tier: GearTier): GiftText => textOf(gift, tier);
export const drawingOf = (gift: Gift, tier: number): Drawing => (gift === 'cape' ? ROBES[tier - 1]! : GIFTS[gift]);
/** Ustanın asası alınana dek yalnız kılıç vardır. */
const reached = (m: UiModel, gift: Gift): boolean => m.canFly || gift === 'sword' || gift === 'cape';
/** Kazanılmış parça sayısı. */
export const heldOf = (m: UiModel, gift: Gift): number => (!reached(m, gift) ? 0 : gift === 'cape' ? m.gear?.robes ?? 1 : m.gear?.tiers[gift] ?? 1);
export const wornOf = (m: UiModel, gift: Gift): GearTier => (gift === 'cape' ? ((OUTFITS.indexOf(m.gear?.outfit ?? 'cirak') + 1) as GearTier) : m.gear?.worn[gift] ?? 1);
/** Kazanılmamış parçanın geldiği yer. */
export function originOf(m: UiModel, gift: Gift, tier: number): Localized {
  if (tier === 1) return TEXT.withStaff;
  const have = (gift === 'cape' ? m.gear?.robes : m.gear?.tiers[gift]) ?? 1;
  return m.gear?.coming[gift][tier - have - 1] ?? TEXT.onTheRoad;
}
