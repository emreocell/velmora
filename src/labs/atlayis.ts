/** İlk menü geçişi. Kare aralığını ve ana iş parçacığındaki uzun görevleri ayrı ölçer. */
import type { Lab } from '../contracts';

const SETTLE_MS = 2500, WATCH_MS = 3000, LONG_MS = 50;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

const lab: Lab = {
  duration: 1,
  async start({ query }) {
    const view = document.createElement('iframe');
    view.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
    const loaded = new Promise<void>((done) => { view.onload = () => done(); });
    view.src = import.meta.env.BASE_URL + '?dil=tr';
    document.body.append(view);
    await loaded;
    const page = view.contentDocument!;
    await page.fonts.ready;
    await sleep(SETTLE_MS);

    const tasks: number[] = [];
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) tasks.push(entry.duration);
    });
    observer.observe({ entryTypes: ['longtask'] });
    let last = await new Promise<number>((done) => requestAnimationFrame(done));
    const start = last;
    let count = 0, peak = 0, slow = 0;
    const tick = (now: number): void => {
      const gap = now - last;
      peak = Math.max(peak, gap);
      if (gap >= LONG_MS) slow++;
      last = now;
      count++;
      id = requestAnimationFrame(tick);
    };
    let id = requestAnimationFrame(tick);
    page.querySelector<HTMLAnchorElement>('#menu a[href="#bosslar"]')!.click();
    await sleep(WATCH_MS);
    cancelAnimationFrame(id);
    for (const entry of observer.takeRecords()) tasks.push(entry.duration);
    observer.disconnect();

    const boss = page.getElementById('bosslar')!;
    const { top, bottom } = boss.getBoundingClientRect();
    if (top >= innerHeight || bottom <= 0) throw new Error('Menü boss bölümüne ulaşmadı');
    const video = boss.querySelector('video');
    if (!page.documentElement.classList.contains('durgun') && (!video || video.paused || !video.currentTime)) throw new Error('Boss videosu başlamadı');
    const rack = page.querySelector<HTMLElement>('.silahlar .dizi')!;
    if (rack.getBoundingClientRect().top > innerHeight && getComputedStyle(rack).opacity !== '0') {
      throw new Error('Ekran dışındaki silahlar bosslarla birlikte çizildi');
    }
    console.warn(JSON.stringify({ peak, slow, mean: (last - start) / count, tasks, playing: video?.currentTime }));
    if (tasks.length) throw new Error(`Boss geçişinde uzun görev (ms) ${tasks.join(', ')}`);
    if (query.has('devam')) {
      page.getElementById('silahlar')!.scrollIntoView({ behavior: 'instant' });
      await sleep(SETTLE_MS);
      if (getComputedStyle(rack).opacity !== '1') throw new Error('Silahlar ekranda gizli kaldı');
    }
    return { update() {}, reset() {} };
  },
};
export default lab;
