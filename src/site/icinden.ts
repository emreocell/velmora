/** Oyunun içinden: çekimler tek çerçevede yan yana dizili kâğıtlardır; düğme, ok tuşu ya da sürükleme sıradakini getirir. */
import { drawing, feed, type Projector } from './film';
import { SHOTS, WORDS, say } from './metin';
import type { Cinema } from './sinema';

/** Yayın sertliği (1/s²; sönüm salınımsız sınırdadır) ve oturmuş sayılan uzaklık. */
const STIFF = 95, REST = 0.0006, LONGEST = 0.032;
/** Sürükleme bu kadar pikselde başlar. Sahne eninin bu payını geçen ya da bu hızla (en/ms) savrulan kâğıt değişir; duran parmak savurmaz (ms). */
const GRIP = 7, HALF = 0.24, FLICK = 0.0005, IDLE = 90;
/** İki kâğıdın arası, piksel. */
const GAP = 22;

/** `i`. kâğıdın sahneye göre yeri, bir en biriminde: dizi halkadır, her kâğıt en yakın yanda durur. */
export function lane(i: number, at: number, count: number): number { const d = (((i - at) % count) + count) % count; return d >= count / 2 ? d - count : d; }
/** Bırakılan kâğıt nereye oturur: `moved` sıradakine doğru alınan yol, `speed` aynı yöndeki hız. Geri savurmak vazgeçmektir. */
export function landing(moved: number, speed: number): -1 | 0 | 1 {
  const way = moved > 0 ? 1 : -1; if (Math.abs(speed) > FLICK) return Math.sign(speed) === way ? way : 0; return Math.abs(moved) > HALF ? way : 0;
}
/** Bir adım yay; aynı `v` ile çağrılır. */
export function spring(x: number, v: number, to: number, dt: number): [number, number] { const pull = STIFF * (to - x) - 2 * Math.sqrt(STIFF) * v, speed = v + pull * dt; return [x + speed * dt, speed]; }

interface Sheet { box: HTMLDivElement; poster: HTMLImageElement; line: HTMLParagraphElement; video: HTMLVideoElement | null }

