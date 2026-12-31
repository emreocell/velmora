import type { Meter } from '../olcum';
import { GAME } from '../config';
import type { AudioBus, Lang, Localized } from '../contracts';
import { NARRATION, narratedAt } from '../story/narration';
import type { Save } from '../core/save';
import { t } from '../story/types';
import type { Projector } from './programme';
import { FILMS, fileOf, type FilmId } from './reels';

import { media, prepareStream } from '../media';

const ROOT = media('film/');
const OPENING: FilmId = 'acilis';
/** Açılış filminin son sahnesinde oyunun adı bu saniyede belirir; ad filme gömülü değildir. Eski kurgu daha kısadır. */ const TITLE_AT = { now: 41.2, old: 33.6 };
/** Ad okunsun diye son kare biraz daha durur, sn. */ const LINGER = 1.6;
/** Film bu sürede başlamazsa oyun bekletilmez, ms. */ const PATIENCE = 2500;
const FADE = 0.45, HOLD = 0.55;
/** Altta süren oyun müziğinin payı; açılış filminin kendi müziği var. */ const BED = 0.45;
const HINT: Localized = t('Geçmek için boşluğa ya da ekrana basılı tut', 'Hold space or press and hold to skip');
const SEEN = 'filmler';

const CSS = {
  root: `position:absolute;inset:0;z-index:5;background:#0b0d1c;opacity:0;transition:opacity ${FADE}s;overflow:hidden;touch-action:none`,
  video: 'width:100%;height:100%;object-fit:cover;display:block',
  // Kenarı tebeşirle elden çizilmiş gibi: köşeler eşit değil.
  hint: 'position:absolute;right:max(16px,3vw);bottom:max(20px,3.5vh);max-width:calc(100% - 32px);box-sizing:border-box;overflow:hidden;padding:9px 20px 12px;background:#0b0d1cd9;border:1.5px solid #f6ecd299;border-radius:22px 8px 26px 10px/10px 24px 8px 22px;font:500 clamp(17px,min(2.6vh,4.4vw),28px)/1.3 "Alegreya Sans",sans-serif;text-align:center;text-wrap:balance;color:#fff6da;opacity:0;transition:opacity .5s',
  name: 'position:absolute;left:50%;top:48%;transform:translate(-50%,-54%);white-space:nowrap;font:600 min(18vh,14vw)/1 "Grenze Gotisch",serif;color:#f6ecd2;text-shadow:0 0 34px #0b0d1ccc,0 3px 10px #0b0d1c99;opacity:0;transition:opacity 1.3s ease-out',
  said: 'position:absolute;left:50%;bottom:max(108px,13vh);transform:translateX(-50%);width:min(92vw,760px);font:500 clamp(20px,2.6vh,30px)/1.35 "Alegreya Sans",sans-serif;text-align:center;text-wrap:balance;color:#f6ecd2;text-shadow:0 0 3px #0b0d1c,0 1px 8px #0b0d1c,0 0 22px #0b0d1c;opacity:0;transition:opacity .35s',
  line: 'position:absolute;left:0;bottom:0;height:4px;width:100%;background:#f3c64e;transform:scaleX(0);transform-origin:left',
};

/** Çizilmiş kısa filmler. Oynarken oyun durur; basılı tutmak geçer. Hangisinin ne zaman oynayacağını `programme.ts` bilir. */
export class Films implements Projector {
  private reel: { root: HTMLElement; line: HTMLElement; end(): void } | null = null;
  private readonly clips = new Map<string, string>();
  private wanted: string[] = []; private fetching = false; private closed = false;
  private held = 0; private pressed = false;

  constructor(private readonly host: HTMLElement, private readonly save: Save, private readonly look: () => { audio: AudioBus; lang: Lang; volume: number; still: boolean }, private readonly measure?: Meter['measure']) {}
  get playing(): boolean { return this.reel !== null; }

  /** Baştan başlayan oyuncu filmleri yeniden görür. */
  opening(then: () => void): void { this.save.write(SEEN, []); if (this.will(OPENING)) this.play(OPENING, then, 0); else then(); }
  will(id: FilmId): boolean { const file = fileOf(id); return file !== null && !this.look().still && !this.seen.includes(file); }

  /** Sırası yaklaşanlar birer birer iner; dövüşün eşiğinde beklenmez. */
  want(ids: readonly FilmId[]): void { this.wanted = ids.filter((id) => this.will(id)).map((id) => fileOf(id)!); if (this.open) void this.fetch(); }
  /** Dünyanın kendi dosyaları indi: filmlere sıra geldi. */
  begin(): void { this.open = true; void this.fetch(); }
  private open = false;
  private async fetch(): Promise<void> {
    if (this.fetching) return;
    this.fetching = true;
    for (let id: string | undefined; !this.closed && (id = this.wanted.find((f) => !this.clips.has(f)));) {
      const file = await fetch(`${ROOT}${id}.mp4`).then((r) => (r.ok ? r.blob() : null)).catch(() => null);
      if (file && !this.closed) this.clips.set(id, URL.createObjectURL(file)); else this.wanted = this.wanted.filter((f) => f !== id);
    }
    this.fetching = false;
  }
  update(dt: number): void {
    if (!this.reel) return;
    this.held = this.pressed ? this.held + dt : Math.max(0, this.held - dt * 3);
    this.reel.line.style.transform = `scaleX(${Math.min(1, this.held / HOLD)})`;
    if (this.held >= HOLD) this.reel.end();
  }
  dispose(): void { this.closed = true; this.reel?.end(); for (const file of [...this.clips.keys()]) this.drop(file); }
  private drop(file: string): void { const url = this.clips.get(file); if (url) URL.revokeObjectURL(url); this.clips.delete(file); }

