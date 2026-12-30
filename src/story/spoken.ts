import type { Localized } from '../contracts';
import { DIALOGUE } from './dialogue';
import { LOCKED } from './locks';
import { NARRATION } from './narration';
import { NPCS } from './npcs';

export interface SpokenLine { id: string; who: string; text: Localized }

/** Oyunda sesle söylenen bütün satırlar, kimlikleriyle. */
export const spokenLines = (): SpokenLine[] => [
  ...Object.entries(DIALOGUE).flatMap(([id, lines]) => lines.map(({ who, text }, i) => ({ id: lines.length > 1 ? `${id}#${i + 1}` : id, who, text }))),
  ...NPCS.flatMap(({ id: who, barks, after }) => [
    ...barks.map((text, i) => ({ id: `${who}.bark${i + 1}`, who, text })),
    { id: `${who}.after`, who, text: after },
  ]),
  ...NARRATION.map(({ text }, i) => ({ id: `acilis#${i + 1}`, who: 'oda', text })),
  ...Object.entries(LOCKED).map(([id, text]) => ({ id: `locked.${id}`, who: 'hero', text })),
];
