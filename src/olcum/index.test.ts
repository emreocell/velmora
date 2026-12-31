import { afterEach, expect, it, vi } from 'vitest';
import { createMeter } from './index';

function page(privacy = {}) {
  vi.useFakeTimers();
  const store = new Map<string, string>(), doc = Object.assign(new EventTarget(), { hidden: false });
  const win = Object.assign(new EventTarget(), { ...privacy }), nav = { userAgent: 'Chrome/123.0 özel', ...privacy };
  const send = vi.fn(async (_path: string, _init: RequestInit) => new Response(null, { status: 204 }));
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
  vi.stubGlobal('document', doc); vi.stubGlobal('window', win); vi.stubGlobal('navigator', nav);
  vi.stubGlobal('location', { origin: 'https://oyun.test' }); vi.stubGlobal('fetch', send);
  vi.stubGlobal('screen', { width: 390, height: 844 }); vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const show = (visible: boolean) => { doc.hidden = !visible; doc.dispatchEvent(new Event('visibilitychange')); };
  const start = () => createMeter({ mod: 'hikaye', dil: 'tr', kalite: 'high', screen: () => 'play' });
  const bodies = () => send.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
  return { store, win, nav, send, show, start, bodies };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it.each([{ globalPrivacyControl: true }, { doNotTrack: '1' }, { doNotTrack: 'yes' }, { msDoNotTrack: '1' }])('tercih %o kimliği de kaldırır', privacy => {
  const { store, start, send, show } = page(privacy);
  store.set('olcum.kim', 'a'.repeat(32)); const meter = start();
  meter.measure('hazir', { menu: 1, sahne: 2 }); vi.advanceTimersByTime(60000); show(false);
  expect(send).not.toHaveBeenCalled(); expect(store.has('olcum.kim')).toBe(false);
});
it('kuyrukta olsa da ayar veya son anda gelen DNT gönderimi önler', () => {
  const { store, start, send, nav, show } = page(), meter = start();
  const old = store.get('olcum.kim'); expect(old).toMatch(/^[a-f0-9]{32}$/);
  meter.setEnabled(false); expect(store.has('olcum.kim')).toBe(false); meter.dispose();
  const next = start(); vi.advanceTimersByTime(60000); expect(send).not.toHaveBeenCalled();
  next.setEnabled(true); expect(store.get('olcum.kim')).not.toBe(old);
  Object.assign(nav, { doNotTrack: '1' }); show(false);
  expect(store.has('olcum.kim')).toBe(false); expect(send).not.toHaveBeenCalled();
});
it('30 sn görünür nabız, dakika dağılımı, gizlenirken boşaltma ve sekmeye özgü oturum', () => {
  const { start, send, show, bodies } = page(), meter = start();
  meter.measure('hazir', { menu: 50, sahne: 80 });
  for (let i = 0; i < 100; i++) meter.frame(i < 5 ? 1/20 : 1/60);
  vi.advanceTimersByTime(29999); expect(send).not.toHaveBeenCalled();
  vi.advanceTimersByTime(30001); expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[0][0]).toBe('/hat/olcum');
  expect(send.mock.calls[0][1]).toMatchObject({ keepalive: true, credentials: 'omit', referrerPolicy: 'origin' });
  const [a,b] = bodies(); expect(a.ms).toBe(30000);
  expect(a.olaylar.map((e: { tur: string }) => e.tur)).toEqual(['acilis','hazir','performans','nabiz']);
  expect(b.olaylar).toContainEqual({ tur: 'kare', p50: 60, p5: 20 });
  meter.measure('hikaye', { adim: 'herbs.0' }); show(false); vi.advanceTimersByTime(95000);
  expect(send).toHaveBeenCalledTimes(3); expect(bodies()[2].olaylar.at(-1).tur).toBe('cikis');
  show(true); vi.advanceTimersByTime(30000); expect(bodies().at(-1).ms).toBe(30000);
  meter.dispose(); start(); vi.advanceTimersByTime(30000);
  expect(bodies().at(-1).kim).toBe(a.kim); expect(bodies().at(-1).oturum).not.toBe(a.oturum);
});
it('kapalı alanlar, kendi satırı, yinelenen adım, yollama ve depo hataları', () => {
  const { send, win, start, bodies } = page(), meter = start();
  meter.measure('hikaye', { adim: 'özel' } as never);
  meter.measure('cikis', { kod: 'özel' } as never);
  for (const origin of ['https://oyun.test', 'https://baska.test']) {
    win.dispatchEvent(Object.assign(new Event('error'), { filename: origin + '/assets/app.js?özel', lineno: 3, error: new TypeError('özel') }));
  }
  for (let i = 0; i < 40; i++) meter.measure('hikaye', { adim: 'heart.5' });
  vi.advanceTimersByTime(30000); expect(bodies().map(b => b.olaylar.length)).toEqual([4]);
  expect(JSON.stringify(bodies())).not.toContain('özel');
  expect(bodies()[0].olaylar).toContainEqual({ tur: 'hata', ad: 'TypeError', satir: 3 });
  send.mockImplementation(() => { throw Error(); }); vi.advanceTimersByTime(30000);
  vi.stubGlobal('localStorage', { getItem() { throw Error(); } }); start(); vi.advanceTimersByTime(30000);
  expect(send).toHaveBeenCalledTimes(2);
});

