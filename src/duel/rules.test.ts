import { describe, expect, it } from 'vitest';
import { REACTIONS } from '../combat/balance';
import { BLOWS, HEALTH, POISE, ROWS, type Blow } from './balance';
import { MATCH, Match, other, type Seat } from './rules';

const KILL: Blow = { damage: HEALTH, poise: 0, freeze: 0 }, ICE: Blow = { damage: 1, poise: 0, freeze: 0.9 }, HEAVY: Blow = { damage: 1, poise: POISE.full, freeze: 0 };
const run = (m: Match, from: number, seconds: number): number => { const end = from + seconds; for (let t = from; t < end; t += 0.02) m.tick(t); m.tick(end); return end; };
/** Geri sayımı geçmiş maç ve o anki saat. */
const fighting = (): [Match, number] => { const m = new Match(); m.start(0); return [m, run(m, 0, MATCH.count + 0.01)]; };
const fell = (m: Match, seat: Seat, t: number): number => { m.strike(seat, KILL, 1, t); return run(m, t, MATCH.lastBreath + 0.05); };

describe('düello kuralları', () => {
  it('geri sayımda vurulmaz, sonra dövüş başlar', () => {
    const m = new Match(); m.start(0);
    expect(m.strike(1, KILL, 1, 1)).toBeNull();
    run(m, 0, MATCH.count + 0.01); expect(m.phase).toBe('fight');
  });
  it('iki raunt alan kazanır, canlar her raunt dolar', () => {
    let [m, t] = fighting();
    t = fell(m, 1, t); expect(m.wins).toEqual([1, 0]); expect(m.phase).toBe('rest');
    t = run(m, t, MATCH.rest + MATCH.count + 0.1); expect(m.phase).toBe('fight'); expect(m.fighters[1].hp).toBe(HEALTH);
    fell(m, 1, t); expect(m.phase).toBe('done'); expect(m.winner).toBe(0);
  });
  it('son nefeste ikisi de düşerse berabere sayılır ve raunt kimseye yazılmaz', () => {
    const [m, t] = fighting();
    m.strike(0, KILL, 1, t); m.tick(t + 0.1); m.strike(1, KILL, 1, t + 0.1); m.tick(t + 0.12);
    expect(m.last).toBeNull(); expect(m.wins).toEqual([0, 0]); expect(m.phase).toBe('rest');
  });
  it('beş berabere raunt maçı berabere kapatır', () => {
    let [m, t] = fighting();
    for (let i = 0; i < MATCH.mostRounds; i++) { m.strike(0, KILL, 1, t); m.strike(1, KILL, 1, t); t = run(m, t, MATCH.rest + MATCH.count + 0.1); }
    expect(m.phase).toBe('done'); expect(m.winner).toBeNull(); expect(m.round).toBe(MATCH.mostRounds);
  });
  it('süre dolunca canı çok olan alır', () => {
    const [m, t] = fighting(); m.strike(0, HEAVY, 1, t); run(m, t, MATCH.fight + 0.1);
    expect(m.end).toBe('time'); expect(m.last).toBe(1);
  });
  it('art arda ağır vuruş ve buz kilitlemez', () => {
    const [m, t] = fighting(); let locked = 0;
    for (let i = 0; i < 80; i++) { const at = t + i * 0.1; m.tick(at); m.strike(0, i % 2 ? HEAVY : ICE, 0.5, at); if (m.stunned(0, at + 0.05)) locked += 0.1; }
    expect(locked).toBeLessThan(8 * 0.3); expect(locked).toBeGreaterThan(0.3);
  });
  it('kopan oyuncu 15 saniye beklenir; dönerse dövüş kaldığı canla sürer', () => {
    let [m, t] = fighting(); m.strike(0, HEAVY, 1, t); const { hp } = m.fighters[0];
    m.leave(1, t); expect(m.phase).toBe('pause'); t = run(m, t, MATCH.wait - 1); m.back(1, t); expect(m.phase).toBe('count');
    run(m, t, MATCH.count + 0.05); expect(m.phase).toBe('fight'); expect(m.fighters[0].hp).toBe(hp);
  });
  it('dönmezse kalan kazanır, ikisi de yoksa kimse', () => {
    for (const both of [false, true]) {
      const [m, t] = fighting(); m.leave(1, t); if (both) m.leave(0, t + 1); run(m, t, MATCH.wait + 0.1);
      expect(m.phase).toBe('done'); expect(m.end).toBe('left'); expect(m.winner).toBe(both ? null : 0);
    }
  });
  it('koltuklar simetriktir', () => { for (const s of [0, 1] as const) { const [m, t] = fighting(); fell(m, s, t); expect(m.last).toBe(other(s)); } });
});

describe('düello dengesi', () => {
  it('her satırın karşılığı var ve tek vuruş kimseyi yarıdan fazla götürmez', () => {
    expect(Object.keys(BLOWS).sort()).toEqual(Object.keys(ROWS).sort());
    for (const [id, b] of Object.entries(BLOWS)) { expect(b.damage, id).toBeGreaterThan(0); expect(b.damage, id).toBeLessThanOrEqual(HEALTH / 2); expect(b.freeze, id).toBeLessThan(1.2); }
    expect(Object.keys(REACTIONS).every((id) => id in BLOWS)).toBe(true);
  });
});
