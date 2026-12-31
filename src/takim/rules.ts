/** Takım oyununun kuralları: can, denge, düşme, dönüş, skor ve mühür. Saat dışarıdan gelir; ağ, ekran ve yer bilmez. */
import { CHILL, HEALTH, POISE, type Blow } from '../duel/balance';
import type { Control } from '../duel/rules';
import { FALLS, RETURN, SEAL, TEAM } from './balance';

export type Side = 0 | 1;
export type People = 4 | 6;
/** Takım dövüşü ve "Mührü tut". */
export type Kind = 'dovus' | 'muhur';
export type Phase = 'lobby' | 'count' | 'fight' | 'done';
export type End = 'score' | 'time';
/** Çemberi tutan: takım, kimse (-1) ya da ikisi birden (2). */
export type Hold = -1 | 0 | 1 | 2;
/** Takım koltuğun tekliğidir. */
export const sideOf = (seat: number): Side => (seat % 2) as Side;

interface Fighter { hp: number; poise: number; stunUntil: number; guardUntil: number; struckAt: number; /** Düşenin kalkacağı an; ayaktayken -1. */ backAt: number; safeUntil: number }
export interface Deeds { dealt: number; downs: number; falls: number; /** Çemberde puan aldırdığı süre, sn. */ held: number }
export interface Struck { damage: number; hp: number; control: Control; seconds: number }

const fresh = (safeUntil = 0): Fighter => ({ hp: HEALTH, poise: POISE.full, stunUntil: 0, guardUntil: 0, struckAt: -Infinity, backAt: -1, safeUntil });
/** Can onda bire yuvarlanır: bütün ekranlarda aynı sayı yazar. */
const tenth = (x: number): number => Math.round(x * 10) / 10;

export class Clash {
  phase: Phase = 'lobby';
  /** Süren evrenin bittiği an. */ until = Infinity;
  kind: Kind = 'dovus';
  readonly score: [number, number] = [0, 0];
  hold: Hold = -1;
  winner: Side | null = null;
  end: End | null = null;
  fighters: Fighter[] = [];
  deeds: Deeds[] = [];
  /** Son adımda kalkanlar; her adımda yenilenir. */ readonly risen: number[] = [];
  private goal = 0;
  private now = 0;

  start(now: number, kind: Kind, people: People): void {
    this.now = now; this.kind = kind; this.goal = kind === 'muhur' ? SEAL.points : FALLS[people]; this.score[0] = this.score[1] = 0; this.hold = -1; this.winner = this.end = null; this.risen.length = 0;
    this.fighters = Array.from({ length: people }, () => fresh()); this.deeds = Array.from({ length: people }, () => ({ dealt: 0, downs: 0, falls: 0, held: 0 }));
    this.phase = 'count'; this.until = now + TEAM.count;
  }
  /** Hazırlığa dönüş. */
  reset(): void { this.phase = 'lobby'; this.until = Infinity; }

  /** `inside`: çemberin içinde duran koltuklar. */
  tick(now: number, inside: readonly boolean[]): void {
    const dt = Math.max(0, now - this.now); this.now = now; this.risen.length = 0;
    if (this.phase === 'count') { if (now >= this.until) { this.phase = 'fight'; this.until = now + TEAM.fight; } return; }
    if (this.phase !== 'fight') return;
    this.fighters.forEach((f, seat) => {
      if (f.backAt >= 0) { if (now >= f.backAt) { this.fighters[seat] = fresh(now + RETURN.safe); this.risen.push(seat); } return; }
      if (now - f.struckAt > POISE.rest) f.poise = Math.min(POISE.full, f.poise + POISE.perSecond * dt);
    });
    if (this.kind === 'muhur') this.press(dt, inside);
    if (this.phase === 'fight' && now >= this.until) this.finish('time');
  }

