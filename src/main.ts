import { gameMode, watchGame } from './olcum/game';
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { App } from './app';
import { keepBeat } from './app/beat';
import type { CoopApp } from './birlikte/app';
import type { Quality } from './contracts';
import { browserStorage, createSave } from './core/save';
import { createMeter } from './olcum';
import { SCREENS } from './olcum/schema';
import { raiseCurtain } from './perde';
import type { DuelApp } from './duel/app';
import type { WeeklyApp } from './hafta/app';
import { suggestQuality } from './render';
import { useVersions } from './surum';
import type { TeamApp } from './takim/app';
import type { Settings } from './ui';

const PIXEL_RATIO: Record<Quality, number> = { low: 1.25, mid: 1.5, high: 1.75, ultra: 1.75 };
/** Telefon serin kalsın, kare süresi dalgalanmasın. */
const PHONE_FPS = 30;

/** Düello kendi küçük arenasını kurar, hikâyenin kodu ve dünyası hiç inmez; birlikte dövüş o dünyada, hikâyesiz oynanır. */
async function pick(asked: URLSearchParams): Promise<typeof App | typeof DuelApp | typeof CoopApp | typeof WeeklyApp | typeof TeamApp> {
  if (asked.has('hafta')) return (await import('./hafta/app')).WeeklyApp;
  if (asked.has('duello')) return (await import('./duel/app')).DuelApp;
  if (asked.has('takim')) return (await import('./takim/app')).TeamApp;
  return asked.has('birlikte') ? (await import('./birlikte/app')).CoopApp : (await import('./app')).App;
}

async function start(host: HTMLElement): Promise<void> {
  useVersions();
  const asked = new URLSearchParams(location.search), picked = pick(asked); // Kart ölçülürken kod iner.
  picked.catch(() => {});
  const chosen = asked.get('q') as Quality | null, save = createSave(browserStorage()), phone = matchMedia('(pointer: coarse)').matches;

  // Kenar yumuşatma resmin kendi işidir; ekran tuvali yalnız sonucu taşır.
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), scene = new Scene(), camera = new PerspectiveCamera(50, 1, 0.1, 4000);
  const drop = raiseCurtain((save.read<Settings>('ayarlar')?.reducedMotion ?? false) || matchMedia('(prefers-reduced-motion: reduce)').matches);
  const canvas = renderer.domElement;
  host.append(canvas);
  let quality = chosen ?? save.read<Settings>('ayarlar')?.quality ?? null;
  const resize = (): void => {
    const ratio = Math.min(devicePixelRatio, PIXEL_RATIO[quality ?? (phone ? 'mid' : 'high')]);
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
    canvas.style.width = `${innerWidth}px`; canvas.style.height = `${innerHeight}px`;
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  // Seçilmemişse kart ölçülür; sonraki yük dalgalanmasını `pace` çözünürlükle karşılar.
  if (!quality) { quality = (await suggestQuality(renderer, phone)).quality; resize(); }

  const Kind = await picked, code = Math.round(performance.now());
  let app!: Awaited<ReturnType<typeof Kind.open>>, ready = false, menu = 0;
  const lang = navigator.language.startsWith('tr') ? 'tr' : 'en', settled = save.read<Settings>('ayarlar');
  // Yalnız yayındaki sayfa ölçülür.
  const meter = import.meta.env.PROD ? createMeter({
    mod: asked.has('hafta') ? 'hafta' : asked.has('takim') ? 'takim' : asked.has('duello') ? 'duello' : asked.has('birlikte') ? 'birlikte' : 'hikaye', dil: settled?.lang ?? lang, kalite: quality, gl: renderer.getContext(),
    mode: () => gameMode(app), screen: () => SCREENS.find((s) => s === app?.model.screen) ?? 'title', enabled: settled?.stats !== false,
  }) : undefined;
  let observe: ReturnType<typeof watchGame>;
  const frame = (seconds: number): void => {
    if (!ready) { app.ui.update(seconds); return; }
    app.advance(seconds);
    app.render();
    observe(seconds,app.stage.painter.pace.scale);
  };
  app = await Kind.open({
    renderer, scene, camera, host, save, quality, devices: true, films: true, lang, meter,
    onQuality: (q) => { quality = q; meter?.quality(q); resize(); },
  }, (opened: typeof app) => { app = opened; menu = Math.round(performance.now()); keepBeat(renderer, frame); });
  Object.assign(app.stage.painter.pace, { adaptive: true, cap: phone ? PHONE_FPS : 0 });
  observe = watchGame(app,meter);
  ready = true;
  canvas.classList.add('hazir'); drop();
  meter?.measure('asama', { kod: code, menu: menu-code, sahne: Math.round(performance.now())-menu });
  meter?.measure('hazir', { menu, sahne: Math.round(performance.now()) });

  addEventListener('pagehide', () => app.store());
  // Telefon arkadaki sekmeyi sormadan kapatır.
  addEventListener('visibilitychange', () => { if (document.hidden) app.store(); });
  // Koşarken eli Ctrl'e değen sekmeyi kapatmak ister (Ctrl+W); tarayıcı bunu ancak böyle sordurur.
  let ctrl = false;
  for (const kind of ['keydown', 'keyup'] as const) addEventListener(kind, (e) => { ctrl = e.ctrlKey; });
  addEventListener('beforeunload', (e) => { if (ctrl && app.running) e.preventDefault(); });
}

start(document.getElementById('app')!).catch((e: unknown) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', '<p style="position:fixed;inset:0;display:grid;place-items:center;margin:0;color:#ffe2a3;font:18px Georgia,serif">WebGL2</p>');
});
