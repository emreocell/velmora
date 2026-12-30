import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GEAR } from '../story/rewards';
import { SPELL_NAMES } from '../ui/metin';
import { MISSING, SOURCES } from './kaynak-metin';
import { EN, FORMS, SHOTS, STRIKES, WORDS } from './metin';

const html = readFileSync('index.html', 'utf8'), sources = readFileSync('kaynaklar.html', 'utf8'), missing = readFileSync('404.html', 'utf8'), game = readFileSync('oyun.html', 'utf8'), keysOf = (page: string): string[] => [...new Set([...page.matchAll(/data-m="([^"]+)"/g)].map((m) => m[1]!))].sort(), words = html + JSON.stringify([EN, FORMS, SHOTS, STRIKES, WORDS]);
describe('site metni', () => {
  it('sayfadaki her sözün İngilizcesi vardır, fazlası yoktur', () => { expect(Object.keys(EN).sort()).toEqual(keysOf(html)); expect(Object.keys(SOURCES).sort()).toEqual(keysOf(sources)); expect(Object.keys(MISSING).sort()).toEqual(keysOf(missing)); });
  it('ad elle yazılmaz, imza izlenen bir bağlantıdır', () => {
    const { name } = JSON.parse(readFileSync('game.config.json', 'utf8')) as { name: string }; for (const page of [html, sources, missing, game]) { expect(page).not.toContain(name); expect(page).not.toMatch(/nofollow|ugc|sponsored|noindex/); }
    expect(html).toMatch(/<a class="imza" href="https:\/\/emreocel\.com"><img [^>]*alt="Emre Öcel, emreocel\.com"/);
  });
  it('kaynak sayfası docs/KAYNAKLAR.md\'deki her eseri taşır', () => {
    const plain = sources.replaceAll('&amp;', '&'), rows = readFileSync('docs/KAYNAKLAR.md', 'utf8').split('\n').filter((l) => /^\|.*\bCC/.test(l)).map((l) => l.split('|').map((c) => c.trim())); expect(rows.length).toBe(3);
    for (const [, first, work] of rows) expect([first, work].some((w) => plain.includes(w!)), first).toBe(true);
    for (const s of ['Animal Animator', 'https://sketchfab.com/animalanimator', 'creativecommons.org/licenses/by/4.0', 'Quaternius', 'CC0 1.0', 'Open Font License']) expect(plain).toContain(s); expect(plain).toContain(rows[2]![6]!.slice(0, -1).replace('Değiştirildi: ', ''));
  });
  it('kaynaklara yalnız ana sayfanın altından gidilir, oyunda künye yoktur', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|css)$/.test(e.name) && !/test\.ts$/.test(e.name) ? [join(dir, e.name)] : []));
    expect(html.match(/BASE_URL%kaynaklar/g)).toHaveLength(1); expect(html).toMatch(/<footer[^>]*>[^]*BASE_URL%kaynaklar[^]*<\/footer>/); expect(html).not.toMatch(/Akhal-Teke|Quaternius/);
    for (const f of ['oyun.html', ...files('src').filter((f) => !/site.kaynak/.test(f))]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/['"`/%]kaynaklar['"`?]|Akhal-Teke|Emeği geçenler/);
  });
  it('hiçbir dosya kökten istenmez, site alt klasörde de çalışır', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.ts$/.test(f) && !/test\.ts$/.test(f)); for (const f of files) expect(readFileSync(join('src', f), 'utf8'), f).not.toMatch(/['"`]\/(audio|film|img|models|site|ui|world)\//);
  });
  it('hiçbir bağlantıda .html görünmez, her sayfanın kendi başlığı ve açıklaması vardır', () => {
    const pages = [html, game, sources, missing]; for (const page of pages) expect(page).not.toMatch(/(href="[^"]*|BASE_URL%\w*)\.html/); for (const f of readdirSync('src/site').filter((f) => /\.ts$/.test(f) && !/test/.test(f))) expect(readFileSync(join('src/site', f), 'utf8'), f).not.toMatch(/['"`][\w${}/]*(oyun|kaynaklar|index)\.html['"`?]/);
    for (const re of [/<title[^>]*>([^<]+)/, /name="description"[^>]* content="([^"]+)"/]) expect(new Set(pages.map((p) => re.exec(p)![1])).size).toBe(4); expect(game).toContain('<base href="%BASE_URL%">');
  });
  it('uzun çizgi ve beylik söz yoktur, hikâyenin sırrı geçmez', () => { expect(words).not.toContain('\u2014'); expect(words).not.toMatch(/epik|eşsiz|büyüleyici|deneyim|\bepic\b|immersive|unique|experience/i); expect(words).not.toMatch(/Sehra|\bOda\b|\banne|mother(?!<\/span>)|yalan|\b(lied|liar)\b/); });
  it('silah ve büyü adları oyundakiyle aynıdır', () => {
    const arms = { kilic: 'sword', asa: 'staff', yay: 'bow' } as const, elements = { ates: 'fire', buz: 'frost', ruzgar: 'wind', simsek: 'storm' } as const;
    for (const [arm, weapon] of Object.entries(arms) as [keyof typeof arms, 'sword' | 'staff' | 'bow'][]) { expect(FORMS[arm].map((f) => f.name)).toEqual(GEAR[weapon].map((g) => g.name)); for (const [mine, theirs] of Object.entries(elements) as [keyof typeof elements, 'fire' | 'frost' | 'wind' | 'storm'][]) expect(STRIKES[arm][mine]).toEqual(SPELL_NAMES[weapon][theirs]); }
  });
});
