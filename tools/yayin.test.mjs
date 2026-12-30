import { describe, expect, it } from 'vitest';
import { inspect, references, streaming } from './yayin-denetim.mjs';

describe('yayın denetimi', () => {
  it.each([
    ['a@posta.org', 'e-posta'], ['C:/Users/demo', 'yerel yol'], ['C:\\Users\\a', 'yerel yol'],
    ['https://192.0.2.2/', 'IP'], ['wss://[2001:db8::7]', 'IP'],
    ['ghp_' + 'x'.repeat(30), 'anahtar'], ['-----BEGIN PRIVATE KEY-----', 'anahtar'],
    ['lab.html', 'lab.html'], ['index.js.map', 'kaynak haritası'], ['//# sourceMappingURL=x', 'kaynak haritası'],
    ['https://example.org', 'geçici'], ['http://localhost:5000', 'geçici'], ['%GAME_NAME%', 'geçici'],
  ])('%s yayımlanamaz', (sample, expected) => {
    const errors = [];
    inspect(sample, 'dosya', errors);
    expect(errors.join()).toContain('dosya @');
    expect(errors.join()).toContain(expected);
    expect(errors.join()).not.toContain('x'.repeat(30));
  });

  it('yalnız film ve müzik taşınır', () => {
    const paths = ['site/x/a.av1.mp4', 'film/a.mp4', 'audio/muzik/a.mp3', 'site/a.avif', 'audio/konusma/a.mp3', 'audio/ses/a.mp3', 'models/at/a.glb'];
    expect(paths.filter(streaming)).toEqual(paths.slice(0, 3));
  });

  it('sayfa, stil ve JS yollarını çıktıya göre çözer', () => {
    const seen = new Set(), site = 'https://oyun.test', media = 'https://ses.test';
    const visit = (file, text) => references(file, text, site, media, (path, origin) => seen.add((origin || site) + '/' + path));
    visit('index.html', '<a href="/oyun?a">a</a><video src="https://ses.test/film/a.mp4" poster="/p.avif"><img srcset="/x.avif 1x, /y.avif 2x">');
    visit('ui/fonts.css', 'a{src:url(font.woff2?#a)}');
    visit('assets/a.js', 'import("./b.js"); fetch("/x.json"); const m="models/al.glb";');
    expect(seen).toEqual(new Set([media + '/film/a.mp4', ...['oyun', 'p.avif', 'x.avif', 'y.avif', 'ui/font.woff2', 'assets/b.js', 'x.json', 'models/al.glb'].map(p => site + '/' + p)]));
  });
});
