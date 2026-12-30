/** Üst yeteneklerin adları; arayüz de buradan okur. */
import type { Element, Localized, Weapon } from '../../../contracts';

export const GRAND_SPELLS: Record<Weapon, Record<Element, Localized>> = {
  sword: { fire: { tr: 'Kızıl Hasat', en: 'Red Harvest' }, frost: { tr: 'Buzul Yolu', en: 'Glacier Road' }, wind: { tr: 'Güz Fırtınası', en: 'Autumn Gale' }, storm: { tr: 'Kırık Gök', en: 'Broken Sky' } },
  staff: { fire: { tr: 'Öğle Güneşi', en: 'High Noon' }, frost: { tr: 'Uzun Kış', en: 'Long Winter' }, wind: { tr: 'Göğün Ağzı', en: 'Mouth of the Sky' }, storm: { tr: 'Son Söz', en: 'Last Word' } },
  bow: { fire: { tr: 'Kor Yağmuru', en: 'Ember Rain' }, frost: { tr: 'Buzdan Çan', en: 'Bell of Ice' }, wind: { tr: 'Ufuk Yaran', en: 'Horizon Splitter' }, storm: { tr: 'Gök Dikişi', en: 'Sky Stitch' } },
};
/** Birinci kademe büyünün kendisidir, yalnız güçlüsü. */
export const strong = ({ tr, en }: Localized): Localized => ({ tr: `${tr} · güçlü`, en: `${en} · strong` });
