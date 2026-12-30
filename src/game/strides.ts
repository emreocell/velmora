/** Yolun ustalığı: at ve uçuş, gidilen yolla ve yatışan koruyucularla güçlenir. Ustalıkla aynı dili konuşur: basamak, pay, kısa bir an. */
import type { GameContext, Localized } from '../contracts';
import type { Player } from '../player';
import type { Refusal } from '../player/steed';
import { POWERS, type SteedStage } from '../player/steed/tuning';
import { t, type StoryState } from '../story/types';
import { calmedIn } from './mastery';

export const PATHS = ['steed', 'flight'] as const;
export type Path = (typeof PATHS)[number];
/** Basamağın istediği puan; 100 m yol bir puandır. */
export const STRIDE_STEPS: Record<Path, readonly number[]> = { steed: [0, 8, 24, 44, 70], flight: [0, 30, 90, 200] };
const METRES = 100;
/** İlk kez yatışan koruyucunun ata, halkanın uçuşa öğrettiği. */
const CALMED = 10, GATE = 1;
/** Eski kayıtta uçulmuş yol bilinmez; yatışan koruyucu başına bu kadar sayılır. */
const INHERITED = 20;
/** Basamak satırının ekranda kalışı, sn. */
const READ = 3;
/** İpuçları: bu kadar oynandıktan sonra çağırma, ilk binişlerde binme. */
const HINT = { after: 40, rides: 2 };

export interface StrideSave { steed: number; flight: number; calmed: string[]; /** Kaç kez binildi. */ rides?: number; /** Atın seçilen görünüşü; yoksa en yenisidir. */ look?: number }
/** Arayüzün okuduğu; sıra `PATHS` sırasıdır. */
export interface StrideView { ranks: [number, number]; /** Basamağın içindeki yol, 0..1. */ shares: [number, number]; points: [number, number]; rise: { path: Path; rank: number } | null }
export interface SteedCue { call(): void; hint: 'call' | 'ride' | null; /** Görünen basamak. */ look: number; /** Görünüşü seçer; açılmamış basamakta false. */ dress(look: number): boolean }

export const strideRank = (path: Path, points: number): number => STRIDE_STEPS[path].filter((least) => points >= least).length;
export function strideShare(path: Path, points: number): number {
  const steps = STRIDE_STEPS[path], rank = strideRank(path, points), next = steps[rank], from = steps[rank - 1]!;
  return next === undefined ? 1 : (points - from) / (next - from);
}
/** Basamağa kalan yol, m. */
export const metresTo = (path: Path, points: number, rank: number): number => Math.max(0, (STRIDE_STEPS[path][rank - 1] ?? 0) - points) * METRES;
/** Yatışan koruyucunun ata kazandırdığı yol, m. */
export const CALMED_METRES = CALMED * METRES;
/** Yolculuk gelişmeden önce kaydedildiyse at ve asa yatışan koruyucular kadar tanır. */
export const stridden = (calmed: readonly string[]): StrideSave => ({ steed: calmed.length * CALMED, flight: calmed.length * INHERITED, calmed: [...calmed] });

const REFUSED: Record<Refusal, Localized> = {
  air: t('Önce yere ineyim. At göğe koşamaz.', 'Let me land first. A horse can\'t run on the sky.'),
  roof: t('Burası ona dar gelir. Göğün altında çağırırım.', 'It\'s too narrow for him here. I\'ll call under the open sky.'),
  arena: t('Hayır. Onu bu dövüşe sokmam.', 'No. I won\'t bring him into this fight.'),
  level: t('Buraya koşarak gelemez. Daha düz bir yer bulayım.', 'He can\'t run up here. I\'ll find gentler ground.'),
};
/** 3. basamaktan sonra at düşenin altına yetişir; yalnız yükseğe yetişemez. */
const TOO_HIGH = t('Daha alçaktan çağırmalıyım. Altıma yetişemez.', 'I should call from lower. He can\'t reach me up here.');

export interface StrideHost {
  ctx: GameContext; player: Player; view: { strides?: StrideView; steed?: SteedCue };
  /** Kahraman kendi kendine söyler. */ say(line: Localized): void;
  /** Koruyucu ayakta. */ fighting(): boolean;
  /** Başka bir basamak satırı ekranda. */ busy(): boolean;
}

export class Strides {
  readonly points: Record<Path, number> = { steed: 0, flight: 0 };
  private calmed: string[] = [];
  private rides = 0;
  private readonly queue: { path: Path; rank: number }[] = [];
  private readonly view: StrideView = { ranks: [1, 1], shares: [0, 0], points: [0, 0], rise: null };
  private readonly cue: SteedCue;
  private reading = 0;
  private played = 0;
  private ridden = 0;
  private gates = 0;
  private mounted = false;
  private readonly off: () => void;

