import { expect, it, vi } from 'vitest';
import { FILES, readData } from '../layout/testWorld';
import { WorldTerrain } from '.';
import { RoadField } from './roads';

it('işçi yol düzlemi aynen kullanılır, ikinci kez döşenmez', () => {
  const plan = new RoadField(), data = plan.texture.image.data as Uint8Array<ArrayBuffer>;
  const copy = new RoadField(data);
  expect(copy.texture.image.data === data).toBe(true);
  expect(copy.cover(3, 546)).toBe(plan.cover(3, 546));
  plan.dispose(); copy.dispose();
});

it('işçi kapanırsa dosyalar bir kez indirilir, aynı veriden burada çözülür', async () => {
  const terminate = vi.fn(), fetch = vi.fn(async (url: string) => new Response(readData(url.endsWith('yukseklik.bin') ? FILES[0] : FILES[1])));
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('Worker', class {
    terminate = terminate;
    postMessage(): void { throw new Error('işçi kapanmış'); }
  });
  try {
    const land = new WorldTerrain();
    const field = await land.load();
    expect(terminate).toHaveBeenCalledOnce(); expect(fetch).toHaveBeenCalledTimes(2);
    expect(Number.isFinite(field.heightAt(3, 546))).toBe(true);
    expect(land.maps.roads.texture.image.width).toBe(2048);
    land.maps.dispose();
  } finally { vi.unstubAllGlobals(); }
});

it('çözme hatası ana yolu yanıtsız bırakmaz', async () => {
  const post = vi.fn();
  vi.stubGlobal('postMessage', post); vi.stubGlobal('onmessage', null);
  try {
    await import('./land.worker');
    await globalThis.onmessage!.call(globalThis as unknown as Window, new MessageEvent('message', { data: [new ArrayBuffer(0)] }));
    expect(post).toHaveBeenCalledWith(undefined);
  } finally { vi.unstubAllGlobals(); }
});