it('iki sekme, ayar değişimi ve gizli sayfada yeniden açılış', () => {
  const { win, store, show, start, send } = page();
  const first = start(), second = start(); first.setEnabled(false);
  win.dispatchEvent(Object.assign(new Event('storage'), { key: 'olcum.kapali', newValue: '1' }));
  second.measure('hikaye', { adim: 'tide.0' });
  show(false); first.setEnabled(true); vi.advanceTimersByTime(60000);
  expect(store.has('olcum.kim')).toBe(false); expect(send).not.toHaveBeenCalled();
  show(true); vi.advanceTimersByTime(30000);
  expect(send).toHaveBeenCalledTimes(2);
});

it('kısa görünür aralıklar dakikayı doldurur, gizli süre ölçülmez', () => {
  const { show, start, bodies } = page(), meter = start();
  for (let i = 0; i < 3; i++) {
    meter.frame(1/30); vi.advanceTimersByTime(20000); show(false);
    vi.advanceTimersByTime(60000); show(true);
  }
  expect(bodies().map(b => b.ms)).toEqual([20000,20000,20000]);
  expect(bodies().flatMap(b => b.olaylar).filter(e => e.tur === 'kare')).toEqual([{ tur: 'kare', p50: 30, p5: 30 }]);
});

it('kart yerelde aileye indirgenir, ölçüm kapalıyken okunmaz', () => {
  const { show, bodies, nav } = page();
  const gl = { getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }), getParameter: vi.fn(() => 'ANGLE NVIDIA özel') };
  const start = () => createMeter({ mod: 'duello', dil: 'en', kalite: 'mid', screen: () => 'play', gl: gl as never });
  const meter = start(); show(false);
  expect(bodies()[0].olaylar[0].kart).toBe('NVIDIA'); expect(JSON.stringify(bodies())).not.toContain('özel');
  meter.dispose(); Object.assign(nav, { globalPrivacyControl: true }); show(true); start();
  expect(gl.getParameter).toHaveBeenCalledTimes(1);
});

it('diğer sekmede yeniden açılan ayarı eski sekme geri kapatmaz', () => {
  const { start, win, store, send } = page();
  const first = start(), second = start();
  first.setEnabled(false);
  win.dispatchEvent(Object.assign(new Event('storage'), { key: 'olcum.kapali', newValue: '1' }));
  second.setEnabled(true);
  win.dispatchEvent(Object.assign(new Event('storage'), { key: 'olcum.kapali', newValue: null }));
  expect(store.has('olcum.kim')).toBe(true);
  vi.advanceTimersByTime(30000); expect(send).toHaveBeenCalledTimes(2);
});