  constructor(private readonly host: StrideHost) {
    const { ctx, player, view } = host;
    view.strides = this.view; view.steed = this.cue = { call: () => player.call(), hint: null, look: 1, dress: (look) => this.dress(look) };
    this.off = ctx.events.on('guardian:end', ({ kind, won }) => {
      if (!won || this.calmed.includes(kind)) return;
      this.calmed.push(kind); this.learn('steed', CALMED);
    });
  }

  rank(path: Path): number { return strideRank(path, this.points[path]); }
  learn(path: Path, points: number): void {
    const before = this.rank(path);
    this.points[path] += points;
    for (let rank = before + 1; rank <= this.rank(path); rank++) this.queue.push({ path, rank });
  }

  restore(kept: StrideSave | undefined, story: StoryState): void {
    const { steed, flight, calmed, rides = 0, look } = kept ?? stridden(calmedIn(story));
    this.points.steed = steed; this.points.flight = flight; this.calmed = [...calmed]; this.rides = rides;
    this.settle(look);
  }
  save(): StrideSave {
    const { mount } = this.host.player;
    return { steed: this.points.steed, flight: this.points.flight, calmed: [...this.calmed], rides: this.rides, ...(mount.look < mount.stage && { look: mount.look }) };
  }
  clear(): void { this.points.steed = this.points.flight = this.rides = 0; this.calmed = []; this.settle(); }

  /** Sabit adım: gidilen yol sayılır. */
  fixed(dt: number, free: boolean): void {
    const { mount, motion, gates } = this.host.player;
    const metres = mount.ridden - this.ridden, rings = gates - this.gates;
    this.ridden = mount.ridden; this.gates = gates;
    if (mount.riding !== this.mounted) { this.mounted = mount.riding; if (this.mounted) this.rides++; }
    if (!free) return;
    if (metres > 0) this.learn('steed', metres / METRES);
    if (rings > 0) this.learn('flight', rings * GATE);
    if (motion.mode === 'ride') this.learn('flight', (motion.vel.length() * dt) / METRES);
  }
  /** Kare başı: sıradaki basamağın anı, savaşın satırıyla çakışmadan. */
  early(realDt: number, free: boolean): void {
    const { view } = this;
    if (view.rise && (this.reading -= realDt) <= 0) view.rise = null;
    if (!view.rise && free && this.queue.length && !this.host.busy()) this.show(this.queue.shift()!);
    if (free) this.played += realDt;
    this.cue.hint = free ? this.hint() : null;
  }
  publish(): void {
    PATHS.forEach((path, i) => { this.view.ranks[i] = this.rank(path); this.view.shares[i] = strideShare(path, this.points[path]); this.view.points[i] = this.points[path]; });
    this.cue.look = this.host.player.mount.look;
  }
  dispose(): void { this.off(); }

  /** Yalnız görünüş değişir; en yenisi seçilirse sonraki basamağı kendiliğinden giyer. */
  private dress(look: number): boolean {
    const { mount } = this.host.player;
    if (!Number.isInteger(look) || look < 1 || look > mount.stage) return false;
    mount.dress(look === mount.stage ? null : look as SteedStage, true);
    this.cue.look = mount.look;
    return true;
  }
  private hint(): SteedCue['hint'] {
    const { mount, motion } = this.host.player;
    if (this.rides >= HINT.rides || mount.riding || !motion.grounded) return null;
    if (mount.near) return 'ride';
    return this.rides === 0 && !mount.here && this.played > HINT.after && !this.host.fighting() ? 'call' : null;
  }
  private show(rise: { path: Path; rank: number }): void {
    this.view.rise = rise; this.reading = READ;
    this.host.ctx.audio.play('seal_close', { at: this.host.player.position, gain: 0.9, rate: 0.94 + rise.rank * 0.06 });
    if (rise.path === 'steed') this.host.player.mount.grow(rise.rank as SteedStage); else this.host.player.soar(rise.rank);
  }
  /** Oyuncu akıştan sonra kurulur; ata burada bağlanılır. */
  private settle(look?: number): void {
    const { player } = this.host;
    player.mount.refuse = (why) => this.host.say(why === 'air' && player.mount.stage >= POWERS.swoop ? TOO_HIGH : REFUSED[why]);
    player.mount.barred = () => this.host.fighting();
    this.queue.length = 0; this.view.rise = null; this.played = 0; this.cue.hint = null;
    this.ridden = player.mount.ridden; this.gates = player.gates; this.mounted = player.mount.riding;
    player.mount.grow(this.rank('steed') as SteedStage, true); this.dress(look ?? player.mount.stage); player.soar(this.rank('flight'), true);
    this.publish();
  }
}
