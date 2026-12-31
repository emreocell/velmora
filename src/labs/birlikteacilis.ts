/** Ağsız gerçek kapı ve oda. &robot=1 ile yoldaş. shot --lab birlikteacilis --t 0 --query "tur=frost-stag" */
import type { PerspectiveCamera } from 'three';
import { CoopApp } from '../birlikte/app';
import { KINDS } from '../birlikte/protocol';
import { COOP } from '../birlikte/ui/front';
import type { Lab } from '../contracts';
import { createRng } from '../core/rng';
import { forgetful } from '../duel/open';

const ms = (n: number): number => Math.round(n * 10) / 10;
const lab: Lab = {
  duration: 0,
  async start({ ctx: { renderer, scene, camera, quality }, query }) {
    const kind = KINDS.find((k) => k === query.get('tur')) ?? KINDS[0], seed = Number(query.get('seed') ?? 1);
    const robot = query.get('robot') === '1';
    const host = document.getElementById('app')!, kept = forgetful(), gl = renderer.getContext();
    kept.write('kisi', { name: 'Ada', kind });
    const start = performance.now(), steps: { step: string; at: number; ms: number; programs: number; links: number }[] = [];
    let last = start, links = 0, longest = 0, frame = 0, previous = start;
    const link = gl.linkProgram;
    gl.linkProgram = (program) => { links++; link.call(gl, program); };
    const mark = (step: string): void => {
      const now = performance.now();
      steps.push({ step, at: ms(now - start), ms: ms(now - last), programs: renderer.info.programs?.length ?? 0, links });
      last = now;
    };
    const record = (entries: PerformanceEntry[]): void => {
      for (const e of entries) longest = Math.max(longest, Math.min(e.duration, e.startTime + e.duration - start));
    };
    const observer = PerformanceObserver.supportedEntryTypes.includes('longtask') ? new PerformanceObserver((list) => record(list.getEntries())) : null;
    observer?.observe({ type: 'longtask' });
    try {
      const app = await CoopApp.open({
        renderer, scene, camera: camera as PerspectiveCamera, quality, seed, host, save: forgetful(), kept, mark,
        wire: { server: '', rng: createRng(seed), peers: async () => ({ connect: () => () => {} }) },
      }, (opening) => {
        if (!opening.bout) throw Error('Kapıda çekirdek yok');
        opening.ui.update(0);
        const button = opening.ui.root.querySelector<HTMLButtonElement>(robot ? '[data-key="spar"]' : '[data-key="open"]');
        if (!button || button.disabled) throw Error('Kapı düğmesi kapalı');
        button.click();
        if (!opening.session.client.code) throw Error('Oda kodu yok');
        opening.ui.update(0);
        if (opening.model.screen !== COOP.room) throw Error('Oda açılmadı');
        if (!robot && !opening.ui.root.textContent?.includes(opening.session.client.code)) throw Error('Kod görünmüyor');
        mark('oda');
        previous = performance.now();
        const update = (now: number): void => {
          opening.ui.update(Math.max(0, now - previous) / 1000);
          previous = now; frame = requestAnimationFrame(update);
        };
        frame = requestAnimationFrame(update);
      });
      cancelAnimationFrame(frame);
      const setup = ms(performance.now() - start);
      if (robot && !app.bout?.mates.at(1).puppet.body) throw Error('Robotun gövdesi eksik');
      app.advance(0); app.render(); mark('oda çizimi');
      // Son görev de gözlemciye ulaşsın. GPU beklemesi ilk çizim aşamasındadır.
      await new Promise<void>((done) => setTimeout(done));
      if (observer) record(observer.takeRecords());
      const result = { kind, quality, robot, setup, longestTask: observer ? ms(longest) : null, steps };
      console.warn('Birlikte ms', JSON.stringify(result));
      Object.assign(window, { __birlikteacilis: result });
      return { update() {}, reset() {}, render: () => app.render() };
    } finally { observer?.disconnect(); cancelAnimationFrame(frame); gl.linkProgram = link; }
  },
};
export default lab;
