/** Worker'ın gerçek SQL'ini bellekte yürüt. Dışarı istek çıkmaz. */
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import worker from './index';
import type { Database, report } from './depo';

const HOME = 'https://oyun.test', PATH = '/hat/olcum', PANEL = '/hat/panel', DATA = PANEL + '/veri?gun=7';
const KEY = 'yerel sınama için geçici değer', kim = 'a'.repeat(32), other = 'b'.repeat(32);
const open = { tur: 'acilis', mod: 'hikaye', dil: 'tr', cihaz: 'telefon', tarayici: 'Chrome', ekran: 'kucuk', kalite: 'high', kart: 'Mali' };
const pulse = { tur: 'nabiz', mod: 'hikaye', ekran: 'play' };
const pack = (...olaylar: unknown[]) => ({ kim, oturum: other, ms: 0, olaylar });
const at = (day: number, hour = 12) => vi.setSystemTime(Date.UTC(2026, 11, day, hour));
afterEach(() => vi.useRealTimers());

function site() {
  vi.useFakeTimers({ toFake: ['Date'] }); at(20);
  const db = new DatabaseSync(':memory:');
  for (const file of ['./sema.sql', './hafta.sql']) db.exec(readFileSync(new URL(file, import.meta.url), 'utf8'));
  const room = { idFromName: String, get: () => ({ fetch: async () => new Response('salon') }) };
  const keys: string[] = [];
  const limit = vi.fn(async ({ key }: { key: string }) => { keys.push(key); return { success: true }; });
  const env: Parameters<typeof worker.fetch>[1] = {
    SALON: room, BULUSMA: room, TURN_ID: '', TURN_KEY: '', KOKLER: HOME, SINIR: { limit },
    PANEL_ANAHTARI: KEY,
    OLCUM: {
      prepare: (sql: string) => ({ bind: (...values: (string | number | null)[]) => ({ read: () => db.prepare(sql).all(...values) }) }),
      batch: async (queries: { read(): unknown[] }[]) => queries.map(q => ({ results: q.read() })),
    } as unknown as Database,
  };
  function call(path: string, body?: string, headers: Record<string, string> = {}) {
    if (path === '/hat/bildirim' && !('x-form' in headers)) {
      const key = crypto.randomUUID().replaceAll('-','');
      db.prepare('INSERT INTO form VALUES(?,?)').run(key,Date.now()-2000);
      headers = { ...headers, 'x-form': key };
    }
    const request = new Request(HOME + path, { method: body === undefined ? 'GET' : 'POST', body: body === '' ? undefined : body,
      headers: { origin: HOME, 'cf-connecting-ip': '203.0.113.9', 'cf-ipcountry': 'US', ...headers } });
    Object.assign(request, { cf: { country: 'TR' } });
    return worker.fetch(request, env);
  }
  const post = (data: unknown, headers?: Record<string, string>) => call(PATH, JSON.stringify(data), headers);
  const login = (body = KEY) => call(PANEL + '/giris', body);
  const cookie = async () => (await login()).headers.get('set-cookie')!.split(';')[0];
  const data = async (gun = 7) => (await call(PANEL + '/veri?gun=' + gun, undefined, { cookie: await cookie() })).json() as ReturnType<typeof report>;
  return { call, env, keys, limit, post, login, cookie, db, data };
}

it('kapalı şema, kesin alanlar, aralıklar ve 20 sınırı', async () => {
  const { post, db } = site();
  for (const event of [null, {}, { tur: 'constructor' }, { ...open, ad: 'x' }, { ...open, tarayici: 'UA' },
    { ...open, kalite: 'high\n' }, { ...pulse, ekran: 'oda' }, { tur: 'cikis', kod: 1 },
    { tur: 'hikaye', adim: 'herbs.5' }, { tur: 'hata', ad: 'özel', satir: 4 }, { tur: 'hata', ad: 'Error', satir: 0 },
    { tur: 'kare', p50: 20, p5: 40 }, { tur: 'kare', p50: 10000, p5: 1 },
    { tur: 'hazir', menu: -1, sahne: 2 }, { tur: 'hazir', menu: 1.5, sahne: 2 },
    { tur: 'mac', mod: 'duello', durum: 'bitti', sure: 2, robot: 1 }]) {
    expect((await post(pack(open, event))).status, JSON.stringify(event)).toBe(400);
  }
  for (const bad of [null, [], pack(), pack(...Array(21).fill(open)), { ...pack(open), kim: 'abc' }, { ...pack(open), ms: -1 },
    { ...pack(open), oturum: kim + '\n' }, { ...pack(open), ulke: 'US' }]) expect((await post(bad)).status).toBe(400);
  expect(db.prepare('SELECT * FROM oyuncu').all()).toHaveLength(0);
  expect((await post(pack(...Array(20).fill(open)))).status).toBe(204);
});

