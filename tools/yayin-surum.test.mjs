import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { carry, place, versions } from './yayin-surum.mjs';

let dir;
const write = (path, text) => { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); };
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'surum-')); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

it('özet yalnız değişen klasörde değişir; site, film ve müzik tabloya girmez', () => {
  for (const path of ['yeni/world/a.bin', 'yeni/world/doga/b.webp', 'yeni/site/c.avif', 'yeni/film/d.mp4', 'yeni/audio/muzik/e.mp3', 'yeni/audio/ses/f.mp3']) write(path, path);
  const root = join(dir, 'yeni'), before = versions(root);
  expect(Object.keys(before).sort()).toEqual(['audio/ses', 'world', 'world/doga']);
  write('yeni/world/doga/b.webp', 'başka');
  const after = versions(root);
  expect(after.world).toBe(before.world);
  expect(after['world/doga']).not.toBe(before['world/doga']);
  place(root, after);
  expect(readFileSync(join(root, 'v', after['world/doga'], 'world/doga/b.webp'), 'utf8')).toBe('başka');
  expect(existsSync(join(root, 'world/doga/b.webp'))).toBe(true);
});

it('önceki yayından yalnız onun kendi özetli dosyaları taşınır, daha eskisi birikmez', () => {
  write('eski/_headers', '/*\n  X: 1\n/assets/a-11111111.js\n  Cache-Control: x\n/v/bbbb/world/*\n  Cache-Control: x\n/world/*\n  Cache-Control: y\n');
  for (const path of ['assets/a-11111111.js', 'assets/dahaeski-2.js', 'v/bbbb/world/a.bin', 'v/aaaa/world/a.bin', 'world/a.bin']) write('eski/' + path, path);
  write('yeni/index.html', '');
  expect(carry(join(dir, 'yeni'), join(dir, 'eski')).sort()).toEqual(['assets/a-11111111.js', 'v/bbbb/world/a.bin']);
});
