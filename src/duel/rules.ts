/** Düellonun kuralları: tur, geri sayım, can, denge, berabere, kopma ve raunt sayısı. Saat dışarıdan gelir; ekran ve ağ bilmez. */
import { CHILL, HEALTH, PAIR_BOW, POISE, SOLO_FLIGHT, SOLO_GROUND, type Blow } from './balance';
import { ROUND_SECONDS, USUAL, fullHealth, mostRounds, roundSeconds, type Terms } from './terms';

export type Seat = 0 | 1;
export const SEATS: readonly Seat[] = [0, 1];
export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
/** `pause`: biri koptu, beklenir. `done`: maç bitti. */
export type Phase = 'lobby' | 'count' | 'fight' | 'rest' | 'pause' | 'done';
export type End = 'fall' | 'time' | 'left';

export const MATCH = {
  /** Her zamanki kurallarla. */ wins: USUAL.wins, mostRounds: mostRounds(USUAL),
  count: 3, fight: ROUND_SECONDS, rest: 4,
  /** Kopan oyuncu bu kadar beklenir, sn. */ wait: 15,
  /** Buluta düşmenin bedeli ve düşenin elinde kalan en az can. */ fallCost: 6, least: 1,
  /** İlk düşüşten sonra yoldaki vuruşların beklendiği süre: ikisi de düşerse berabere. */ lastBreath: 0.25,
} as const;

export interface Fighter {
  hp: number; poise: number;
  /** Sersem ya da donuk olduğu ve yeni kilide kapalı olduğu anlar. */ stunUntil: number; guardUntil: number; chillUntil: number;
  struckAt: number; present: boolean; leftAt: number;
}
export type Control = 'none' | 'stun' | 'freeze' | 'chill';
export interface Struck { seat: Seat; damage: number; hp: number; control: Control; seconds: number }

const fresh = (hp = HEALTH): Fighter => ({ hp, poise: POISE.full, stunUntil: 0, guardUntil: 0, chillUntil: 0, struckAt: -Infinity, present: true, leftAt: 0 });
/** Can onda bire yuvarlanır: iki ekranda aynı sayı yazar. */
const tenth = (x: number): number => Math.round(x * 10) / 10;

export class Match {
  phase: Phase = 'lobby';
  /** Süren evrenin bittiği an. */ until = Infinity;
  round = 0;
  readonly wins: [number, number] = [0, 0];
  readonly fighters: [Fighter, Fighter] = [fresh(), fresh()];
  /** Son raundun kazananı; berabere null. */ last: Seat | null = null;
  winner: Seat | null = null;
  end: End | null = null;
  /** Dövüşten kalan süre; duraklama ve geri sayım bunu harcamaz. */
  private left = 0;
  private terms: Terms = USUAL;
  private held: { phase: Phase; left: number } | null = null;
  private fallAt = Infinity;
  private now = 0;

  /** İki oyuncu da hazır: maç bu kurallarla baştan başlar. */
  start(now: number, terms: Terms = USUAL): void {
    this.now = now; this.terms = terms; this.wins[0] = this.wins[1] = 0; this.round = 0; this.winner = this.last = null; this.end = null;
    this.open();
  }

  tick(now: number): void {
    const dt = Math.max(0, now - this.now); this.now = now;
    if (this.phase === 'pause') { this.expire(); return; }
    if (this.phase === 'fight') {
      this.recover(dt);
      if (now >= this.fallAt + MATCH.lastBreath || this.fighters.every((f) => f.hp <= 0)) { this.close('fall'); return; }
      if (now >= this.until && this.fallAt === Infinity) this.close('time');
    } else if (now >= this.until) {
      if (this.phase === 'count') this.enter('fight', this.left);
      else if (this.phase === 'rest') this.open();
    }
  }

  /** `share` atışın toplam hasarından payı. Raunt sürmüyorsa ya da vurulan düşmüşse null. `might` yalnız hasarı değiştirir. */
  strike(seat: Seat, blow: Blow, share: number, now: number, might = 1): Struck | null {
    const f = this.fighters[seat];
    if (this.phase !== 'fight' || f.hp <= 0) return null;
    if (this.terms.fly && this.terms.arms === 2 && blow.weapon === 'bow') might *= PAIR_BOW;
    if (this.terms.arms === 1 && blow.weapon) might *= (this.terms.fly ? SOLO_FLIGHT : SOLO_GROUND)[blow.weapon];
    const damage = tenth(Math.min(f.hp, blow.damage * share * might));
    f.hp = tenth(f.hp - damage); f.struckAt = now;
    if (f.hp <= 0) { this.fallAt = Math.min(this.fallAt, now); return { seat, damage, hp: 0, control: 'none', seconds: 0 }; }
    const [control, seconds] = this.control(f, blow, share, now);
    return { seat, damage, hp: f.hp, control, seconds };
  }

