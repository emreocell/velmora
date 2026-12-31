import { readFileSync, existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { PORTRAIT } from '../hafta/kural';
it('hafta adresleri, oyun kipi ve bütün koruyucu resimleri hazır', () => {
  const page = 'haftanin-koruyucusu.html', html = readFileSync(page, 'utf8');
  expect(html).toContain('%BASE_URL%oyun?hafta');
  expect(html).toContain('%SITE_META%');
  expect(readFileSync('vite.config.ts', 'utf8').split(page)).toHaveLength(3);
  expect(readFileSync('src/main.ts', 'utf8')).toContain("asked.has('hafta')");
  for (const id of Object.values(PORTRAIT)) expect(existsSync('public/site/anime/boss-' + id + '.avif')).toBe(true);
});
