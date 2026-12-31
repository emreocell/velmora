import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { deliver } from './form';
import { painted, snapshot } from './frame';
import { parseNote } from './schema';

afterEach(() => vi.unstubAllGlobals());
it('site sayfası iki dil, dört tür ve isteğe bağlı yanıt alanları sunar', () => {
  const html = readFileSync('geri-bildirim.html','utf8'), script = readFileSync('src/site/geri.ts','utf8');
  for (const [,key] of html.matchAll(/data-m="(\w+)"/g)) expect(script).toContain(key + ':');
  for (const kind of ['sikayet','oneri','hata','begendim']) expect(html).toContain('value="' + kind + '"');
  expect(html).toContain('maxlength="600"'); expect(html).toContain('180');
  expect(html).not.toMatch(/name="(ad|eposta)"[^>]*required/);
});
it('başarısız istekte tekrar gönderilebilir, URL ve çerez iletilmez', async () => {
  const send = vi.fn().mockRejectedValueOnce(Error()).mockResolvedValueOnce(new Response(null,{ status: 204 }));
  vi.stubGlobal('fetch',send);
  const data = { kaynak: 'site', metin: 'Yeniden', tur: 'hata', web: '' };
  expect(parseNote(data)).toBeTruthy();
  expect(await deliver(data,'a'.repeat(32))).toBe(false); expect(await deliver(data,'a'.repeat(32))).toBe(true);
  expect(send.mock.calls[0][1].body).toEqual(send.mock.calls[1][1].body);
  expect(send.mock.calls[0][1]).toMatchObject({ referrerPolicy: 'origin', credentials: 'omit', redirect: 'error' });
});
it('çizim sonrası tek kopya, 960 px, büyük resmi yeniden sıkıştırır', async () => {
  const drawImage = vi.fn(), blob = vi.fn()
    .mockImplementationOnce((done: BlobCallback) => done(new Blob([new Uint8Array(150001)],{type:'image/webp'})))
    .mockImplementationOnce((done: BlobCallback) => done(new Blob(['abc'],{type:'image/webp'})));
  const dest = { getContext: () => ({ drawImage }), toBlob: blob };
  vi.stubGlobal('document',{ createElement: () => dest });
  const src = { width: 1920, height: 1080 } as HTMLCanvasElement;
  const pending = snapshot(src);
  expect(drawImage).not.toHaveBeenCalled();
  painted(src); painted(src);
  expect(await pending).toBe('YWJj');
  expect(drawImage).toHaveBeenCalledExactlyOnceWith(src,0,0,960,540);
  expect(blob).toHaveBeenCalledTimes(2);
});

it('soru bağlamı yalnız izinli görev, kart, kamera ve konumu taşır', async () => {
  const { details, bindContext } = await import('./context');
  const model = { player: { x: 2, y: 4, z: -64, ad: 'özel' }, settings: { quality: 'mid' }, objective: { quest: 'spark' } };
  const ctx = { renderer: { getContext: () => ({}) }, terrain: { regionAt: () => 'goldenfield' },
    camera: { getWorldDirection: (v: { set: Function }) => v.set(0,0,-1) } };
  bindContext({ model, flow: { journey: { state: { step: { spark: 1 } } } } } as never, () => 60);
  const yer = details({ model, ctx } as never);
  expect(yer).toMatchObject({ adim: 'spark.1', fps: 60, bakis: [0,0,-1] });
  expect(JSON.stringify(yer)).not.toContain('özel');
  expect(parseNote({ kaynak: 'oyun', tur: 'oneri', metin: 'a', web: '', yer })).toBeTruthy();
});

it('gizlilik açıklaması iki dilde de ölçümü ve isteğe bağlı eki ayırır', () => {
  for (const file of ['kaynaklar.html','src/site/kaynak-metin.ts']) {
    const text = readFileSync(file,'utf8');
    for (const key of ['DNT','GPC','90','180','60','32']) expect(text).toContain(key);
  }
});

it('sıkıştırma eşzamansızdır, yeni istek öncekinin zaman aşımına takılmaz', async () => {
  const drawImage = vi.fn();
  const dest = { getContext: () => ({ drawImage }), toBlob: (done: BlobCallback) => done(new Blob(['abc'],{type:'image/webp'})) };
  vi.stubGlobal('document',{ createElement: () => dest });
  const src = { width: 960, height: 540 } as HTMLCanvasElement;
  const a = snapshot(src), b = snapshot(src);
  painted(src); painted(src);
  expect(await b).toBe('YWJj'); expect(await a).toBeNull(); expect(drawImage).toHaveBeenCalledOnce();
});
