/** Boss seçim sahnesi: portre, ok tuşu ya da el hareketi çizimi değiştirir; yenisi ışığının yerinden açılır, sonra canlanır. "Dövüşü izle" oyundaki kapışmayı aynı yerde oynatır. */
import { drawing, feed, type Projector } from './film';
import { WORDS, say } from './metin';

export type Boss = 'nobetci' | 'turna' | 'kok' | 'geyik' | 'ejder';
export const BOSSES: readonly Boss[] = ['nobetci', 'turna', 'kok', 'geyik', 'ejder'];
/** `lamp`: çizimdeki ışığın yeri (%). `focus`: dar ekranda dövüş çekiminin ortalanan yeri (%). */
const LOOKS: Record<Boss, { lamp: string; focus: number; music: string }> = {
  nobetci: { lamp: '64% 34%', focus: 53, music: 'stone_sentinel' }, turna: { lamp: '62% 44%', focus: 50, music: 'cliff_crane' }, kok: { lamp: '66% 56%', focus: 42, music: 'root_mother' }, geyik: { lamp: '49% 42%', focus: 44, music: 'frost_stag' }, ejder: { lamp: '62% 34%', focus: 46, music: 'last_guardian' },
};
/** Yatay el hareketi bu kadar pikselden sonra sayılır. Yeni çizim oturunca canlanır, ms. */
const SWIPE = 44, SETTLE = 950, SIZES = '(max-aspect-ratio: 1/1) 130vw, 100vw';

export class Bosses {
  at: Boss = 'nobetci'; private fight: HTMLVideoElement | null = null; private loop: HTMLVideoElement | null = null; private timer = 0; private readonly button: HTMLButtonElement; private readonly picks: HTMLButtonElement[]; private readonly pages: HTMLElement[]; private readonly zone: HTMLElement;
  constructor(private readonly root: HTMLElement, private readonly projector: Projector, private readonly calm: () => boolean, private readonly sang: () => void) {
    this.zone = root.querySelector('.zemin')!; this.button = root.querySelector('#dovus')!; this.picks = [...root.querySelectorAll<HTMLButtonElement>('.sira button')]; this.pages = [...root.querySelectorAll<HTMLElement>('article')];
    this.picks.forEach((b) => { b.onclick = () => this.show(b.dataset.boss as Boss); }); this.button.onclick = () => { if (this.fight) this.rest(); else this.watch(); };
    let from: [number, number] | null = null; root.addEventListener('pointerdown', (e) => { from = e.pointerType === 'mouse' ? null : [e.clientX, e.clientY]; }); root.addEventListener('pointerup', (e) => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; from = null; if (Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(y) * 1.4) this.step(x < 0 ? 1 : -1); });
    const first = this.zone.querySelector<HTMLImageElement>('img')!;
    const ready = first.decode().catch(() => undefined);
    new IntersectionObserver(([entry], me) => {
      if (!entry?.isIntersecting) return;
      me.disconnect();
      void ready.then(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (first.isConnected && this.at === BOSSES[0] && !this.loop) this.liven();
      })));
    }).observe(root);
    this.mark();
  }
  get music(): string { return LOOKS[this.at].music; }
  step(by: number): void { this.show(BOSSES[(BOSSES.indexOf(this.at) + by + BOSSES.length) % BOSSES.length]!); }
  show(id: Boss): void {
    if (this.fight) this.rest(); if (id === this.at) return; this.at = id; for (const p of this.pages) { const mine = p.dataset.boss === id; p.hidden = !mine; p.classList.toggle('gel', mine); } this.sang(); this.mark(); void this.open(id);
  }
  private async open(id: Boss): Promise<void> {
    const box = document.createElement('div'), img = drawing(new Image(), `anime/boss-${id}`, SIZES); box.className = 'sahne'; box.style.setProperty('--isik', LOOKS[id].lamp); box.append(img); await img.decode().catch(() => undefined); if (id !== this.at) return;
    const old = [...this.zone.querySelectorAll('.sahne')]; this.zone.append(box); requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('gel'))); clearTimeout(this.timer);
    this.timer = window.setTimeout(() => { if (this.loop) this.projector.remove(this.loop); this.loop = null; for (const o of this.zone.querySelectorAll('.sahne')) if (o !== box && old.includes(o)) o.remove(); this.liven(); }, this.calm() ? 0 : SETTLE);
  }
  /** Çizimin üstüne canlısını koyar, komşu çizimleri sıraya alır. */
  private liven(): void {
    const id = this.at, box = this.zone.querySelector('.sahne:last-of-type')!, video = this.loop = document.createElement('video'); video.muted = true; video.loop = true; video.playsInline = true; video.addEventListener('playing', () => video.classList.add('dolu'), { once: true }); feed(video, `anime/boss-${id}`); box.append(video); this.projector.add(video);
  }
  private watch(): void {
    const id = this.at, video = this.fight = document.createElement('video'); video.className = 'cekim'; video.muted = true; video.playsInline = true; video.style.objectPosition = `${LOOKS[id].focus}% 50%`; video.onended = () => this.rest(); video.addEventListener('playing', () => { video.classList.add('dolu'); this.root.classList.add('dovus'); }, { once: true });
    feed(video, `klip/boss-${id}`, () => { if (this.fight === video) this.rest(); }); this.zone.append(video); this.projector.add(video); this.projector.want(video, true); this.mark();
  }
  private rest(): void { const video = this.fight; if (!video) return; this.fight = null; this.root.classList.remove('dovus'); video.classList.remove('dolu'); setTimeout(() => { this.projector.remove(video); video.remove(); }, this.calm() ? 0 : SETTLE / 2); this.mark(); }
  mark(): void {
    this.root.dataset.boss = this.at; this.button.textContent = say(this.fight ? WORDS.back : WORDS.fight); this.root.querySelector('.sira')!.setAttribute('aria-label', say(WORDS.bosses));
    for (const b of this.picks) { b.setAttribute('aria-pressed', String(b.dataset.boss === this.at)); b.setAttribute('aria-label', this.pages.find((p) => p.dataset.boss === b.dataset.boss)!.querySelector('h3')!.textContent!); }
  }
}
