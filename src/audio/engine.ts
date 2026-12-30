/** Tarayıcı olaylarından bağımsız ses motoru: canlı bağlamda da, labın çevrimdışı bağlamında da aynı çalışır. */
import type { Quality, RegionId, Rng } from '../contracts';
import { Ambience, BLEND_SECONDS, Weather } from './ambience';
import { Bank, type Space } from './bank';
import { Mixer } from './mixer';
import type { Mood } from './music/compose';
import { Musician } from './music/player';
import type { Score } from './music/score';
import { PLACES } from './sounds/places';
import { MAX_VOICES, Voices } from './voices';

const VOICES: Record<Quality, number> = { low: 16, mid: 24, high: MAX_VOICES, ultra: MAX_VOICES };
const LOOKAHEAD = 0.35;

export interface Scene {
  region: RegionId; mood: Mood; hour: number; wind: number; rain: number;
  /** m/s; yerdeyken 0. */ speed: number;
  /** rad/s, sağ artı. */ turn: number;
  /** Kapalı yer; yoksa bölgenin yankısı. */ room: { space: Space; wet: number } | null;
  /** Dövüşülen koruyucu; müziğini seçer. */ foe?: string;
  /** Açılış ekranı. */ title?: boolean;
}

export class Engine {
  readonly mixer: Mixer; readonly voices: Voices; readonly music: Musician;
  /** Kayıttan müzik; olmayan parçayı besteci çalar. */ score: Score | null = null;
  private readonly ambience: Ambience; private readonly weather: Weather;
  constructor(readonly ctx: BaseAudioContext, rng: Rng, quality: Quality, readonly bank = new Bank(ctx)) {
    bank.warm(); this.mixer = new Mixer(ctx, bank); const { buses } = this.mixer;
    this.voices = new Voices(ctx, bank, this.mixer, rng.fork('fx')); this.music = new Musician(ctx, bank, buses.music, rng.fork('music'), ctx.currentTime);
    this.ambience = new Ambience(ctx, bank, buses.ambience, rng.fork('ambience')); this.weather = new Weather(ctx, bank, buses.ambience); this.setQuality(quality);
  }
  setQuality(q: Quality): void { this.voices.limit = VOICES[q]; }
  update(s: Scene): void {
    const now = this.ctx.currentTime, until = now + LOOKAHEAD; const { space, wet } = s.room ?? PLACES[s.region];
    this.mixer.enter(space, wet, BLEND_SECONDS);
    this.ambience.enter(s.region, now); this.ambience.tune(now, s.hour, s.wind); this.ambience.pump(until, s.hour);
    this.weather.fly(now, s.speed, s.turn); this.weather.rain(now, s.rain);
    if (this.score?.update(s, now)) this.music.hush(now); else { this.music.set(s.region, s.mood, now); this.music.pump(until); }
    this.voices.update();
  }
}