  private get seen(): string[] { return this.save.read<string[]>(SEEN) ?? []; }

  play(id: FilmId, then: () => void, bed = BED): void {
    const { audio, lang, volume } = this.look(), file = fileOf(id);
    if (this.reel || !file) { then(); return; }
    const root = document.createElement('div'), video = document.createElement('video'), hint = document.createElement('div'), line = document.createElement('div'), stop = new AbortController(), { signal } = stop;
    root.style.cssText = CSS.root; video.style.cssText = CSS.video; hint.style.cssText = CSS.hint; line.style.cssText = CSS.line;
    hint.textContent = HINT[lang]; hint.append(line); root.append(video, hint); this.host.append(root);
    if (id === OPENING) {
      const { ready } = FILMS[id], at = ready ? TITLE_AT.now : TITLE_AT.old;
      const name = document.createElement('div'); name.style.cssText = CSS.name; name.lang = 'en'; name.textContent = GAME.name; root.append(name);
      if (ready) this.narrate(root, video, signal);
      video.addEventListener('timeupdate', () => { if (video.currentTime > at) name.style.opacity = '1'; }, { signal });
    }
    prepareStream(video);
    video.playsInline = true; video.volume = volume; video.src = this.clips.get(file) ?? `${ROOT}${file}.mp4`;
    // Oyun hemen sürer; son kare üstünden silinir.
    const end = (): void => {
      if (this.reel?.root !== root) return;
      if (!this.closed && (video.ended || this.held >= HOLD)) this.measure?.('film',{ film: id, sonuc: video.ended ? 'izledi' : 'atladi' });
      this.reel = null; stop.abort(); clearTimeout(patience); video.pause(); audio.say?.([]); audio.duck(1, 0);
      root.style.opacity = '0'; root.style.pointerEvents = 'none';
      setTimeout(() => { video.removeAttribute('src'); video.load(); root.remove(); this.drop(file); }, FADE * 1000);
      then();
    };
    let patience = setTimeout(end, PATIENCE);
    video.addEventListener('waiting', () => { if (!document.hidden) { clearTimeout(patience); patience = setTimeout(end, PATIENCE); } }, { signal });
    video.addEventListener('playing', () => clearTimeout(patience), { signal });
    video.addEventListener('playing', () => {
      root.style.opacity = '1'; hint.style.opacity = '1';
      this.save.write(SEEN, [...this.seen, file]);
      audio.duck(bed, video.duration || 5);
    }, { signal, once: true });
    video.addEventListener('ended', () => { if (id === OPENING) setTimeout(end, LINGER * 1000); else end(); }, { signal }); video.addEventListener('error', end, { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); else video.play().catch(end); }, { signal });
    const press = (on: boolean) => (e: Event): void => {
      if (e instanceof KeyboardEvent && e.code !== 'Space' && e.code !== 'Enter') return;
      if (e instanceof KeyboardEvent && e.repeat) return;
      this.pressed = on; if (on) { e.preventDefault(); e.stopPropagation(); }
    };
    for (const kind of ['keydown', 'pointerdown', 'mousedown']) addEventListener(kind, press(true), { signal, capture: true });
    for (const kind of ['keyup', 'pointerup', 'pointercancel', 'blur']) addEventListener(kind, press(false), { signal, capture: true });
    this.held = 0; this.pressed = false;
    this.reel = { root, line, end };
    video.play().catch(end);
  }

  /** Oda anlatır: satır altta yazar, kaydı varsa söylenir. Söz bitince dünyanın sesi filmin altında yine susar. */
  private narrate(root: HTMLElement, video: HTMLVideoElement, signal: AbortSignal): void {
    const { audio, lang } = this.look(), said = document.createElement('div'), tell = (i: number): { who: string; text: string }[] => NARRATION.slice(i).map(({ text }) => ({ who: 'oda', text: text[lang] }));
    said.style.cssText = CSS.said; said.lang = lang; said.setAttribute('aria-live', 'polite'); root.append(said);
    let line = -1, speaking = false;
    video.addEventListener('timeupdate', () => {
      const now = narratedAt(video.currentTime);
      if (now !== line) { line = now; said.style.opacity = now < 0 ? '0' : '1'; if (now >= 0) { said.textContent = NARRATION[now]!.text[lang]; audio.say?.(tell(now)); } }
      if (speaking && !audio.speaking) audio.duck(0, video.duration - video.currentTime);
      speaking = !!audio.speaking;
    }, { signal });
  }
}
