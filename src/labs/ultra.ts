/** Aynı oyun, sabit bakışlar ve tur. seviye=high|ultra, yer=tarla|koy|dag|orman, gecis=1. */
import type { App } from '../app';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { GpuTimer } from '../render/gpuTimer';
import game from './oyun';
import landscape, { type View } from './siteDiyar';

const VIEWS: Record<string, View> = {
  tarla: { region: 'goldenfield', eye: [3, 661, 1.5], look: [56, 522, 7], fov: 48, hour: 17.6 },
  koy: { region: 'goldenfield', eye: [-12, 639, 3.5], look: [4, 530, 6], fov: 45, hour: 17.6 },
  dag: { region: 'windteeth', eye: [-701, 100, 30], look: [-794, 142, 4], fov: 55, hour: 17 },
  orman: { region: 'rootlibrary', eye: [-428, -570, 7], look: [-492, -632, 13], fov: 56, hour: 16.5 },
};
const WARM = 40, FRAMES = 150, SPLIT = 8;
const SLOW_MS = 100;
const frame = (): Promise<number> => new Promise(requestAnimationFrame);
function chooseUltra(): void {
  document.querySelector<HTMLButtonElement>('[data-key="section-look"]')!.click();
  document.querySelector<HTMLButtonElement>('[data-key="quality-ultra"]')!.click();
}
const lab: Lab = {
  duration: game.duration,
  async start(host) {
    const { ctx, query } = host, { renderer } = ctx;
    const win = window as unknown as { __oyun: App; __diyar(v: View): Promise<void> };
    if (query.get('seviye') === 'ultra') Object.assign(ctx, { quality: 'ultra' });
    if (query.has('duello')) {
      query.set('ekran', 'ayar');
      const duel = await (await import('./duelloekran')).default.start(host);
      chooseUltra();
      return duel;
    }
    const view = VIEWS[query.get('yer') ?? ''];
    if (view || query.get('yer') === 'pafta') {
      const still = await landscape.start(host);
      for (const el of document.querySelectorAll<HTMLElement>('#app > :not(canvas), body > :not(#app)')) el.style.display = 'none';
      if (view) { await win.__diyar(view); return still; }
      // seek eşzamanlı. Her bakış için dünya hazır olduğunda çizilen kareyi sakla.
      const frames: HTMLCanvasElement[] = [];
      for (const v of Object.values(VIEWS)) {
        await win.__diyar(v);
        const copy = document.createElement('canvas');
        copy.width = renderer.domElement.width; copy.height = renderer.domElement.height;
        copy.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
        frames.push(copy);
      }
      let index = 0;
      renderer.domElement.replaceWith(frames[0]!);
      return {
        reset() { frames[index]!.replaceWith(frames[0]!); index = 0; },
        update(_dt: number, time: number) {
          const next = Math.min(frames.length - 1, Math.max(0, Math.floor(time + STEP / 2)));
          if (next !== index) { frames[index]!.replaceWith(frames[next]!); index = next; }
        },
        render() {},
      };
    }
    query.set('an', 'tur');
    const run = await game.start(host), app = win.__oyun;
    if (query.has('ayar')) {
      app.ui.go('settings');
      chooseUltra();
      return { update: (dt: number) => app.advance(dt), render: () => app.render(), reset() {} };
    }
    let time = 0;
    const draw = (): void => { time += STEP; run.update(STEP, time); app.render(); };
    if (query.has('gecis')) {
      const gl = renderer.getContext(), px = new Uint8Array(4);
      for (const quality of ['high', 'ultra', 'high'] as const) {
        let peak = 0, change = 0;
        for (let i = 0; i < WARM; i++) {
          await frame();
          const from = performance.now();
          if (!i) { app.model.settings.quality = quality; app.model.actions.settings(app.model.settings); change = performance.now() - from; }
          const update = performance.now();
          time += STEP; run.update(STEP, time);
          const render = performance.now();
          app.render();
          const sync = performance.now();
          gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const end = performance.now(), total = end - from;
          if (total > SLOW_MS) console.warn('uzun', quality, i, 'güncelle', (render - update).toFixed(1), 'çiz', (sync - render).toFixed(1), 'bekle', (end - sync).toFixed(1), 'toplam', total.toFixed(1));
          peak = Math.max(peak, total);
        }
        console.warn('geçiş', app.game.ctx.quality, 'ayar', change.toFixed(1), 'kare', peak.toFixed(1), JSON.stringify(renderer.info.memory));
      }
      return run;
    }
    if (!query.has('profil')) return run;
    const timer = new GpuTimer(renderer, ctx.scene), cpu = new Float32Array(FRAMES);
    for (let i = 0; i < WARM; i++) { await frame(); draw(); }
    const times = new Float32Array(FRAMES);
    let prev = await frame();
    for (let i = 0; i < FRAMES; i++) {
      const now = await frame(); times[i] = now - prev; prev = now;
      timer.begin(false);
      const from = performance.now(); draw(); cpu[i] = performance.now() - from;
      timer.end();
    }
    while (timer.poll()) await frame();
    const samples = timer.take().samples.sort((a, b) => a - b);
    console.warn('tur', ctx.quality, samples.length, 'GPU', samples[samples.length >> 1], 'p95', samples[Math.floor(samples.length * 0.95)], 'CPU', cpu.sort()[FRAMES >> 1], 'kare', times.sort()[FRAMES >> 1]);
    timer.tag();
    for (let i = 0; i < SPLIT; i++) { await frame(); timer.begin(true); draw(); timer.end(); }
    while (timer.poll()) await frame();
    console.warn('geçişler', timer.take().rows.slice(0, 24).map((r) => r.label + ' ' + r.ms.toFixed(2)).join(', '));
    timer.dispose();
    return run;
  },
};
export default lab;