it('paket yalnız nabız ve gizlenmede, 4 KB altında, yoğun olaylar takılma ve çıkışı bastırmaz', () => {
  const { start, show, send, bodies } = page(), meter = start();
  for (let i=0;i<100;i++) meter.measure('hata',{ ad: 'TypeError', satir: i+1 });
  meter.region('ashcrown');
  for (const t of [0.1,0.101,0.25,0.251]) meter.frame(t,0.8);
  expect(send).not.toHaveBeenCalled(); show(false);
  expect(send).toHaveBeenCalledTimes(1);
  expect(new TextEncoder().encode(String(send.mock.calls[0][1].body)).length).toBeLessThan(4096);
  expect(bodies()[0].olaylar).toEqual(expect.arrayContaining([
    { tur: 'takilma', bolge: 'ashcrown', yuz: 3, uzun: 1 },
    { tur: 'performans', kart: 'diger', kalite: 'high', p50: 4, p5: 4, kare: 4, uyarlanan: 4 },
    { tur: 'ayrilis', ekran: 'play' },{ tur: 'cikis' },
  ]));
});
it('site kaynağı yalnız alan adı, kampanya yalnız sözlük, sayfa ve oda bilgisi yok', async () => {
  const { show, bodies } = page();
  Object.assign(document,{ referrer: 'https://news.example.org/path?code=abc' });
  Object.assign(location,{ search: '?utm_source=kisi%40test.org&duello=abc' });
  const meter = createMeter({ site: true, mod: 'hikaye', kalite: 'low', dil: 'tr', screen: () => 'title' });
  show(false);
  expect(bodies()[0].olaylar).toEqual([{ tur: 'site', kaynak: 'news.example.org' }]);
  expect(JSON.stringify(bodies())).not.toContain('abc'); meter.dispose();
});
it('site ziyareti üç saniyede bir kez gider, sekme açık kalsa da yinelenmez', () => {
  const { show, bodies } = page(), meter = createMeter({ site: true, mod: 'hikaye', kalite: 'low', dil: 'tr', screen: () => 'title' });
  vi.advanceTimersByTime(2000); expect(bodies()).toHaveLength(0); vi.advanceTimersByTime(1500); expect(bodies()).toHaveLength(1);
  vi.advanceTimersByTime(120000); show(false); show(true); vi.advanceTimersByTime(60000); expect(bodies()).toHaveLength(1); meter.dispose();
});
it('sitenin içinde sayfa değiştirmek yeni geliş sayılmaz', () => {
  const { show, send } = page(); Object.assign(document,{ referrer: 'https://oyun.test/kaynaklar' });
  const meter = createMeter({ site: true, mod: 'hikaye', kalite: 'low', dil: 'tr', screen: () => 'title' });
  vi.advanceTimersByTime(60000); show(false); expect(send).not.toHaveBeenCalled(); meter.dispose();
});
it('ölçüm kapalıyken site, kart, bağlam kaybı ve sayaçlar da sessiz', () => {
  const { start, send, show } = page({ globalPrivacyControl: true });
  const meter = start(); meter.count('staff-fire'); meter.frame(0.4,0.9); show(false); show(true);
  vi.advanceTimersByTime(30000); expect(send).not.toHaveBeenCalled();
});
it('bağlam kaybı, büyü sayıları, ayar adı ve gizli aralıkta sıfırlama', () => {
  const { show, bodies } = page(), canvas = new EventTarget();
  const meter = createMeter({ gl: { canvas } as never, mod: 'duello', dil: 'en', kalite: 'mid', screen: () => 'duel-room' });
  meter.count('staff-fire'); meter.count('staff-fire'); meter.count('özel');
  canvas.dispatchEvent(new Event('webglcontextlost')); show(false); meter.count('staff-fire');
  show(true); vi.advanceTimersByTime(30000);
  expect(bodies()[0].olaylar).toEqual(expect.arrayContaining([
    { tur: 'sayac', deger: { 'staff-fire': 2, baglam: 1 } },{ tur: 'ayrilis', ekran: 'duel-room' },
  ]));
  expect(JSON.stringify(bodies()[1])).not.toContain('staff-fire');
});

it('gerçek saatle kare yolunun ortalaması 0,02 ms altında kalır', async () => {
  const { performance: clock } = await import('node:perf_hooks');
  const { watchGame } = await import('./game'), { painted } = await import('../bildir/frame');
  const { createEvents } = await import('../core/events');
  const { start, send } = page(), meter = start(), n = 180000, canvas = {} as HTMLCanvasElement;
  const frame = watchGame({
    game: { input: {}, ctx: { renderer: { domElement: canvas }, events: createEvents(), terrain: { regionAt: () => 'goldenfield' } } },
    model: { screen: 'play', settings: {}, objective: { quest: 'herbs' } }, player: { position: { x: 0,z: 3 } },
    flow: { journey: { state: { step: {} } } },
  } as never,meter);
  const begin = clock.now();
  for (let i=1;i<=n;i++) {
    painted(canvas); frame(i%90 ? 1/60 : 0.26,0.9);
    if (i%1800===0) vi.advanceTimersByTime(30000);
  }
  const ms = (clock.now()-begin)/n;
  console.info('Ölçüm ms/kare',ms);
  expect(ms).toBeGreaterThan(0); expect(ms).toBeLessThan(0.02); expect(send).toHaveBeenCalledTimes(100);
  for (const [,init] of send.mock.calls) expect(new TextEncoder().encode(String(init.body)).length).toBeLessThan(4096);
});

