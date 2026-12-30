import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import { App } from './app';
import { keepBeat } from './app/beat';
import type { Quality } from './contracts';
import { browserStorage, createSave } from './core/save';
import { suggestQuality } from './render';
import { useVersions } from './surum';
import type { Settings } from './ui';

const PIXEL_RATIO: Record<Quality, number> = { low: 1.25, mid: 1.5, high: 1.75, ultra: 1.75 };
/** Telefon serin kalsın, kare süresi dalgalanmasın. */
const PHONE_FPS = 30;

async function start(host: HTMLElement): Promise<void> {
  useVersions();
  const chosen = new URLSearchParams(location.search).get('q') as Quality | null, save = createSave(browserStorage()), phone = matchMedia('(pointer: coarse)').matches;

  // Kenar yumuşatma resmin kendi işidir; ekran tuvali yalnız sonucu taşır.
  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }), scene = new Scene(), camera = new PerspectiveCamera(50, 1, 0.1, 4000);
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

  // Düello kendi küçük arenasını kurar, hikâyenin dünyası hiç inmez; birlikte dövüş o dünyada, hikâyesiz oynanır.
  const asked = new URLSearchParams(location.search), Kind = asked.has('duello') ? (await import('./duel/app')).DuelApp : asked.has('birlikte') ? (await import('./birlikte/app')).CoopApp : App;
  let app!: Awaited<ReturnType<typeof Kind.open>>, ready = false;
  const frame = (seconds: number): void => {
    if (!ready) { app.ui.update(seconds); return; }
    app.advance(seconds);
    app.render();
  };
  app = await Kind.open({
    renderer, scene, camera, host, save, quality, devices: true, films: true, lang: navigator.language.startsWith('tr') ? 'tr' : 'en',
    onQuality: (q) => { quality = q; resize(); },
  }, (opened: typeof app) => { app = opened; keepBeat(renderer, frame); });
  Object.assign(app.stage.painter.pace, { adaptive: true, cap: phone ? PHONE_FPS : 0 });
  ready = true;
  canvas.classList.add('hazir');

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