it('köken, yöntem, gerçek bayt sayısı, gizlilik, ayrı sayaç ve bağsız kurulum', async () => {
  const { call, keys, post, env, db, limit } = site();
  expect((await call(PATH)).status).toBe(405);
  for (const origin of ['', 'https://diger.test']) expect((await post(pack(open), { origin })).status).toBe(403);
  for (const h of ['sec-gpc', 'dnt']) expect((await post(pack(open), { [h]: '1' })).status).toBe(204);
  expect(keys).toEqual([]); expect(db.prepare('SELECT * FROM oyuncu').all()).toHaveLength(0);
  expect((await call(PATH, 'ğ'.repeat(4097), { 'content-length': '1' })).status).toBe(413);
  expect((await call(PATH, 'bozuk')).status).toBe(400);
  expect((await call(PATH, JSON.stringify(pack(open)).padEnd(4095))).status).toBe(204);
  expect(keys[0]).toMatch(/^olcum:/); expect(keys.join()).not.toContain('203.0.113.9');
  limit.mockResolvedValueOnce({ success: false }); expect((await post(pack(open))).status).toBe(429);
  env.OLCUM = undefined; expect((await post(pack(open))).status).toBe(503);
  expect((await call('/hat/salon', undefined, { upgrade: 'websocket' })).status).toBe(200);
});

it('panel varsayılan kapalı, giriş sınırlı, imzalı oturum 12 saatte biter', async () => {
  const { call, login, keys, limit, env } = site();
  env.PANEL_ANAHTARI = undefined;
  for (const path of [PANEL, DATA]) expect((await call(path)).status).toBe(404);
  expect((await login()).status).toBe(404); env.PANEL_ANAHTARI = KEY;
  const page = await call(PANEL);
  expect(page.headers.get('content-security-policy')).toContain("default-src 'none'");
  const html = await page.text(); expect(html).not.toContain(KEY); expect(html).not.toContain('innerHTML');
  expect((await call(DATA)).status).toBe(401);
  expect((await call(PANEL + '/giris', KEY, { origin: 'https://diger.test' })).status).toBe(403);
  expect((await login('yanlış')).status).toBe(401); expect(keys[0]).toMatch(/^panel:/);
  limit.mockResolvedValueOnce({ success: false }); expect((await login()).status).toBe(429);
  const good = await login(); expect(good.status).toBe(204);
  const token = good.headers.get('set-cookie')!;
  for (const flag of ['Secure', 'HttpOnly', 'SameSite=Strict', 'Max-Age=43200']) expect(token).toContain(flag);
  const cookie = token.split(';')[0], get = (c: string) => call(DATA, undefined, { cookie: c });
  expect((await get(cookie)).status).toBe(200);
  expect((await get(cookie.slice(0, -2) + 'xx')).status).toBe(401);
  expect((await get(cookie.slice(0, -1) + (cookie.endsWith('a') ? 'b' : 'a'))).status).toBe(401);
  expect((await call(PANEL + '/veri?gun=999', undefined, { cookie })).status).toBe(400);
  at(21, 0); expect((await get(cookie)).status).toBe(401);
});

