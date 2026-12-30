/** Tuş dersleri: her biri ilk gerektiği anda bir kez söylenir, yapılınca susar ve kayda geçer. */
import { ATTACKS, SPELLS, isHeld } from '../combat/balance';
import type { GameContext } from '../contracts';
import type { Player } from '../player';
import type { Lesson } from '../story/types';
import type { Journey, Need } from './journey';
import { flatDistance } from './places';
import type { Vitals } from './vitals';

type Steer = 'jump' | 'descend' | 'dash';
export interface LessonHost {
  ctx: GameContext; input: { down(a: Steer): boolean }; player: Player; vitals: Vitals; journey: Journey;
  whereIs(need: Need): { x: number; z: number; y?: number } | null;
  /** Basılı tutmak ustalıkla açıldı. */ holds(): boolean;
}

/** Öncelik sırası: savaşta gereken önce. */
export const LESSONS: readonly Lesson[] = ['swap', 'cast', 'hold', 'strike', 'spent', 'steer', 'breath', 'fly', 'take', 'talk', 'move', 'goal'];
/** Savaşta da söylenenler. */
const IN_FIGHT: readonly Lesson[] = ['swap', 'cast', 'hold', 'strike'];
/** Metre: yürümeyi öğrenmiş sayılan yol, kişi ve eşyaya kala, asılı çizime kala, düşmana kala. */
const WALKED = 6, CLOSE = 14, FOES = 34;
/** Saniye: okunup geçilen derslerin ekranda kalışı, iki ders arası soluk. */
const READ: Partial<Record<Lesson, number>> = { goal: 6, steer: 12, breath: 9, spent: 7, hold: 8 };
const BREATH = 1.4, LOOK_EVERY = 0.25;
const STEERS: readonly Steer[] = ['jump', 'descend', 'dash'];
/** Süzülme dersi bu kadar tuş denenince biter. */
const TRIED = 2;

export class Lessons {
  private learnt = new Set<Lesson>();
  private shown: Lesson | null = null; private want: Lesson | null = null;
  private due = 0; private seconds = 0; private rest = 0; private walked = 0;
  private x = NaN; private z = NaN;
  /** Büyü bas-bırak atıldı: basılı tutma anlatılabilir. */ private tapped = false;
  private readonly tried = new Set<Steer>();
  private readonly stops: (() => void)[];

  constructor(private readonly host: LessonHost) {
    const { events } = host.ctx;
    this.stops = [
      events.on('story:talk', () => this.learn('talk')),
      events.on('story:collect', () => this.learn('take')),
      events.on('player:fly', ({ on }) => { if (on) this.learn('fly'); }),
      events.on('spell:cast', ({ id }) => { if (id in ATTACKS) this.learn('strike'); else if (id in SPELLS || isHeld(id)) { this.learn('cast'); if (isHeld(id)) this.learn('hold'); else this.tapped = true; } }),
    ];
  }
  /** Ekrandaki ders. */
  get current(): Lesson | null { return this.shown; }
  get known(): Lesson[] { return LESSONS.filter((l) => this.learnt.has(l)); }
  restore(known: readonly string[]): void {
    this.learnt = new Set(LESSONS.filter((l) => known.includes(l)));
    this.shown = this.want = null; this.due = this.seconds = this.rest = this.walked = 0; this.x = NaN; this.tapped = false; this.tried.clear();
  }
  dispose(): void { for (const stop of this.stops) stop(); }

  update(dt: number, free: boolean): void {
    this.practise();
    this.rest = Math.max(0, this.rest - dt);
    if ((this.due -= dt) <= 0) { this.due = LOOK_EVERY; this.want = LESSONS.find((l) => !this.learnt.has(l) && this.needed(l)) ?? null; }
    const next = free && this.want && !this.learnt.has(this.want) ? this.want : null;
    if (next !== this.shown) {
      if (this.shown) this.rest = BREATH;
      this.shown = null;
      if (next && this.rest === 0) { this.shown = next; this.seconds = 0; }
    }
    if (!this.shown) return;
    this.seconds += dt;
    if (this.seconds > (READ[this.shown] ?? Infinity)) this.learn(this.shown);
  }

  private learn(l: Lesson): void { this.learnt.add(l); }
  /** Yaparak öğrenilenler. */
  private practise(): void {
    const { input, vitals, player: { position, motion } } = this.host;
    const step = Math.hypot(position.x - this.x, position.z - this.z);
    this.x = position.x; this.z = position.z;
    // Işınlanma yürümek değildir.
    if (motion.mode === 'ground' && step < 1) this.walked += step;
    if (this.walked > WALKED) this.learn('move');
    if (this.shown === 'swap' && vitals.weapon === 'staff') this.learn('swap');
    if (motion.mode !== 'ride' || this.learnt.has('steer')) return;
    for (const a of STEERS) if (this.shown === 'steer' && input.down(a)) this.tried.add(a);
    if (this.tried.size >= TRIED) this.learn('steer');
  }

  private needed(l: Lesson): boolean {
    const { vitals, journey, player: { motion } } = this.host, riding = motion.mode === 'ride';
    if (vitals.fighting && !IN_FIGHT.includes(l)) return false;
    switch (l) {
      case 'move': return !riding;
      case 'goal': return this.learnt.has('move');
      case 'talk': return !riding && this.near('talk', CLOSE);
      case 'take': return !riding && this.near('collect', CLOSE);
      case 'fly': return motion.canFly && !riding;
      case 'steer': return riding;
      case 'breath': return riding && motion.lungs.tires && this.learnt.has('steer');
      case 'spent': return this.shown === 'spent' || (riding && motion.winded);
      case 'cast': return journey.has('unlock.spells') && this.near('defeat', FOES);
      case 'hold': return this.tapped && this.host.holds();
      case 'strike': return this.learnt.has('cast') && vitals.fighting;
      case 'swap': return journey.waiting('defeat', 'stone-sentinel') !== undefined && vitals.weapon !== 'staff';
    }
  }
  private near(on: 'talk' | 'collect' | 'defeat', reach: number): boolean {
    const need = this.host.journey.waiting(on), at = need && this.host.whereIs(need);
    return !!at && flatDistance(at, this.host.player.position) < reach;
  }
}