export class Shots {
  /** `at` kâğıt dizisinin o anki yeri, `to` oturacağı tam sayı; ikisi de halkayı turladıkça büyür. */
  private at = 0; private to = 0; private speed = 0; private last = 0; private running = false; private seen = false; private chosen = false; private grip: { id: number; x: number; y: number; from: number; far: boolean; v: number; px: number; t: number } | null = null;
  private readonly host: HTMLElement; private readonly sheets: Sheet[]; private readonly keys: HTMLButtonElement[]; private readonly bar: HTMLElement; private readonly count: HTMLElement; private readonly words: HTMLElement;
  constructor(private readonly root: HTMLElement, private readonly projector: Projector, private readonly cinema: Cinema, private readonly calm: () => boolean) {
    const one = <T extends HTMLElement>(q: string): T => root.querySelector<T>(q)!; this.host = one('.cerceve'); this.words = one('.sozler'); this.count = one('.kacinci'); this.bar = one('.sayfala i'); this.keys = [one<HTMLButtonElement>('.geri'), one<HTMLButtonElement>('.ileri')];
    this.sheets = SHOTS.map(() => { const box = document.createElement('div'), poster = new Image(), line = document.createElement('p'); box.className = 'yaprak'; poster.alt = ''; poster.draggable = false; box.append(poster); this.words.append(line); return { box, poster, line, video: null }; }); this.host.append(...this.sheets.map((s) => s.box));
    this.keys.forEach((b, i) => { b.onclick = () => this.step(i ? 1 : -1); }); one('.tam').onclick = () => this.watch();
    root.addEventListener('keydown', (e) => { const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!by || !this.seen || e.altKey || e.ctrlKey || e.metaKey) return; e.stopPropagation(); this.step(by); });
    this.drag();
    new IntersectionObserver((entries, me) => { if (!entries.some((e) => e.isIntersecting)) return; me.disconnect(); this.paint(this.index); }, { rootMargin: '70% 0px' }).observe(this.host);
    new IntersectionObserver((entries) => { this.seen = entries.at(-1)!.isIntersecting; if (!this.seen) return; this.stage(); this.paint(this.index + 1); this.paint(this.index - 1); this.run(); }).observe(this.host);
    this.label(); this.place();
  }
  private get index(): number { return this.wrap(this.to); }
  private wrap(i: number): number { return ((i % SHOTS.length) + SHOTS.length) % SHOTS.length; }
  /** Ziyaretçinin seçimi; bundan sonra dizi kendi kendine ilerlemez, çekim döner. */
  step(by: number): void { this.chosen = true; for (const { video } of this.sheets) if (video) video.loop = true; this.words.setAttribute('aria-live', 'polite'); this.go(by); }
  private go(by: number): void { this.to += by; this.label(); this.paint(this.index); if (this.calm()) { this.at = this.to; this.speed = 0; } this.run(); }
  private watch(): void { const { box, line, video } = this.sheets[this.index]!; if (this.at !== this.to) { this.at = this.to; this.speed = 0; this.place(); } void this.cinema.open({ from: box, title: () => line.textContent!, name: SHOTS[this.index]!.film, at: video?.currentTime ?? 0 }); }
  label(): void {
    this.sheets.forEach((s, i) => { s.line.textContent = say(SHOTS[i]!.line); s.line.classList.toggle('simdi', i === this.index); s.line.setAttribute('aria-hidden', String(i !== this.index)); });
    this.count.textContent = `${this.index + 1} / ${SHOTS.length}`; this.keys[0]!.setAttribute('aria-label', say(WORDS.shotBack)); this.keys[1]!.setAttribute('aria-label', say(WORDS.shotNext)); this.root.querySelector('.sayfala')!.setAttribute('aria-label', say(WORDS.shots));
  }
  /** Afişi ister; bir kez. */
  private paint(i: number): void { const k = this.wrap(i), { poster } = this.sheets[k]!; if (!poster.src) drawing(poster, SHOTS[k]!.film, ''); }
  /** Seçili çekim iner ve oynar; ekrandan çıkmış öbür çekim bırakılır. */
  private stage(): void {
    if (!this.seen || this.grip?.far || Math.abs(this.at - this.to) > 0.5) return; const mine = this.sheets[this.index]!;
    if (!mine.video) {
      const v = mine.video = document.createElement('video'); v.muted = true; v.playsInline = true; v.loop = this.chosen; v.setAttribute('aria-hidden', 'true'); v.addEventListener('playing', () => v.classList.add('dolu'), { once: true }); v.onended = () => this.ended(v);
      mine.box.append(v); feed(v, SHOTS[this.index]!.film); this.projector.add(v, this.host); if (this.chosen) this.projector.want(v, true); this.paint(this.index + 1); this.paint(this.index - 1);
    }
    if (this.at === this.to) for (const s of this.sheets) if (s !== mine && s.video) { this.projector.remove(s.video); s.video.remove(); s.video = null; }
  }
  private ended(video: HTMLVideoElement): void { if (video === this.sheets[this.index]!.video && !this.chosen && !this.grip?.far) this.go(1); }
  private place(): void { this.sheets.forEach(({ box }, i) => { const x = lane(i, this.at, SHOTS.length); box.style.visibility = Math.abs(x) < 1 ? 'visible' : 'hidden'; box.style.transform = x ? `translateX(calc(${x * 100}% + ${x * GAP}px))` : ''; }); }
  private run(): void { if (this.running) return; this.running = true; this.last = performance.now(); requestAnimationFrame((t) => this.frame(t)); }
  private frame(t: number): void {
    const dt = Math.min(LONGEST, Math.max(0, (t - this.last) / 1000)); this.last = t;
    if (!this.grip?.far && this.at !== this.to) { [this.at, this.speed] = spring(this.at, this.speed, this.to, dt); if (Math.abs(this.at - this.to) < REST && Math.abs(this.speed) < 0.01) { this.at = this.to; this.speed = 0; } }
    this.place(); this.stage(); const v = this.sheets[this.index]!.video; this.bar.style.setProperty('--sure', v?.duration ? (v.currentTime / v.duration).toFixed(4) : '0');
    if (this.seen || this.at !== this.to) requestAnimationFrame((n) => this.frame(n)); else this.running = false;
  }
  /** Dikey hareket sayfanındır (touch-action: pan-y); yatay hareket kâğıdı tutar. Kıpırdamadan bırakmak tam ekranı açar. */
  private drag(): void {
    const { host } = this; let moved = false;
    host.addEventListener('pointerdown', (e) => { moved = false; if (e.button || !e.isPrimary) return; this.grip = { id: e.pointerId, x: e.clientX, y: e.clientY, from: this.at, far: false, v: 0, px: e.clientX, t: e.timeStamp }; });
    host.addEventListener('pointermove', (e) => {
      const g = this.grip; if (!g || g.id !== e.pointerId || SHOTS.length < 2) return; const wide = host.clientWidth + GAP;
      if (!g.far) { const x = Math.abs(e.clientX - g.x); if (x < GRIP || x < Math.abs(e.clientY - g.y)) return; g.far = moved = true; g.x = g.px = e.clientX; g.from = this.at; host.setPointerCapture(e.pointerId); host.classList.add('tutuldu'); this.paint(this.index + 1); this.paint(this.index - 1); }
      const now = (g.px - e.clientX) / wide / Math.max(1, e.timeStamp - g.t); g.v = g.v * 0.4 + now * 0.6; g.px = e.clientX; g.t = e.timeStamp;
      this.at = Math.min(this.to + 1, Math.max(this.to - 1, g.from + (g.x - e.clientX) / wide)); this.run();
    });
    const drop = (e: PointerEvent): void => {
      const g = this.grip; if (!g || g.id !== e.pointerId) return; this.grip = null; host.classList.remove('tutuldu'); if (!g.far) return; const still = e.timeStamp - g.t > IDLE, by = e.type === 'pointerup' ? landing(this.at - this.to, still ? 0 : g.v) : 0; this.speed = still ? 0 : g.v * 1000;
      if (by) this.step(by); else { this.go(0); const v = this.sheets[this.index]!.video; if (v?.ended) this.ended(v); }
    };
    host.addEventListener('pointerup', drop); host.addEventListener('pointercancel', drop); host.onclick = () => { if (!moved) this.watch(); };
  }
}
