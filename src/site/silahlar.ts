/** Silah bölümü: tür, hâl ve element seçimi. Silahlar kâğıdın üstünde durur, ışık imleci izler; her vuruş oyundan bir çekimdir. */
import { Reel, film, type Projector } from './film';
import { ARMS, FORMS, STRIKES, WORDS, say, type Arm, type Element4 } from './metin';
import sizes from './silah.json';

type Tier = 0 | 1 | 2 | 3;
const ELEMENTS: readonly Element4[] = ['ates', 'buz', 'ruzgar', 'simsek'], TIERS: readonly Tier[] = [0, 1, 2, 3];
/** Seçili ve bekleyen silahın sahneye göre boyu; aradaki boşluk (sahne yüksekliğine göre). */
const BIG = 0.96, REST = 0.34, GAP = 0.045;
const TARGET = 45; // Dönüşümdeki piksel yuvarlamasından sonra en az 44.

/** Görsel ince olsa da her silahın kendine ait, örtüşmeyen bir dokunma alanı vardır. */
export function slots(widths: number[], wide: number, gap: number): number[] {
  const room = Math.max(0, wide - gap * (widths.length - 1) - TARGET * widths.length);
  const excess = widths.map((width) => Math.max(0, width - TARGET));
  const total = excess.reduce((sum, w) => sum + w, 0);
  const scale = total > room ? room / total : 1;
  return excess.map((w) => TARGET + w * scale);
}

export class Weapons {
  private arm: Arm = 'kilic'; private tier: Tier = 2; private element: Element4 = 'ates'; private readonly reel: Reel; private readonly stage: HTMLElement; private readonly rows: Record<Arm, HTMLButtonElement[]>;
  private wide = 0; private high = 0;
  constructor(private readonly root: HTMLElement, projector: Projector) {
    this.stage = root.querySelector('.dizi')!; this.reel = new Reel(root.querySelector('.kasa')!, projector);
    new IntersectionObserver((entries, observer) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      this.stage.classList.add('goruldu');
      observer.disconnect();
    }).observe(this.stage);
    const row = (arm: Arm): HTMLButtonElement[] => TIERS.map((i) => {
      const b = document.createElement('button'), img = new Image(), light = document.createElement('i'), name = document.createElement('span'), file = `${film('silah/')}${arm}-${i + 1}.avif`; img.alt = ''; img.loading = 'lazy'; img.onload = () => light.style.setProperty('--silah', `url(${img.src})`); img.src = file; b.dataset.tur = arm; b.append(img, light, name); b.onclick = () => this.pick(arm, i); this.stage.append(b); return b;
    });
    this.rows = { kilic: row('kilic'), asa: row('asa'), yay: row('yay') };
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-silah]')) b.onclick = () => this.pick(b.dataset.silah as Arm, this.tier);
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-element]')) b.onclick = () => { this.element = b.dataset.element as Element4; this.mark(true); };
    this.stage.addEventListener('pointermove', (e) => { const b = this.rows[this.arm][this.tier]!, r = b.getBoundingClientRect(); b.style.setProperty('--x', `${((e.clientX - r.left) / r.width) * 100}%`); b.style.setProperty('--y', `${((e.clientY - r.top) / r.height) * 100}%`); }, { passive: true });
    new ResizeObserver(([entry]) => {
      this.wide = entry!.contentRect.width; this.high = entry!.contentRect.height;
      requestAnimationFrame(() => this.place());
    }).observe(this.stage);
    this.mark(false);
  }
  step(by: number): void { this.pick(this.arm, Math.min(3, Math.max(0, this.tier + by)) as Tier); }
  private pick(arm: Arm, tier: Tier): void { this.arm = arm; this.tier = tier; this.mark(true); }
  /** Dört hâl yan yana ortalanır; dar sahnede hepsi birlikte küçülür. */
  private place(): void {
    const { wide, high } = this; if (!high || !wide) return;
    const gap = Math.min(GAP * high, Math.max(0, (wide - TARGET * TIERS.length) / (TIERS.length - 1)));
    for (const arm of ARMS) {
      const tall = TIERS.map((i) => (i === this.tier ? BIG : REST) * high);
      const widths = slots(tall.map((h, i) => h * sizes[`${arm}-${(i + 1) as 1 | 2 | 3 | 4}`]), wide, gap);
      let x = (wide - widths.reduce((a, b) => a + b) - gap * (TIERS.length - 1)) / 2;
      this.rows[arm].forEach((b, i) => {
        const height = BIG * high, scale = Math.max(TARGET, tall[i]!) / height, width = widths[i]! / scale;
        b.style.setProperty('--s', String(scale));
        b.style.width = `${width}px`; b.style.height = `${height}px`;
        b.style.transform = `translate(${x + (widths[i]! - width) / 2}px, ${(high - height) / 2}px) scale(${scale})`;
        x += widths[i]! + gap;
      });
    }
  }
  mark(moved: boolean): void {
    const { arm, tier, element, root } = this; root.dataset.element = element; this.stage.setAttribute('aria-label', say(WORDS.tiers)); root.querySelector('.tur')!.setAttribute('aria-label', say(WORDS.arms)); root.querySelector('.element')!.setAttribute('aria-label', say(WORDS.elements));
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-silah]')) b.setAttribute('aria-pressed', String(b.dataset.silah === arm)); for (const b of root.querySelectorAll<HTMLButtonElement>('[data-element]')) b.setAttribute('aria-pressed', String(b.dataset.element === element));
    for (const a of ARMS) this.rows[a].forEach((b, i) => { const name = say(FORMS[a][i]!.name); b.classList.toggle('sahnede', a === arm); b.setAttribute('aria-pressed', String(i === tier)); b.setAttribute('aria-label', name); b.querySelector('span')!.textContent = name; }); this.place();
    const { name, line } = FORMS[arm][tier]!, words = root.querySelector<HTMLElement>('.hal')!, title = words.querySelector('h3')!, fresh = title.textContent !== say(name); title.textContent = say(name); words.querySelector('p')!.textContent = say(line); if (fresh && moved) { words.classList.remove('gel'); void words.offsetWidth; words.classList.add('gel'); }
    root.querySelector('.buyuadi')!.textContent = say(STRIKES[arm][element]);
    const near = <T>(list: readonly T[], one: T): T => list[(list.indexOf(one) + 1) % list.length]!; this.reel.show(`klip/${arm}-${element}`, moved, [`klip/${arm}-${near(ELEMENTS, element)}`, `klip/${near(ARMS, arm)}-${element}`]);
  }
}
