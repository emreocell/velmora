/** Sinema: film sayfadaki yerinden büyür, aynı yere döner. Odağı ve Esc'i <dialog> tutar; oyun çekiminde tarayıcı da tam ekran olur. */
import { feed } from './film';
import { prepareStream } from '../media';
import { WORDS, say } from './metin';

const PACE = 800, EASE = 'cubic-bezier(.72,.02,.14,1)', HIDE = 2600;
const WAIT_MS = 6000;
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const ICON = { play: 'M3 1.5v13l11-6.5z', pause: 'M3 2h3.4v12H3zM9.6 2H13v12H9.6z', loud: 'M1 5.5v5h3l4 3.5v-12L4 5.5zM10.5 5a4 4 0 0 1 0 6M12.6 2.8a7 7 0 0 1 0 10.4', mute: 'M1 5.5v5h3l4 3.5v-12L4 5.5zM11 6l4 4M15 6l-4 4', close: 'M2.5 2.5l11 11M13.5 2.5l-11 11' };
const icon = (d: string, line = false): string => `<svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true"${line ? ' class="cizgi"' : ''}><path d="${d}"/></svg>`;

/** `from`: filmin büyüdüğü yer. `src` tek dosyalı sesli filmdir; `name` sayfanın sessiz çekimidir, `at` saniyesinden sürer ve döner. */
export interface Show { from: HTMLElement; title: () => string; src?: string; name?: string; at?: number }

