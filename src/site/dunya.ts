/** Altı bölge, oyunun kendi manzaralarıyla: gelinen panel açılır. Dar ekranda kendi doğal hızıyla kayan bir sıradır. */
type Place = 'altinova' | 'ruzgar' | 'kok' | 'ayaz' | 'ayna' | 'kul';
const NARROW = matchMedia('(max-aspect-ratio: 1/1), (max-width: 640px)');
/** Resmin panelde tutulan yeri (%) ve oyundaki müziği. */
const PLACES: Record<Place, { focus: number; music: string }> = { altinova: { focus: 58, music: 'goldenfield' }, ruzgar: { focus: 42, music: 'windteeth' }, kok: { focus: 46, music: 'rootlibrary' }, ayaz: { focus: 24, music: 'froststrait' }, ayna: { focus: 40, music: 'mirrorcove' }, kul: { focus: 62, music: 'ashcrown' } };

export class World {
  private at: Place = 'altinova'; private readonly panels: HTMLElement[];
  constructor(root: HTMLElement, private readonly sang: () => void) {
    this.panels = [...root.querySelectorAll<HTMLElement>('article')];
    for (const p of this.panels) { const id = p.dataset.yer as Place, b = p.querySelector('button')!; p.style.setProperty('--odak', `${PLACES[id].focus}%`); b.onclick = () => this.show(id); b.onfocus = () => { if (b.matches(':focus-visible')) this.show(id); }; p.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !NARROW.matches) this.show(id); }); }
    this.open();
  }
  get music(): string { return PLACES[this.at].music; }
  step(by: number): void { const k = this.panels.findIndex((p) => p.dataset.yer === this.at) + by; this.show(this.panels[Math.min(this.panels.length - 1, Math.max(0, k))]!.dataset.yer as Place); }
  private show(id: Place): void { if (id === this.at) return; this.at = id; this.open(); this.sang(); }
  private open(): void { for (const p of this.panels) { const mine = p.dataset.yer === this.at; p.classList.toggle('acik', mine); p.querySelector('button')!.setAttribute('aria-expanded', String(mine)); } }
}