  /** Buluta düşen: küçük bir pay gider ama kimse bundan ölmez. */
  tumble(seat: Seat): { damage: number; hp: number } | null {
    const f = this.fighters[seat]; if (this.phase !== 'fight' || f.hp <= MATCH.least) return null;
    const damage = tenth(Math.min(MATCH.fallCost, f.hp - MATCH.least)); f.hp = tenth(f.hp - damage); return { damage, hp: f.hp };
  }

  stunned(seat: Seat, now: number): boolean { return now < this.fighters[seat].stunUntil; }

  leave(seat: Seat, now: number): void {
    const f = this.fighters[seat]; if (!f.present) return;
    f.present = false; f.leftAt = now;
    if (this.phase === 'lobby' || this.phase === 'done') return;
    if (this.phase !== 'pause') { this.held = { phase: this.phase, left: this.phase === 'fight' ? Math.max(0, this.until - now) : this.left }; this.phase = 'pause'; }
    this.until = Math.min(...this.fighters.filter((x) => !x.present).map((x) => x.leftAt)) + MATCH.wait;
  }
  /** Giden bilerek gitti: beklenmez. */
  yield(seat: Seat, now: number): void { this.leave(seat, now); if (this.phase === 'pause') this.until = now; }
  /** Dönünce dövüş geri sayımla kaldığı yerden sürer; canlar durur. */
  back(seat: Seat, now: number): void {
    const f = this.fighters[seat]; if (f.present) return;
    f.present = true; this.now = now;
    if (this.phase !== 'pause') return;
    const gone = this.fighters.find((x) => !x.present); if (gone) { this.until = gone.leftAt + MATCH.wait; return; }
    const { phase, left } = this.held!; this.held = null; this.left = left;
    if (phase === 'rest') this.enter('rest', MATCH.rest); else this.enter('count', MATCH.count);
  }

  private open(): void {
    this.round++; this.left = roundSeconds(this.terms); this.fallAt = Infinity; this.end = null;
    for (const f of this.fighters) Object.assign(f, fresh(fullHealth(this.terms)), { present: f.present, leftAt: f.leftAt });
    this.enter('count', MATCH.count);
  }
  private enter(phase: Phase, seconds: number): void {
    this.phase = phase; this.until = this.now + seconds;
    if (phase === 'count') for (const f of this.fighters) f.stunUntil = f.chillUntil = 0;
  }
  private close(end: End): void {
    const [a, b] = this.fighters; this.end = end;
    this.last = a.hp === b.hp ? null : a.hp > b.hp ? 0 : 1;
    if (this.last !== null) this.wins[this.last]++;
    const top = Math.max(...this.wins);
    if (top < this.terms.wins && this.round < mostRounds(this.terms)) { this.enter('rest', MATCH.rest); return; }
    this.finish(this.wins[0] === this.wins[1] ? null : this.wins[0] > this.wins[1] ? 0 : 1, end);
  }
  private finish(winner: Seat | null, end: End): void { this.winner = winner; this.end = end; this.phase = 'done'; this.until = Infinity; }
  /** Bekleme dolunca odada kalan kazanır; ikisi de yoksa kimse. */
  private expire(): void {
    if (this.now < this.until) return;
    const [a, b] = this.fighters; this.held = null;
    this.finish(a.present === b.present ? null : a.present ? 0 : 1, 'left');
  }

  private recover(dt: number): void {
    for (const f of this.fighters) if (this.now - f.struckAt > POISE.rest) f.poise = Math.min(POISE.full, f.poise + POISE.perSecond * dt);
  }
  private control(f: Fighter, blow: Blow, share: number, now: number): [Control, number] {
    const open = now >= f.guardUntil;
    if (open) f.poise -= blow.poise * share;
    if (open && f.poise <= 0) { this.lock(f, POISE.stun, now); return ['stun', POISE.stun]; }
    if (blow.freeze <= 0) return ['none', 0];
    // Çok vuruşlu buzda ilk değen dondurur; küçük kırıntı yalnız ağırlaştırır.
    const seconds = tenth(blow.freeze * Math.min(1, share * 2));
    if (open && seconds >= 0.3) { this.lock(f, seconds, now); return ['freeze', seconds]; }
    f.chillUntil = now + CHILL; return ['chill', CHILL];
  }
  private lock(f: Fighter, seconds: number, now: number): void { f.stunUntil = now + seconds; f.guardUntil = f.stunUntil + POISE.guard; f.poise = POISE.full; }
}