  up(seat: number): boolean { return this.fighters[seat]?.backAt === -1; }
  stunned(seat: number, now: number): boolean { return now < (this.fighters[seat]?.stunUntil ?? 0); }
  /** Düşenin dönüşüne kalan, sn. */
  wait(seat: number, now = this.now): number { const f = this.fighters[seat]; return !f || f.backAt < 0 ? 0 : Math.max(0, f.backAt - now); }
  /** Yeni doğan kendisi atarsa koruması biter. */
  expose(seat: number): void { const f = this.fighters[seat]; if (f) f.safeUntil = 0; }
  /** Koltuk el değiştirdi: yeni gelen bekleyip doğar, kimseye puan yazılmaz. */
  bench(seat: number, seconds: number): void { const f = this.fighters[seat]; if (f) { f.hp = 0; f.backAt = this.now + seconds; } }

  /** `share` atışın toplam hasarından payı. Vurulamayan kişide null. */
  strike(seat: number, by: number, blow: Blow, share: number, now: number, might = 1): Struck | null {
    const f = this.fighters[seat]; if (this.phase !== 'fight' || !f || f.backAt >= 0 || now < f.safeUntil) return null;
    const damage = tenth(Math.min(f.hp, blow.damage * share * might)), mine = this.deeds[by]; f.hp = tenth(f.hp - damage); f.struckAt = now; if (mine) mine.dealt = tenth(mine.dealt + damage);
    if (f.hp <= 0) { this.fell(seat, by, now); return { damage, hp: 0, control: 'none', seconds: 0 }; }
    const [control, seconds] = this.control(f, blow, share, now); return { damage, hp: f.hp, control, seconds };
  }
  /** Odada kimse yokken saat durur: bütün anlar ileri kayar. */
  freeze(now: number): void {
    const gap = now - this.now; this.now = now; this.until += gap;
    for (const f of this.fighters) { f.stunUntil += gap; f.guardUntil += gap; f.safeUntil += gap; f.struckAt += gap; if (f.backAt >= 0) f.backAt += gap; }
  }

  private fell(seat: number, by: number, now: number): void {
    this.fighters[seat]!.backAt = now + RETURN[this.kind]; this.deeds[seat]!.falls++; if (this.deeds[by]) this.deeds[by]!.downs++;
    if (this.kind === 'dovus') this.gain(sideOf(by), 1);
  }
  private press(dt: number, inside: readonly boolean[]): void {
    let here = 0; this.fighters.forEach((f, s) => { if (inside[s] && f.backAt < 0) here |= 1 << sideOf(s); });
    this.hold = here === 3 ? 2 : here === 0 ? -1 : here === 1 ? 0 : 1; if (this.hold !== 0 && this.hold !== 1) return;
    this.deeds.forEach((d, s) => { if (inside[s] && this.fighters[s]!.backAt < 0) d.held += dt; }); this.gain(this.hold, SEAL.perSecond * dt);
  }
  private gain(side: Side, points: number): void { this.score[side] = Math.min(this.goal, this.score[side] + points); if (this.score[side] >= this.goal) this.finish('score'); }
  private finish(end: End): void { const [a, b] = this.score; this.winner = a === b ? null : a > b ? 0 : 1; this.end = end; this.phase = 'done'; this.until = Infinity; }

  /** Düellonun `Match.control`ü ile birebir aynıdır; `rules.test.ts` ikisini yan yana yürütür. */
  private control(f: Fighter, blow: Blow, share: number, now: number): [Control, number] {
    const open = now >= f.guardUntil; if (open) f.poise -= blow.poise * share;
    if (open && f.poise <= 0) { this.lock(f, POISE.stun, now); return ['stun', POISE.stun]; }
    if (blow.freeze <= 0) return ['none', 0];
    const seconds = tenth(blow.freeze * Math.min(1, share * 2)); if (open && seconds >= 0.3) { this.lock(f, seconds, now); return ['freeze', seconds]; }
    return ['chill', CHILL];
  }
  private lock(f: Fighter, seconds: number, now: number): void { f.stunUntil = now + seconds; f.guardUntil = f.stunUntil + POISE.guard; f.poise = POISE.full; }
}