export class Cinema {
  private waiting = 0;
  private readonly failed = (): void => { this.loaded = ''; void this.close(); };
  private readonly wait = (): void => {
    if (this.box.open && !this.waiting) this.waiting = window.setTimeout(this.failed, WAIT_MS);
  };
  private readonly clearWait = (): void => { clearTimeout(this.waiting); this.waiting = 0; };
  private readonly video: HTMLVideoElement; private readonly bar: HTMLInputElement; private readonly time: HTMLOutputElement; private readonly keys: Record<'oynat' | 'ses' | 'kapat', HTMLButtonElement>; private timer = 0; private closing = false; private held = false; private show: Show | null = null; private loaded = ''; private whole = false;
  constructor(private readonly box: HTMLDialogElement, private readonly calm: () => boolean, private readonly changed: (open: boolean) => void) {
    this.video = box.querySelector('video')!; this.bar = box.querySelector('input')!; this.time = box.querySelector('output')!; const key = (k: string): HTMLButtonElement => box.querySelector(`[data-is="${k}"]`)!; this.keys = { oynat: key('oynat'), ses: key('ses'), kapat: key('kapat') };
    const v = this.video, flip = (): void => { if (v.paused) void v.play().catch(() => undefined); else v.pause(); };
    v.addEventListener('waiting', this.wait);
    v.addEventListener('playing', this.clearWait);
    v.addEventListener('pause', this.clearWait);
    v.onclick = flip; this.keys.oynat.onclick = flip; this.keys.ses.onclick = () => { v.muted = !v.muted; }; this.keys.kapat.onclick = () => { void this.close(); };
    for (const e of ['play', 'pause', 'volumechange'] as const) v.addEventListener(e, () => this.label()); v.onended = () => { void this.close(); };
    v.ontimeupdate = () => { if (!this.held) this.bar.value = String((v.currentTime / (v.duration || 1)) * 1000); this.mark(); };
    this.bar.oninput = () => { this.held = true; v.currentTime = (Number(this.bar.value) / 1000) * (v.duration || 0); this.mark(); }; this.bar.onchange = () => { this.held = false; };
    box.addEventListener('cancel', (e) => { e.preventDefault(); void this.close(); }); box.addEventListener('pointermove', () => this.wake()); box.addEventListener('focusin', () => this.wake());
    document.addEventListener('fullscreenchange', () => { if (this.whole && !document.fullscreenElement) void this.close(); });
    box.addEventListener('keydown', (e) => { this.wake(); if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); flip(); } if (e.target !== this.bar && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); v.currentTime += e.key === 'ArrowLeft' ? -5 : 5; } });
  }
  label(): void {
    const { paused, muted } = this.video, set = (b: HTMLButtonElement, html: string, name: string): void => { b.innerHTML = html; b.setAttribute('aria-label', name); };
    set(this.keys.oynat, icon(paused ? ICON.play : ICON.pause), say(paused ? WORDS.filmPlay : WORDS.filmPause)); set(this.keys.ses, icon(muted ? ICON.mute : ICON.loud, true), say(muted ? WORDS.soundOn : WORDS.soundOff)); set(this.keys.kapat, icon(ICON.close, true), say(WORDS.close));
    this.bar.setAttribute('aria-label', say(WORDS.seek)); this.box.setAttribute('aria-label', this.show?.title() ?? '');
  }
  private mark(): void { const { currentTime, duration } = this.video; this.bar.style.setProperty('--dolu', `${Number(this.bar.value) / 10}%`); this.time.textContent = `${clock(currentTime)} / ${clock(duration || 0)}`; this.bar.setAttribute('aria-valuetext', this.time.textContent); }
  private wake(): void { this.box.classList.remove('sakin'); clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!this.video.paused) this.box.classList.add('sakin'); }, HIDE); }
  /** Küçük karenin ekrandaki yerinden filmin yerine dönüşüm. */
  private small(): string { const a = this.show!.from.getBoundingClientRect(), b = this.video.getBoundingClientRect(); return `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width}, ${a.height / b.height})`; }
  private move(open: boolean): Animation[] {
    const small = this.small(), rest = { duration: this.calm() ? 0 : PACE, easing: EASE, fill: 'both' as const }, way = <T>(f: T[]): T[] => (open ? f : f.reverse());
    return [this.video.animate(way([{ transform: small }, { transform: 'none' }]), rest), this.box.animate(way([{ backgroundColor: 'rgb(4 5 14 / 0)' }, { backgroundColor: 'rgb(4 5 14 / 1)' }]), rest)];
  }
  async open(show: Show): Promise<void> {
    if (this.box.open || this.show) return; this.show = show; const v = this.video, key = show.src ?? show.name!, still = show.from.querySelector('img') ?? (show.from as HTMLImageElement);
    const failed = this.failed;
    if (key !== this.loaded) {
      this.loaded = key; v.poster = still.currentSrc || still.src;
      if (show.src) { prepareStream(v); v.replaceChildren(); v.onerror = failed; v.src = show.src; }
      else { v.removeAttribute('src'); feed(v, show.name!, failed); }
    }
    v.currentTime = show.at ?? 0; v.loop = !!show.name; v.muted = !!show.name; this.keys.ses.hidden = !!show.name; this.bar.value = '0';
    /* Önce tarayıcı büyür, sonra sinema açılır: en üstte sinema kalsın. */
    if (show.name) await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined); this.whole = !!document.fullscreenElement && !!show.name;
    /* Telefon yan döner; izin vermeyen tarayıcıda film dik ekranda kalır. */
    if (this.whole) void (screen.orientation as ScreenOrientation & { lock?: (way: string) => Promise<void> }).lock?.('landscape').catch(() => undefined);
    this.box.showModal(); this.changed(true); this.label(); this.mark(); this.wake(); this.move(true);
    if (!this.loaded) { failed(); return; }
    this.wait();
    void v.play().catch(() => { if (this.show !== show || this.closing) return; v.muted = true; void v.play().catch(() => { if (this.show === show) failed(); }); });
    this.keys.oynat.focus({ preventScroll: true });
  }
  async close(): Promise<void> {
    this.clearWait();
    if (this.closing || !this.box.open) return; this.closing = true; const { from } = this.show!; this.video.pause(); this.box.classList.add('sakin');
    if (this.whole) { this.whole = false; if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined); const { top, bottom } = from.getBoundingClientRect(); if (bottom < 0 || top > innerHeight) from.scrollIntoView({ block: 'center', behavior: 'instant' }); }
    const going = this.move(false); await Promise.all(going.map((a) => a.finished)).catch(() => undefined); this.box.close(); for (const a of [...this.video.getAnimations(), ...this.box.getAnimations()]) a.cancel(); this.box.classList.remove('sakin'); this.closing = false; this.show = null; this.changed(false);
  }
}