it('nabız yalnız oturumu günceller, özet tekildir, kimlik panelde görünmez', async () => {
  const { post, data, db } = site();
  expect((await data()).tekil).toBe(0);
  await post(pack(open, { tur: 'hazir', menu: 400, sahne: 600 }, { tur: 'hikaye', adim: 'herbs.0' },
    { tur: 'hata', ad: 'TypeError', satir: 45 }, { tur: 'mac', mod: 'birlikte', durum: 'bitti', sure: 12, robot: false }));
  const before = db.prepare('SELECT * FROM olay').all().length;
  await post({ ...pack(pulse), ms: 30000 });
  expect(db.prepare('SELECT * FROM olay').all()).toHaveLength(before);
  expect(db.prepare('SELECT * FROM oturum').all()).toHaveLength(1);
  await post({ ...pack(open, { tur: 'hazir', menu: 600, sahne: 900 }, { tur: 'kare', p50: 55, p5: 28 },
    { tur: 'hikaye', adim: 'herbs.0' }), oturum: kim });
  const result = await data();
  expect(result).toMatchObject({ canli: 1, tekil: 1, yeni: 1, geri: 0, bugun: 1, hafta: 1, ay: 1, ortalama: 15,
    menu: [400,600], sahne: [600,900], fps: [55,28], ulke: [['TR',2]], hikaye: [['herbs.0',1]], hata: [['TypeError · 45',1]] });
  expect(JSON.stringify(result)).not.toContain(kim);
  await post(pack({ tur: 'cikis' })); expect((await data()).canli).toBe(0);
});

it('İstanbul gece yarısı, dönem farkı, olgun kohortlar, tekrar çalıştırma ve 90 gün', async () => {
  const { post, data, env, db } = site();
  const cron = () => worker.scheduled({ scheduledTime: Date.now() }, env);
  at(1, 20); await post(pack(open)); await post({ ...pack(open), kim: other });
  at(1, 21); await post(pack(pulse)); expect((await data(1))).toMatchObject({ tekil: 1, yeni: 0, geri: 1, onceki: 2 });
  at(8); await post(pack(open)); await post({ ...pack(open), oturum: kim });
  at(9); const report = await data(7);
  expect(report).toMatchObject({ tekil: 1, yeni: 0, geri: 1, hafta: 1, ay: 2, bugun: 0, d7: [1,2] });
  expect(report.gunler.map((r: unknown[]) => r[1])).toEqual([0,0,0,0,0,1,0]);
  expect((await data(30)).d1).toEqual([1,2]);
  await cron(); await cron();
  const rows = () => db.prepare('SELECT * FROM gunluk').all();
  expect(rows()).toHaveLength(1); expect(rows()[0].tekil).toBe(1); expect(JSON.stringify(rows())).not.toContain(kim);
  at(95); await cron(); expect(db.prepare('SELECT * FROM oyuncu').all()).toHaveLength(1);
  at(100); await cron();
  for (const table of ['oyuncu','oturum','olay']) expect(db.prepare('SELECT * FROM ' + table).all()).toHaveLength(0);
  expect(rows()).toHaveLength(3);
});

it('bugün dahil tam 90 İstanbul günü kalır, eski günün kimliği de gider', async () => {
  const { post, env, db } = site();
  at(1,21); await post(pack(open));
  at(2,21); await post({ ...pack(open), kim: other });
  at(91,21); await worker.scheduled({ scheduledTime: Date.now() }, env);
  for (const table of ['oyuncu','oturum','olay']) expect(db.prepare('SELECT kim FROM ' + table).all()).toEqual([{ kim: other }]);
});

it('aynı oyuncunun iki gün ve iki oturumda görünmesi süreyi ve son adımı bozmaz', async () => {
  const { post, data } = site();
  at(19,20); await post({ ...pack(open,{ tur: 'hikaye', adim: 'herbs.0' }), ms: 30000 });
  at(19,21); await post({ ...pack(pulse,{ tur: 'hikaye', adim: 'herbs.1' }), ms: 30000 });
  await post({ ...pack(open), oturum: kim, ms: 20000 });
  at(20);
  expect(await data()).toMatchObject({ tekil: 1, ortalama: 40, canli: 0, d1: [0,0],
    hikaye: [['herbs.0',1],['herbs.1',1]], sonAdim: [['herbs.0',0],['herbs.1',1]] });
});

it('10 dakika için 21 paket, 12 ham satır ve tek oyuncu yazımı', async () => {
  const { post, db } = site();
  const changes = () => db.prepare('SELECT total_changes() AS n').get()!.n;
  await post(pack(open,{ tur: 'hazir', menu: 100, sahne: 200 },pulse)); expect(changes()).toBe(3);
  for (let beat = 2; beat <= 20; beat++) {
    if (beat % 2) await post(pack(pulse));
    else await post(pack({ tur: 'kare', p50: 55, p5: 40 },pulse));
  }
  await post(pack({ tur: 'cikis' }));
  expect(changes()).toBe(34);
  expect(db.prepare('SELECT count(*) n FROM olay').get()!.n).toBe(12);
});

