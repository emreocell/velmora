/** Bütün efektlerin kitabı ve ad çözümü. */
import { BEASTS } from './beasts';
import { HANDS } from './hands';
import { MOVES } from './moves';
import type { Book, Sound } from './parts';
import { SPELLS } from './spells';
import { STEED } from './steed';
import { STORM } from './storm';

export const SOUNDS: Book = { ...STORM, ...SPELLS, ...HANDS, ...BEASTS, ...MOVES, ...STEED };
/** Başka modüllerin doğal olarak deneyebileceği adlar. */
const ALIASES: Record<string, string> = { thunder: 'thunder_far', chalk: 'seal_chalk', step: 'step_grass', ui_hover: 'ui_move', ui_click: 'ui_select' };

const found = new Map<string, { key: string; sound: Sound } | null>();
const resolve = (id: string): { key: string; sound: Sound } | null => {
  const plain = id.replaceAll('-', '_'); const [head, a, b] = plain.split('_');
  for (const key of [plain, ALIASES[plain] ?? '', head === 'react' ? `react_${b}_${a}` : '']) { const sound = SOUNDS[key]; if (sound) return { key, sound }; }
  return null;
};
/** Tire ve alt çizgi eşdeğer; tepkimede element sırası fark etmez. */
export const lookup = (id: string): { key: string; sound: Sound } | null => {
  let f = found.get(id); if (f === undefined) { f = resolve(id); found.set(id, f); }
  return f;
};
