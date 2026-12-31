/** Takım oyununun gerçek uygulaması, betikle ve ağsız: oda bu sayfada, öteki koltuklar robot, benim kahramanımı da betik oynatır. Tohum sabittir.
 *  `&kisi=4|6`, `&tur=dovus|muhur`, `&arena=ova|avlu|halka`, `&ekran=giris|oda|sayim|dovus|menu|sonuc` (yoksa `dovus`), `&bas=8` dövüşün bu kadar sonrasından başlar, `&tohum=1`, `&dil=en`, `&dokun=1`, `&duzen=1` hazırlıkta oyun seçimi açık.
 *  `&dur=1` çekim başlayana dek zamanı tutar. `&olc=1` karenin işlemci süresini (ortalama, p95, en uzun; ms) başlığa ve konsola yazar. */
import type { PerspectiveCamera } from 'three';
import { breath } from '../app/warmup';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { createRng } from '../core/rng';
import { forgetful } from '../duel/open';
import { TeamApp } from '../takim/app';
import { Pilot } from '../takim/pilot';
import { readPlan, type Gear } from '../takim/protocol';

const ME: Gear = { weapon: 'staff', spare: 'bow', element: 'storm', outfit: 'gokcizer' };
/** Beklenen evre en çok bu kadar adımda gelir; ekranın oturması ve ölçünün yazılması arası, kare. */
const LIMIT = 60 * 60 * 6, SETTLE = 90, REPORT = 240;

const lab: Lab = {
  duration: 30,
  async start({ ctx, query }) {
    const want = query.get('ekran') ?? 'dovus', seed = Number(query.get('tohum') ?? 1), plan = readPlan({ people: Number(query.get('kisi') ?? 4), kind: query.get('tur') ?? 'dovus', arena: query.get('arena') ?? (query.get('tur') === 'muhur' ? 'halka' : 'ova'), robots: true });
    const kept = forgetful(); kept.write('kisi', { name: 'Ada', gear: ME, plan }); kept.write('ayarlar', { lang: query.get('dil') === 'en' ? 'en' : 'tr', quality: ctx.quality, music: 0, effects: 0, ambience: 0, mouse: 0.5, shake: true, reducedMotion: false });
    const rng = createRng(seed), app = await TeamApp.open({ renderer: ctx.renderer, scene: ctx.scene, camera: ctx.camera as PerspectiveCamera, host: document.querySelector<HTMLElement>('#app') ?? document.body, save: forgetful(), kept, seed, touch: query.has('dokun'), wire: { server: '', clock: () => 0, rng } });
    const { session, session: { client } } = app, bout = app.bout!, pilot = new Pilot({ game: app.game, player: app.player, bout }, rng.fork('ben')), costs: number[] = [];
    const frame = (dt: number): void => { pilot.step(dt); const from = performance.now(); app.advance(dt); costs.push(performance.now() - from); }, run = (n: number): void => { for (let i = 0; i < n; i++) frame(STEP); }, until = (done: () => boolean): void => { for (let i = 0; i < LIMIT && !done(); i++) frame(STEP); if (!done()) throw new Error(`beklenen ekran gelmedi: ${want}`); };
    if (want !== 'giris') {
      session.spar('Ada', plan, seed); until(() => client.inRoom && client.crew.length > 0); frame(STEP); while (app.moving) { frame(STEP); await breath(); } run(SETTLE);
      if (query.has('duzen')) document.querySelector<HTMLElement>('[data-key="rules"]')?.click();
      if (want !== 'oda') { client.wear(client.gear, true); until(() => client.view.phase === 'count'); if (want === 'sayim') run(SETTLE); else until(() => bout.fighting); }
      if (want === 'dovus' || want === 'menu') run(Math.round(Number(query.get('bas') ?? 6) / STEP)); if (want === 'menu') app.ui.go('pause');
      if (want === 'sonuc') { until(() => client.view.phase === 'done'); run(SETTLE * 3); }
    }
    run(1); costs.length = 0; const still = query.has('dur'); let done = 0;
    const report = (): void => { const sorted = costs.splice(0).sort((a, b) => a - b), at = (k: number): string => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * k))]!.toFixed(2), mean = sorted.reduce((a, b) => a + b, 0) / sorted.length; document.title = `cpu ${mean.toFixed(2)} p95 ${at(0.95)} en ${at(1)}`; console.info(document.title); };
    return { reset() { done = 0; }, update: (dt, time) => { if (!still || dt === STEP) for (; done < time - STEP / 2; done += STEP) frame(STEP); if (query.has('olc') && costs.length >= REPORT) report(); }, render: () => app.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
