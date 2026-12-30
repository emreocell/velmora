import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { speechKey } from './speech';

const ROOT = 'public/audio/konusma/';

it('replik özeti sabittir: dosya adları buna dayanır', () => {
  expect(speechKey({ who: 'hero', text: 'Koşmadım, usta. Uçtum.' })).toBe('e57f93cd');
});

it('dizindeki her repliğin dosyası var', () => {
  const index = JSON.parse(readFileSync(`${ROOT}dizin.json`, 'utf8')) as string[];
  expect(index.length).toBeGreaterThan(0);
  expect(index.filter((k) => !existsSync(`${ROOT}${k}.mp3`))).toEqual([]);
});
