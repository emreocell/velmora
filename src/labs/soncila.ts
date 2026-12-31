/** Dört gerçek sayfa yan yana. --size 2380x1024, ör. --query "go=bosslar&dil=en".
 * Hedefin veya metnin kesildiği genişliği çekim hatasına ekler. */
import type { Lab } from '../contracts';

const SCREENS = [[360, 800], [390, 844], [768, 1024], [844, 390]] as const;
const TARGET = 44, GAP = 4, ROUNDING = 0.5, SETTLE_MS = 900;

function inspect(page: Document, width: number): void {
  const errors: string[] = [];
  if (page.documentElement.scrollWidth > width) errors.push('sayfa taşıyor');
  for (const el of page.querySelectorAll<HTMLElement>('a,button,input,h1,h2,h3,p,dd,b,span')) {
    const r = el.getBoundingClientRect();
    if (!r.width || getComputedStyle(el).visibility === 'hidden' || el.closest('.atla')) continue;
    const small = el.matches('a,button,input') && Math.min(r.width, r.height) < TARGET;
    // Dünya, kendi içinde yana kayabilen bir şerittir.
    const cut = !el.closest('.paneller') && (r.left < -ROUNDING || r.right > width + ROUNDING);
    if (small || cut) errors.push(`${el.id || el.className || el.textContent} x=${r.x} ${r.width}×${r.height}`);
  }
  if (errors.length) throw new Error(`${width}px · ${errors.join(', ')}`);
}

const lab: Lab = {
  duration: 1,
  async start({ query }) {
    const path = query.get('path') ?? '', lang = query.get('dil') === 'en' ? 'en' : 'tr';
    if (!/^(?:[a-z]*|404\.html)$/.test(path)) throw new Error('Bilinmeyen sayfa');
    let x = 0;
    for (const [width, height] of SCREENS) {
      const view = document.createElement('iframe');
      view.style.cssText = `position:fixed;top:0;border:0;left:${x}px;width:${width}px;height:${height}px`;
      x += width + GAP;
      const loaded = new Promise<void>((done) => { view.onload = () => done(); });
      view.src = `${import.meta.env.BASE_URL}${path}?dil=${lang}`;
      document.body.append(view);
      await loaded;
      const page = view.contentDocument!;
      if (!page.documentElement.classList.contains('durgun')) page.getElementById('dur')?.click();
      await page.fonts.ready;
      page.getElementById(query.get('go') ?? 'bosslar')?.scrollIntoView({ behavior: 'instant' });
      await new Promise((done) => setTimeout(done, SETTLE_MS));
      inspect(page, width);
    }
    return { update() {}, reset() {} };
  },
};
export default lab;
