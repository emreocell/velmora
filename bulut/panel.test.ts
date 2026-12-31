import { expect, it } from 'vitest';
import { QUESTS } from '../src/story/quests';
import { settings, spells, steps, valid } from '../src/olcum/schema';
import { names, page } from './panel';
import { script } from './panel-betik';

it('hikâye bölümleri ölçümün adımlarıyla bire bir örtüşür', () => {
  expect(QUESTS.flatMap(q => q.steps.map((_, i) => `${q.id}.${i}`)).sort()).toEqual([...steps].sort());
});

it('betik çözülür, HTML kurmaz; sayfa yalnız kendi kökenine izin verir', async () => {
  expect(() => new Function(script)).not.toThrow();
  expect(script).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/);
  const answer = page({}), csp = answer.headers.get('content-security-policy')!, html = await answer.text();
  for (const rule of ["default-src 'none'", "img-src 'self'", "connect-src 'self'", "frame-ancestors 'none'"]) expect(csp).toContain(rule);
  expect(csp).not.toContain('unsafe'); expect(html).not.toMatch(/\s(style|on\w+)="|\{\{/);
});

it('ölçülen her koruyucunun, filmin, büyünün ve ayarın panelde adı var', () => {
  for (const kim of Object.keys(names.boss)) expect(valid({ tur: 'boss', kim, sure: 1, sonuc: 'oldu', can: 1 })).toBe(true);
  for (const film of Object.keys(names.film)) expect(valid({ tur: 'film', film, sonuc: 'izledi' })).toBe(true);
  expect(Object.keys(names.film)).toHaveLength(15); expect(Object.keys(names.boss)).toHaveLength(6);
  expect(Object.keys(names.buyu).every((id) => spells.test(id))).toBe(true); expect(Object.keys(names.buyu)).toHaveLength(39);
  expect(Object.keys(names.ayar).sort()).toEqual([...settings].sort());
});
