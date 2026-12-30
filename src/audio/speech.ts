/** Seslendirilmiş replikler. Ses, söyleyenin ve metnin özetiyle bulunur: metin değişirse eski kayıt çalmaz. */
import type { Mixer } from './mixer';

const ROOT = 'audio/konusma/';
const FADE = 0.06;
/** Dünya konuşma boyunca bu kadar kısılır. */
const HUSH = 0.5;
const HUSH_TAIL = 0.15;
/** Gelmeyen kayıt konuşmayı bekletmez. */
const PATIENCE_MS = 2500;
const KEEP = 24;

export interface Spoken { who: string; text: string }

/** FNV-1a; `ses/yerlestir.py` aynısını kullanır. */
export const speechKey = ({ who, text }: Spoken): string => {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(`${who}|${text}`)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};

export class Speech {
  private index: Promise<ReadonlySet<string>> | null = null;
  private readonly buffers = new Map<string, Promise<AudioBuffer | null>>();
  private turn = 0; private until = 0;
  private now: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  constructor(private readonly ctx: AudioContext, private readonly mixer: Mixer) {}

  get speaking(): boolean { return performance.now() < this.until; }

  /** İlkini söyler, kalanını hazırlar; boş liste susturur. */
  say(lines: readonly Spoken[]): void {
    const turn = ++this.turn; this.hush();
    const [first, ...rest] = lines.map(speechKey); if (!first) return;
    this.until = performance.now() + PATIENCE_MS;
    void this.load(first).then((buffer) => {
      if (turn !== this.turn) return;
      const late = !this.speaking; this.until = 0;
      if (buffer && !late) this.play(buffer);
      for (const key of rest) void this.load(key);
    });
  }

  private play(buffer: AudioBuffer): void {
    const { ctx, mixer } = this, source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer; source.connect(gain).connect(mixer.buses.voice); source.start();
    source.onended = () => { gain.disconnect(); if (this.now?.source === source) this.now = null; };
    this.now = { source, gain }; this.until = performance.now() + buffer.duration * 1000;
    mixer.duck(HUSH, buffer.duration + HUSH_TAIL);
  }
  private hush(): void {
    this.until = 0; if (!this.now) return;
    const { source, gain } = this.now, t = this.ctx.currentTime; this.now = null;
    gain.gain.setTargetAtTime(0, t, FADE / 3); source.stop(t + FADE); this.mixer.duck(1, 0);
  }
  private async load(key: string): Promise<AudioBuffer | null> {
    this.index ??= fetch(`${ROOT}dizin.json`).then(async (r) => new Set(await r.json() as string[])).catch(() => new Set<string>());
    if (!(await this.index).has(key)) return null;
    let job = this.buffers.get(key);
    if (!job) {
      job = fetch(`${ROOT}${key}.mp3`).then(async (r) => this.ctx.decodeAudioData(await r.arrayBuffer())).catch(() => { this.buffers.delete(key); return null; });
      this.buffers.set(key, job);
      if (this.buffers.size > KEEP) this.buffers.delete(this.buffers.keys().next().value!);
    }
    return job;
  }
}
