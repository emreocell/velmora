import type { Localized } from '../contracts';
import { DIALOGUE } from './dialogue';
import { t, type ChoiceId, type Choices, type StoryState } from './types';

/** Seçim yapılmadıysa, eski kayıtta da, bu sayılır. */
export const UNCHOSEN: Required<Choices> = { letters: 'sealed', answer: 'hurt' };

export interface Option { id: string; text: Localized }
export interface Choice {
  id: ChoiceId; options: readonly Option[];
  /** Seçimden sonra söylenenler, sırayla. */ then: readonly string[];
}
/** Cevabın yazısı kahramanın söyleyeceği cümlenin kendisidir. */
const answer = (id: string): Option => ({ id, text: DIALOGUE[`answer.${id}`]![0]!.text });

export const CHOICES: Record<ChoiceId, Choice> = {
  letters: { id: 'letters', options: [{ id: 'read', text: t('Oku', 'Read them') }, { id: 'sealed', text: t('Açma', 'Leave them sealed') }], then: [] },
  answer: { id: 'answer', options: [answer('anger'), answer('hurt'), answer('mercy')], then: ['answer.{answer}', 'ashcrown.hold'] },
};

/** Mektuplar, bulunma sırasıyla. */
export const LETTERS = ['letter.1', 'letter.4', 'letter.8', 'letter.12'] as const;
export type LetterId = (typeof LETTERS)[number];

/** `reunion.{letters}` gibi bir kimlikte seçimin, `{fire}` yerinde Kök Ana'ya ateş tutulup tutulmadığının yerini doldurur. */
export const chosen = (s: Choices & { flags?: readonly string[] }, id: string): string => id
  .replace('{fire}', s.flags?.includes('rootlibrary.burned') ? 'burned' : 'kept')
  .replace(/\{(letters|answer)\}/, (_, k: ChoiceId) => s[k] ?? UNCHOSEN[k]);
/** Oda'nın eve dönünce ilk sözü. */
export const homecoming = (s: StoryState): string => chosen(s, 'after.{answer}');
