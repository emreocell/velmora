/** Kahramanın kıyafetleri, kazanıldıkları sırayla. */
export const OUTFITS = ['cirak', 'gezgin', 'gokcizer', 'pelerinli'] as const;
export type Outfit = (typeof OUTFITS)[number];
/** Kıyafetin sırası 1'den başlar: 1 çırak giysisi. */
export const outfitAt = (tier: number): Outfit => OUTFITS[tier - 1] ?? OUTFITS[0];
