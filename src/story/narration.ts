import type { Localized } from '../contracts';
import { t } from './types';

/** Açılış filminin anlatımı, Oda'nın sesiyle. `at` filmin başından saniyedir; yalnız yeni kurgunun sahnelerini tutar. */
export const NARRATION: readonly { at: number; text: Localized }[] = [
  { at: 0.8, text: t('Göğü tutan bir çember var. Her kuşakta iki kişi onu yeniden çizer.', 'A circle holds up the sky. Each generation, two people draw it anew.') },
  { at: 5.2, text: t('Biri tutar. Biri çizer.', 'One holds. One draws.') },
  { at: 14.6, text: t('On iki yıl önce o iki kişiden biri bendim.', 'Twelve years ago, I was one of the two.') },
  { at: 19.9, text: t('Köye tek başıma döndüm. Herkese "gök tamam" dedim.', 'I came back alone. I told everyone the sky was whole.') },
  { at: 29.6, text: t('Çocuk büyüdü. Soruları da.', 'The boy grew. So did his questions.') },
  { at: 34.4, text: t('Ona bir gün anlatacaktım. Yemin ederim, bir gün...', 'I was going to tell him one day. I swear, one day...') },
];
/** Bir satır en çok bu kadar kalır, sn. */
const STAYS = 4.6;
/** O saniyede söylenen satırın sırası; susuluyorsa -1. */
export const narratedAt = (second: number): number => NARRATION.findIndex(({ at }, i) => second >= at && second < Math.min(at + STAYS, NARRATION[i + 1]?.at ?? Infinity));
