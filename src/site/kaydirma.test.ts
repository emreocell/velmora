import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOSSES } from './bosslar';
import { ARMS, SHOTS, STRIKES } from './metin';

const own = readdirSync('src/site').filter((f) => !f.endsWith('.test.ts')).map((f) => join('src/site', f)), files = [...own, 'index.html', 'kaynaklar.html', '404.html'], text = (f: string): string => readFileSync(f, 'utf8');
/** Sayfanın sahibinin kesin kararı: kaydırma yalnız sayfayı kaydırır. */
describe('kaydırmaya bağlı hareket yoktur', () => {
  const banned: readonly [string, RegExp][] = [
    ['scroll dinleyicisi', /addEventListener\(\s*['"`](scroll|scrollend|wheel|touchmove)['"`]|\bon(scroll|wheel|touchmove)\b/], ['kaydırma konumunu okuma', /\b(scrollY|pageYOffset|scrollTop|scrollHeight)\b/],
    ['kaydırma zaman çizgisi', /animation-timeline|scroll-timeline|view-timeline|animation-range|ScrollTimeline|ViewTimeline|\bview\(\)|\bscroll\(/], ['yapışan sahne', /position:\s*(-webkit-)?sticky/], ['yakalama', /scroll-snap/], ['kaydırma ele geçirme', /scrollTo\(|scrollBy\(|\blenis\b|\bgsap\b/i],
  ];
  for (const [name, re] of banned) it(`${name} geçmez`, () => { for (const f of files) expect(text(f), f).not.toMatch(re); });
  it('istenen her dosya yerindedir', () => {
    for (const [, inPage, inStyle] of (text('index.html') + text('kaynaklar.html') + text('404.html') + text('src/site/site.css')).matchAll(/(?:src|srcset|href)="(\/(?:site|ui)\/[^"]+)"|url\((\/[^)]+)\)/g)) for (const path of (inPage ?? inStyle)!.split(',')) { const file = path.trim().split(' ')[0]!; expect(existsSync(join('public', file)), file).toBe(true); }
    const strikes = ARMS.flatMap((w) => Object.keys(STRIKES[w]).map((e) => `klip/${w}-${e}`)), films = [...text('index.html').matchAll(/data-film="([\w/-]+)"/g)].map((m) => m[1]!), horses = [1, 2, 3].map((n) => `at-${n}`);
    for (const name of [...films, ...SHOTS.map((s) => s.film), ...strikes, 'anime/duello-hava', ...horses.map((h) => `klip/${h}`), ...BOSSES.flatMap((b) => [`anime/boss-${b}`, `klip/boss-${b}`])]) for (const end of ['.av1.mp4', '.mp4', '.avif']) expect(existsSync(`public/site/${name}${end}`), name + end).toBe(true);
    for (const name of [...horses, 'altlik', 'duello-hava', ...BOSSES.map((b) => `boss-${b}`), 'oyun-savas', 'oyun-ucus', 'oyun-at', 'oyun-buyu']) for (const end of ['', '-kucuk']) expect(existsSync(`public/site/anime/${name}${end}.avif`), name + end).toBe(true);
  });
});