it('özet sorgusu başarısız olsa da saklama sınırı uygulanır ve cron hatayı bildirir', async () => {
  const { post, db, env } = site(); await post(pack(open)); at(122);
  vi.spyOn(env.OLCUM!, 'batch').mockRejectedValueOnce(Error('sorgu'));
  await expect(worker.scheduled({ scheduledTime: Date.now() }, env)).rejects.toThrow('sorgu');
  expect(db.prepare('SELECT count(*) n FROM olay').get()!.n).toBe(0);
});

const FORM = '/hat/bildirim', LIST = PANEL + '/bildirimler';
const note = { kaynak: 'site', tur: 'oneri', metin: '<b>Selam</b>', web: '', ad: 'Ada', eposta: 'a@example.org' };
const picture = 'UklGRlAAAABXRUJQVlA4IEQAAAAwBgCdASrAAxAAPm02mUmkIyKhIIgAgA2JaW7hdJAAT22IvEFRz2xF4gqOe2IvEFRz2xF4gqOe2ItgAP7/lYAAAAAAAA==';
const game = { kaynak: 'oyun', tur: 'goruntu', metin: 'Işık', web: '', resim: picture,
  yer: { x: -1, y: 42, z: 660, bakis: [0,0,-1], bolge: 'goldenfield', adim: 'herbs.0', mod: 'hikaye',
    kalite: 'high', fps: 58, tarayici: 'Chrome', kart: 'Intel', surum: '0.1.0' } };
it('bildirimde köken, boy, hız, tuzak, süre, türe özel alanlar ve resmin baytları', async () => {
  const { call, limit, db } = site();
  const write = (x: unknown, headers = {}) => call(FORM, JSON.stringify(x), headers);
  expect((await write(note, { origin: '' })).status).toBe(403);
  expect((await write('a'.repeat(220000), { 'content-length': '2' })).status).toBe(413);
  limit.mockResolvedValueOnce({ success: false }); expect((await write(note)).status).toBe(429);
  for (const patch of [{ sure: 100 }, { web: 'bot' }, { metin: ' ' }, { metin: 'ş'.repeat(601) },
    { eposta: 'a@' }, { ad: 1 }, { tur: 'takilma' }, { resim: picture }, { oda: 'x' }])
    expect((await write({ ...note, ...patch })).status).toBe(400);
  for (const patch of [{ ad: 'Ada' }, { yer: { ...game.yer, oda: 1 } }, { yer: { ...game.yer, kart: 'model' } },
    { resim: btoa('RIFF1234WEBP') }, { resim: picture.slice(0,40) }, { resim: picture.replace('rAAxAA','rBAxAA') }])
    expect((await write({ ...game, ...patch })).status).toBe(400);
  expect((await write(game)).status).toBe(503);
  expect(db.prepare('SELECT * FROM bildirim').all()).toHaveLength(0);
});

it('aynı milisaniyede sayfalama, düz yazı, oturum, durum ve 180 gün', async () => {
  const { call, cookie, env, db } = site(), auth = { cookie: await cookie() };
  for (let i = 0; i < 51; i++) expect((await call(FORM, JSON.stringify(note))).status).toBe(204);
  expect((await call(LIST)).status).toBe(401);
  const list = async (q = '') => (await call(LIST + q, undefined, auth)).json() as Promise<{ satirlar: typeof note[] & { id: string }[]; once: string }>;
  const first = await list('?durum=&once=');
  expect(first.satirlar).toHaveLength(50); expect(first.satirlar[0]).toMatchObject({ metin: note.metin, durum: 'yeni' });
  const next = await list('?once=' + first.once); expect(next.satirlar).toHaveLength(1);
  expect(new Set([...first.satirlar,...next.satirlar].map(x => x.id)).size).toBe(51);
  const path = PANEL + '/bildirim/' + first.satirlar[0].id, change = JSON.stringify({ durum: 'bakılıyor' });
  expect((await call(path, change)).status).toBe(401);
  expect((await call(path, change, { ...auth, origin: 'https://b.test' })).status).toBe(403);
  expect((await call(path, '{}', auth)).status).toBe(400);
  expect((await call(path, change, auth)).status).toBe(204);
  expect((await list('?durum=bakılıyor')).satirlar).toHaveLength(1);
  expect((await call(LIST + '?once=abc', undefined, auth)).status).toBe(400);
  at(200); await worker.scheduled({ scheduledTime: Date.now() }, env);
  expect(db.prepare('SELECT * FROM bildirim').all()).toHaveLength(0);
});