it('oyun kancaları gerçek kareyi, ilk girdiyi, oynanan görevi, ölümü ve koruyucuyu sayar', async () => {
  const { watchGame } = await import('./game');
  const { painted } = await import('../bildir/frame');
  const { createEvents } = await import('../core/events');
  const { ActionState } = await import('../core/actions');
  const { start, show, bodies } = page(), meter = start(), events = createEvents(), input = new ActionState();
  const canvas = {} as HTMLCanvasElement, player = { position: { x: -1, z: 97 } };
  const model = { screen: 'play', objective: { quest: 'herbs' }, guardian: { hp: 0.31 }, settings: { music: 0.3, quality: 'high' }, mastery: { ranks: [1,2,3,4] } };
  const app = { model, player, game: { input, ctx: { events, renderer: { domElement: canvas }, terrain: { regionAt: () => 'ashcrown' } } },
    flow: { journey: { state: { step: { herbs: 1 } } } } };
  const frame = watchGame(app as never,meter);
  input.set('keys','jump',true);
  events.emit('guardian:start',{ kind: 'stone-sentinel' });
  events.emit('spell:cast',{ id: 'staff-wind-1' } as never);
  frame(0.08,0.8); painted(canvas); frame(0.08,0.8);
  model.settings.music = 0.5; meter.setEnabled(true,model.settings);
  model.screen = 'pause'; painted(canvas); frame(0.2,1);
  events.emit('combat:hit',{ target: player, damage: { source: 'enemy', element: 'wind' } } as never);
  events.emit('combat:death',{ target: player } as never);
  events.emit('guardian:end',{ kind: 'stone-sentinel', won: false });
  show(false);
  expect(bodies()[0].olaylar).toEqual(expect.arrayContaining([
    { tur: 'hamle' }, { tur: 'gorev', adim: 'herbs.1', ms: 160 },
    { tur: 'sayac', deger: { 'staff-wind-1': 1, 'ayar.music': 1, 'girdi.keys': 1 } },
    { tur: 'olum', bolge: 'ashcrown', x: -1, z: 3, neden: 'wind' },
    { tur: 'boss', kim: 'stone-sentinel', sure: 0, sonuc: 'oldu', can: 31 },
    { tur: 'ustalik', element: 'wind', basamak: 3 },
    { tur: 'takilma', bolge: 'ashcrown', yuz: 2, uzun: 0 },
  ]));
});

it('görüntü kalitesi değişince iki ayrı dağılım çıkar, doğrulanmamış kalite oyunu kesmez', () => {
  const { start, show, bodies } = page(), meter = start();
  meter.frame(1/60); meter.quality('mid'); meter.frame(1/30,0.7);
  meter.quality('bozuk' as never); meter.frame(1/30,0.7);
  show(false);
  expect(bodies()[0].olaylar).toEqual(expect.arrayContaining([
    { tur: 'performans', kart: 'diger', kalite: 'high', p50: 60, p5: 60, kare: 1, uyarlanan: 0 },
    { tur: 'performans', kart: 'diger', kalite: 'mid', p50: 30, p5: 30, kare: 2, uyarlanan: 2 },
  ]));
});
it('birinci hamle yoğun olaylar arasında kaybolmaz', () => {
  const { start, show, bodies } = page(), meter = start();
  meter.measure('hazir',{ menu: 10, sahne: 20 });
  meter.measure('hamle',{});
  for (let i=0;i<32;i++) meter.measure('film',{ film: 'acilis', sonuc: 'atladi' });
  show(false);
  expect(bodies()[0].olaylar).toContainEqual({ tur: 'hamle' });
});
