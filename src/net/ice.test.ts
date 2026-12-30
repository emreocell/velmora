import { beforeEach, expect, it, vi } from 'vitest';

const SERVER = { urls: ['turns:a:443?transport=tcp'], username: 'u', credential: 'c' };
beforeEach(() => { vi.resetModules(); });
const ask = async (answer: () => Promise<Response>) => { const f = vi.fn(answer); vi.stubGlobal('fetch', f); return { f, ...(await import('./ice')) }; };

it('aktarıcı bir kez istenir, geçersiz adres elenir', async () => {
  const { f, relays } = await ask(async () => new Response(JSON.stringify({ turn: [SERVER, { ...SERVER, urls: ['stun:a'] }, null] })));
  expect(await relays()).toEqual([SERVER]); expect(await relays()).toEqual([SERVER]); expect(f).toHaveBeenCalledTimes(1);
});
it('servis yoksa, sayfa dönerse ya da hat koparsa aktarıcısız sürer ve sonra yeniden dener', async () => {
  let n = 0; const { f, relays } = await ask(async () => { n++; if (n === 1) return new Response('', { status: 429 }); if (n === 2) return new Response('<!doctype html>'); throw new TypeError('hat'); });
  for (let i = 0; i < 3; i++) expect(await relays()).toEqual([]);
  expect(f).toHaveBeenCalledTimes(3);
});