it('özel R2, oturum, 60 gün ve D1 hatasında geri alma', async () => {
  const { env, call, cookie, db } = site(), bucket = new Map<string,Uint8Array>();
  env.RESIM = {
    async put(key, data) { bucket.set(key, data); },
    async get(key) { const data = bucket.get(key); return data ? { body: data.slice() } : null; },
    async delete(key) { bucket.delete(key); },
  };
  vi.spyOn(env.OLCUM!, 'batch').mockResolvedValueOnce([{ results: [{ id: 'ok' }] }]).mockRejectedValueOnce(Error('D1'));
  expect((await call(FORM, JSON.stringify(game))).status).toBe(503); expect(bucket.size).toBe(0);
  expect((await call(FORM, JSON.stringify(game))).status).toBe(204); expect(bucket.size).toBe(1);
  const id = db.prepare('SELECT id FROM bildirim').get()!.id;
  const path = PANEL + '/resim/' + id;
  expect((await call(path)).status).toBe(401);
  const get = async () => call(path, undefined, { cookie: await cookie() });
  const image = await get(); expect(image.headers.get('content-type')).toBe('image/webp');
  expect(Buffer.from(await image.arrayBuffer()).toString('base64')).toBe(picture);
  at(80); expect((await get()).status).toBe(404);
  await worker.scheduled({ scheduledTime: Date.now() }, env);
  expect(bucket.size).toBe(0); expect(db.prepare('SELECT * FROM bildirim').all()).toHaveLength(1);
});

it('haber mesajı taşır, yanıt oyuncuya gider; posta hatası kaydı engellemez', async () => {
  const { env, call } = site(), send = vi.fn(async (_message: unknown) => { throw Error('posta'); });
  env.MAIL = { send }; env.HABER = 'test@example.org';
  expect((await call(FORM, JSON.stringify(note))).status).toBe(204);
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0]![0]).toMatchObject({ from: 'test@example.org', to: 'test@example.org', replyTo: note.eposta, text: expect.stringContaining(note.metin) });
});

it('geniş rapor eski sayıları korur, site ziyareti oyun oturumu olmaz', async () => {
  const { post, data } = site();
  for (const invalid of [{ tur: 'site', kaynak: 'https://site.org/?k=x' }, { tur: 'sayac', deger: { ozel: 3 } },
    { tur: 'olum', bolge: 'arena', x: 0.25, z: 5, neden: 'enemy' }]) expect((await post(pack(invalid))).status).toBe(400);
  expect((await post(pack({ tur: 'site', kaynak: 'site.org' }))).status).toBe(204);
  expect((await data()).tekil).toBe(0);
  const events = [open,{ tur: 'hamle' },{ tur: 'hikaye', adim: 'herbs.4' },
    { tur: 'asama', kod: 25, menu: 50, sahne: 75 },
    { tur: 'performans', kart: 'Mali', kalite: 'high', p50: 55, p5: 20, kare: 500, uyarlanan: 125 },
    { tur: 'takilma', bolge: 'arena', yuz: 4, uzun: 2 },
    { tur: 'sayac', deger: { baglam: 1, 'bow-fire': 3, 'bow-shot': 4, 'ayar.music': 2, 'girdi.pad': 1 } },
    { tur: 'gorev', adim: 'herbs.4', ms: 17000 },
    { tur: 'olum', bolge: 'arena', x: -1, z: 5, neden: 'enemy' },
    { tur: 'boss', kim: 'stone-sentinel', sure: 78, sonuc: 'oldu', can: 30 },
    { tur: 'ustalik', element: 'fire', basamak: 3 },
    { tur: 'film', film: 'acilis', sonuc: 'atladi' },
    { tur: 'karsilasma', mod: 'duello', sure: 9, bekleme: 8, sonuc: 'kazandi', silah: 'bow', gecikme: '50-99', yol: 'p2p' },
    { tur: 'ayrilis', ekran: 'play' }];
  expect((await post(pack(...events))).status).toBe(204);
  expect(await data()).toMatchObject({ tekil: 1, akis: [1,1,1,1], kaynak: [['site.org',1]], asama: [{ kod: 25, menu: 50, sahne: 75, n: 1 }],
    takilma: [{ bolge: 'arena', yuz: 4, uzun: 2 }], kart: [{ kart: 'Mali', kalite: 'high', p50: 55, p5: 20, kare: 500, uyarlanan: 125 }],
    baglam: 1, silah: [['bow',7]], buyu: [['bow-fire',3]], girdi: [['pad',1]], ayar: [['music',2]], gorev: [{ adim: 'herbs.4', ms: 17000, n: 1 }],
    olum: [{ bolge: 'arena', x: -1, z: 5, neden: 'enemy', n: 1 }], boss: [{ kim: 'stone-sentinel', sure: 78, sonuc: 'oldu', can: 30, n: 1 }],
    ustalik: [{ element: 'fire', basamak: 3, n: 1 }], film: [{ film: 'acilis', sonuc: 'atladi', n: 1 }], ayrilis: [['play',1]],
    karsilasma: [{ mod: 'duello', sure: 9, bekleme: 8, sonuc: 'kazandi', silah: 'bow', gecikme: '50-99', yol: 'p2p', n: 1 }] });
});

