import { afterEach, expect, it, vi } from 'vitest';
import { useVersions, versioned } from './surum';

const table = { world: 'aaaa', 'world/doga': 'bbbb', 'models/koy': 'cccc' };
afterEach(() => { vi.unstubAllGlobals(); });

it('yalnız tablodaki klasörler sürümlü adres alır, ikinci kez çevrilmez', () => {
  expect(versioned('./world/yukseklik.bin', table)).toBe('/v/aaaa/world/yukseklik.bin');
  expect(versioned('world/doga/dal.webp', table)).toBe('/v/bbbb/world/doga/dal.webp');
  expect(versioned('/models/koy/boya.jpg', table)).toBe('/v/cccc/models/koy/boya.jpg');
  for (const url of ['/v/aaaa/world/yukseklik.bin', '/duello.json', 'blob:http://a/b', 'https://m.test/film/a.mp4', '/assets/a.wasm', '/models/yeni/a.glb']) expect(versioned(url, table)).toBe(url);
});

it('sunucudan kalkmış sürüm sabit adından gelir, öbür 404 olduğu gibi döner', async () => {
  const asked: string[] = [];
  vi.stubGlobal('location', { href: 'https://oyun.test/oyun' });
  vi.stubGlobal('fetch', async (input: string | Request) => { const url = typeof input === 'string' ? input : new URL(input.url).pathname; asked.push(url); return new Response(null, { status: /^\/world/.test(url) ? 200 : 404 }); });
  useVersions();
  expect((await fetch('/v/eski/world/doga/dal.webp')).status).toBe(200);
  expect((await fetch(new Request('https://oyun.test/v/eski/world/yukseklik.bin'))).status).toBe(200);
  expect((await fetch('/models/yok.glb')).status).toBe(404);
  expect(asked).toEqual(['/v/eski/world/doga/dal.webp', '/world/doga/dal.webp', '/v/eski/world/yukseklik.bin', '/world/yukseklik.bin', '/models/yok.glb']);
});
