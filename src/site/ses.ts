/** Sayfanın sesi: kendiliğinden açılmaz. Açılınca ekrandaki bölümün müziği çalar; çizgi film bölümlerinde yalnız görünen filmin kendi sesi gelir. */
import { musicStream } from '../media';
const FADE = 1.4, MUSIC = 0.55, FILM = 0.4, STEP = 60;

export class Sound {
  on = false; private now = ''; private film: HTMLVideoElement | null = null; private hushed = false; private timer = 0; private readonly voices = new Map<string, HTMLAudioElement>(); private readonly films = new Set<HTMLVideoElement>();
  toggle(): boolean { this.on = !this.on; this.wake(); return this.on; }
  track(name: string, film: HTMLVideoElement | null = null): void { this.now = name; this.film = film; this.wake(); }
  /** Sinema açıkken sayfa susar. */
  hush(quiet: boolean): void { this.hushed = quiet; this.wake(); }
  private wake(): void { if (!this.timer) this.timer = window.setInterval(() => this.step(), STEP); }
  private step(): void {
    const loud = this.on && !this.hushed && !document.hidden, by = STEP / 1000 / FADE; let moving = false;
    const slide = (a: HTMLMediaElement, to: number): boolean => { a.volume = Math.min(1, Math.max(0, a.volume + Math.min(by, Math.max(-by, to - a.volume)))); if (a.volume !== to) moving = true; return !to && a.volume < 0.01; };
    if (loud && this.now && !this.voices.has(this.now)) this.start(this.now); if (loud && this.film && !this.films.has(this.film)) { this.film.volume = 0; this.film.muted = false; this.films.add(this.film); }
    for (const [name, a] of this.voices) if (slide(a, loud && name === this.now ? MUSIC : 0)) { a.pause(); a.removeAttribute('src'); a.load(); this.voices.delete(name); }
    for (const v of this.films) if (slide(v, loud && v === this.film ? FILM : 0)) { v.muted = true; this.films.delete(v); }
    if (!moving && !document.hidden) { clearInterval(this.timer); this.timer = 0; }
  }
  private start(name: string): void { const a = musicStream(`audio/muzik/${name}.mp3`); a.loop = true; a.volume = 0; this.voices.set(name, a); a.play().catch(() => { if (this.voices.get(name) === a) this.voices.delete(name); }); }
}
