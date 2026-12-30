/** Kayıttan çalan müzik: sahnenin parçasını seçer, akıtarak okur, biri biterken ötekini üstüne bindirir. */
import type { Scene } from '../engine';
import { musicStream } from '../../media';

export interface Track { src: string; /** dB */ gain: number; /** Sonundaki sessizlik atılınca kalan süre, saniye. */ end: number }
export interface Deck { play(at: number): void; fade(to: number, seconds: number): void; readonly time: number; stop(): void }
export type Open = (t: Track) => Deck;

/** Döngüde iki çalışın üst üste bindiği süre. */
const LAP = 3.2;
/** Gezerken iki çalış arasındaki dinlenme. */
const REST = 14;
const FADE_IN = { calm: 2.6, flight: 0.7, combat: 0.35, guardian: 0.25, finale: 1.5 } as const;
const FADE_OUT = { calm: 3.2, flight: 1.8, combat: 2.2, guardian: 1.4, finale: 3 } as const;
/** Kısa süren bir ruh hâli müziği değiştirmez: hemen kesilen uçuş, tek vuruşluk kavga. */
const PATIENCE = { calm: 2.5, flight: 1.2, combat: 0.4, guardian: 0, finale: 0 } as const;

/** Bu sahnede istenen parça. */
export const wanted = (s: Scene): string => (s.title ? 'title' : s.mood === 'guardian' ? s.foe ?? 'combat' : s.mood === 'calm' ? s.region : s.mood);

export class Score {
  private key = ''; private mood: Scene['mood'] = 'calm'; private next = ''; private since = 0;
  private deck: Deck | null = null; private leaving: { deck: Deck; until: number }[] = [];
  private again = 0;
  constructor(private readonly tracks: Readonly<Record<string, Track>>, private readonly open: Open) {}

  has(s: Scene): boolean { return !!this.tracks[wanted(s)]; }
  /** Parça yoksa susar ve `false` verir: besteci çalar. */
  update(s: Scene, now: number): boolean {
    this.leaving = this.leaving.filter((l) => { if (now < l.until) return true; l.deck.stop(); return false; });
    const key = wanted(s);
    if (key !== this.next) { this.next = key; this.since = now; }
    if (key !== this.key && (!this.key || s.title || now - this.since >= PATIENCE[s.mood])) this.change(key, s.mood, now);
    const track = this.tracks[this.key]; if (!track) return false;
    const once = this.key === 'finale';
    if (this.deck && this.deck.time > track.end - LAP) { this.leave(LAP, now); this.again = once ? Infinity : now + (this.mood === 'calm' ? REST : 0); }
    if (!this.deck && now >= this.again) this.start(track, this.mood === 'calm' ? FADE_IN.calm : LAP * 0.5);
    return true;
  }
  private change(key: string, mood: Scene['mood'], now: number): void {
    this.leave(FADE_OUT[this.mood], now); this.key = key; this.mood = mood; this.again = Infinity;
    const track = this.tracks[key]; if (track) this.start(track, FADE_IN[mood]);
  }
  private start(t: Track, fade: number): void { this.deck = this.open(t); this.deck.play(0); this.deck.fade(1, fade); }
  private leave(fade: number, now: number): void {
    if (!this.deck) return; this.deck.fade(0, fade); this.leaving.push({ deck: this.deck, until: now + fade + 0.5 }); this.deck = null;
  }
  dispose(): void { this.deck?.stop(); for (const l of this.leaving) l.deck.stop(); this.deck = null; this.leaving = []; }
}

/** Parçayı bütün belleğe açmadan, akarken çalar. */
export const streaming = (ctx: AudioContext, out: AudioNode, base: string): Open => (t) => {
  const el = musicStream(base + t.src); el.preload = 'auto';
  const source = ctx.createMediaElementSource(el), gain = ctx.createGain(); gain.gain.value = 0; source.connect(gain).connect(out);
  return {
    play: (at) => { el.currentTime = at; void el.play().catch(() => undefined); },
    fade: (to, seconds) => { const now = ctx.currentTime; gain.gain.cancelScheduledValues(now); gain.gain.setTargetAtTime(to * 10 ** (t.gain / 20), now, seconds / 3); },
    get time() { return el.currentTime; },
    stop: () => { el.pause(); gain.disconnect(); source.disconnect(); el.removeAttribute('src'); el.load(); },
  };
};
