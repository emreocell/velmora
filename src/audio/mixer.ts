/**
 * music, ambience, fx ─→ world (duck) → boğma ─┐
 * hero, voice ─────→ öne çıkan (arkada susar) + ui ─┼→ volume → 22 Hz süzgeç → sıkıştırıcı → yumuşak tavan → çıkış
 * send → yankı → world ────────────────┘
 */
import type { Bank, Space } from './bank';
import { clamp } from './random';

export type Channel = 'music' | 'ambience' | 'fx';
type Bus = Channel | 'hero' | 'ui' | 'voice';

const LEVEL: Record<Channel, number> = { music: 0.62, ambience: 0.8, fx: 1 };
const RUMBLE_HZ = 22;
const COMP = { threshold: -9, knee: 8, ratio: 9, attack: 0.014, release: 0.22 } as const;
/** Tarayıcının sıkıştırıcıya kendiliğinden eklediği kazancı geri alır (ses labı ölçer). */
const MAKEUP_UNDO = 0.696;
const KNEE = 0.55;
const CEILING = 0.72;
/** Eğri [-HEAD, HEAD] girişini kapsar. */
const HEAD = 4;
const REVERB_GAIN = 0.9;
const DUCK_IN = 0.035;
const DUCK_OUT = 0.32;
/** Boğulmanın açık ve en kapalı süzgeci, Hz; geçişin yumuşaklığı, sn */
const MUFFLE = { open: 20000, shut: 1100, ease: 0.05 } as const;

const ceilingCurve = (): Float32Array<ArrayBuffer> => {
  const n = 4097; const c = new Float32Array(n); const room = CEILING - KNEE;
  for (let i = 0; i < n; i++) { const x = ((i / (n - 1)) * 2 - 1) * HEAD, a = Math.abs(x); c[i] = Math.sign(x) * (a <= KNEE ? a : KNEE + room * Math.tanh((a - KNEE) / room)); }
  return c;
};

export class Mixer {
  readonly buses: Record<Bus, GainNode>;
  /** Yankı girişi. */ readonly send: GainNode;
  readonly volume: GainNode;
  private readonly world: GainNode;
  /** Arayüz dışındaki her ses; sekme arkadayken susar. */ private readonly scene: GainNode;
  private readonly cloth: BiquadFilterNode;
  private muffled = 0;
  private readonly wet: Record<Channel, GainNode>;
  private space: Space | null = null;
  private level = -1;
  private blend = -1;
  private readonly pending = new Set<ReturnType<typeof setTimeout>>();
  private room: { convolver: ConvolverNode; fade: GainNode } | null = null;

  constructor(private readonly ctx: BaseAudioContext, private readonly bank: Bank, out: AudioNode = ctx.destination) {
    const gain = (v: number, to?: AudioNode): GainNode => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    this.volume = gain(1);
    const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = RUMBLE_HZ;
    const comp = ctx.createDynamicsCompressor(); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release'] as const) comp[k].value = COMP[k];
    const top = ctx.createWaveShaper(); top.curve = ceilingCurve(); top.oversample = '4x';
    this.volume.connect(low).connect(comp).connect(gain(MAKEUP_UNDO / HEAD)).connect(top).connect(out);
    this.cloth = ctx.createBiquadFilter(); this.cloth.type = 'lowpass'; this.cloth.frequency.value = MUFFLE.open; this.scene = gain(1, this.volume); this.cloth.connect(this.scene);
    this.world = gain(1, this.cloth); this.send = gain(1);
    this.buses = { music: gain(LEVEL.music, this.world), ambience: gain(LEVEL.ambience, this.world), fx: gain(LEVEL.fx, this.world), hero: gain(LEVEL.fx, this.scene), voice: gain(LEVEL.fx, this.scene), ui: gain(LEVEL.fx, this.volume) };
    this.wet = { music: gain(0.2, this.send), ambience: gain(0.2, this.send), fx: gain(1) };
    this.buses.music.connect(this.wet.music); this.buses.ambience.connect(this.wet.ambience);
  }

  setVolume(channel: Channel | 'master', v: number): void {
    const now = this.ctx.currentTime; const k = clamp(v) ** 1.6;
    if (channel === 'master') { this.volume.gain.setTargetAtTime(k, now, 0.05); return; }
    this.buses[channel].gain.setTargetAtTime(LEVEL[channel] * k, now, 0.05);
    if (channel === 'fx') for (const b of ['hero', 'ui', 'voice'] as const) this.buses[b].gain.setTargetAtTime(k, now, 0.05);
  }
  /** Sekme arkada: yalnız haber sesleri kalır. */
  hush(on: boolean): void { this.scene.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.05); }
  duck(level: number, seconds: number): void {
    const now = this.ctx.currentTime; const g = this.world.gain; g.cancelScheduledValues(now);
    g.setTargetAtTime(clamp(level), now, DUCK_IN); g.setTargetAtTime(1, now + Math.max(seconds, DUCK_IN * 3), DUCK_OUT);
  }
  /** Dünyanın sesini 0..1 boğar; kahraman ve arayüz açık kalır. */
  muffle(amount: number): void {
    if (amount === this.muffled) return;
    this.muffled = amount; this.cloth.frequency.setTargetAtTime(MUFFLE.open * (MUFFLE.shut / MUFFLE.open) ** clamp(amount), this.ctx.currentTime, MUFFLE.ease);
  }
  /** Mekânın yankısı; eskisi yenisiyle kaynaşır, sonra bağlantısı kesilir. */
  enter(space: Space, wet: number, blend: number): void {
    if (space === this.space && wet === this.level && blend === this.blend) return;
    this.level = wet; this.blend = blend;
    const now = this.ctx.currentTime;
    for (const c of ['music', 'ambience'] as const) this.wet[c].gain.setTargetAtTime(wet * (c === 'music' ? 0.8 : 0.6), now, blend / 3);
    if (space === this.space) return;
    this.space = space; const old = this.room;
    const convolver = this.ctx.createConvolver(); convolver.normalize = false; convolver.buffer = this.bank.impulse(space);
    const fade = this.ctx.createGain(); fade.gain.setValueAtTime(0, now); fade.gain.linearRampToValueAtTime(REVERB_GAIN, now + (old ? blend : 0.01));
    this.send.connect(convolver).connect(fade).connect(this.world); this.room = { convolver, fade };
    if (!old) return;
    old.fade.gain.cancelScheduledValues(now); old.fade.gain.setTargetAtTime(0, now, blend / 4);
    const timer = setTimeout(() => { this.pending.delete(timer); this.send.disconnect(old.convolver); old.fade.disconnect(); }, blend * 1500);
    this.pending.add(timer);
  }
  dispose(): void {
    for (const timer of this.pending) clearTimeout(timer);
    this.pending.clear(); this.send.disconnect(); this.room = null;
  }
}