it('tarayıcının renk profilli VP8X çıktısı tek kareye iner, boylar tutmalı', async () => {
  const { env, call } = site(), put = vi.fn();
  env.RESIM = { put, get: async () => null, delete: async () => {} };
  const profile = Buffer.alloc(18+8+128);
  profile.write('VP8X'); profile.writeUInt32LE(10,4); profile[8] = 32;
  profile.writeUInt16LE(959,12); profile[15] = 15;
  profile.write('ICCP',18); profile.writeUInt32LE(128,22); profile.write('acsp',62);
  const data = Buffer.from(picture,'base64'), extended = Buffer.concat([data.subarray(0,12),profile,data.subarray(12)]);
  extended.writeUInt32LE(extended.length-8,4);
  const post = () => call(FORM,JSON.stringify({ ...game, resim: extended.toString('base64') }));
  expect((await post()).status).toBe(204);
  expect(Buffer.from(put.mock.calls[0][1])).toEqual(data);
  extended[24] = 1; expect((await post()).status).toBe(400);
});

it('4096 gerçek baytta ölçüm kapısı kapanır', async () => {
  const { call } = site();
  expect((await call(PATH, JSON.stringify(pack(pulse)).padEnd(4096))).status).toBe(413);
});
it('R2 arızasında süresi geçen iletişim ve konum bilgileri silinir', async () => {
  const { call, env, db } = site();
  env.RESIM = { put: vi.fn(), get: async () => null, delete: async () => { throw Error('R2'); } };
  expect((await call(FORM,JSON.stringify(game))).status).toBe(204);
  at(201);
  await expect(worker.scheduled({ scheduledTime: Date.now() },env)).rejects.toThrow('R2');
  expect(db.prepare('SELECT metin,yer FROM bildirim').all()).toEqual([{ metin: '', yer: '{"resim":true}' }]);
  env.RESIM.delete = vi.fn(); await worker.scheduled({ scheduledTime: Date.now() },env);
  expect(db.prepare('SELECT * FROM bildirim').all()).toHaveLength(0);
});

it('adım süresi oturumda birikir, iki nabız iki deneme değildir', async () => {
  const { post, data } = site();
  const step = { tur: 'gorev', adim: 'herbs.0', ms: 30000 };
  await post(pack(step)); await post(pack(step)); await post({ ...pack(step), oturum: kim });
  expect((await data()).gorev).toEqual([{ adim: 'herbs.0', ms: 45000, n: 2 }]);
});

it('süreyi sunucu denetler, form anahtarı bir kez geçer, kullanılmayanlar temizlenir', async () => {
  const { call, env, db } = site();
  const begin = () => call(FORM+'/basla','');
  const res = await begin(); expect(res.status).toBe(200);
  const { form } = await res.json() as { form: string };
  const post = () => call(FORM,JSON.stringify(note),{ 'x-form': form });
  expect((await post()).status).toBe(400);
  vi.setSystemTime(Date.now()+1500);
  expect((await post()).status).toBe(204);
  expect((await post()).status).toBe(400);
  await begin(); at(22); await worker.scheduled({ scheduledTime: Date.now() },env);
  expect(db.prepare('SELECT * FROM form').all()).toHaveLength(0);
});
