import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { BLOWS, HEALTH } from '../duel/balance';
import { MATCH, Match } from '../duel/rules';
import { FALLS, RETURN, SEAL, TEAM } from './balance';
import { Clash } from './rules';

const KILL = { damage: HEALTH, poise: 0, freeze: 0 }, NONE = [false, false, false, false];
const run = (c: Clash, from: number, seconds: number, inside: readonly boolean[] = NONE): number => { const end = from + seconds; for (let t = from; t < end; t += 0.02) c.tick(t, inside); c.tick(end, inside); return end; };
const fighting = (kind: 'dovus' | 'muhur' = 'dovus', people: 4 | 6 = 4): [Clash, number] => { const c = new Clash(); c.start(0, kind, people); return [c, run(c, 0, TEAM.count + 0.01)]; };
/** Korunması bitmiş koltuğu tek vuruşta düşürür. */
const fell = (c: Clash, seat: number, by: number, t: number): number => { const at = run(c, t, RETURN.safe + 0.1); expect(c.strike(seat, by, KILL, 1, at)?.hp).toBe(0); return at; };

describe('takım kuralları', () => {
  it('geri sayımda vurulmaz; düşen rakip takıma yazar, bekler ve dolu canla döner', () => {
    const c = new Clash(); c.start(0, 'dovus', 4); expect(c.strike(1, 0, KILL, 1, 1)).toBeNull();
    let t = fell(c, 1, 0, run(c, 0, TEAM.count + 0.01)); expect(c.score).toEqual([1, 0]); expect(c.up(1)).toBe(false); expect(c.strike(1, 0, KILL, 1, t)).toBeNull();
    t = run(c, t, RETURN.dovus - 0.1); expect(c.up(1)).toBe(false); t = run(c, t, 0.2); expect(c.up(1)).toBe(true); expect(c.fighters[1]!.hp).toBe(HEALTH);
    expect(c.strike(1, 0, KILL, 1, t)).toBeNull(); t = run(c, t, RETURN.safe); expect(c.strike(1, 0, KILL, 0.1, t)).not.toBeNull();
  });
  it('kendisi atan, dönüş korumasını bozar', () => {
    const [c, start] = fighting(); const t = run(c, fell(c, 1, 0, start), RETURN.dovus + 0.1); expect(c.strike(1, 0, KILL, 0.1, t)).toBeNull(); c.expose(1); expect(c.strike(1, 0, KILL, 0.1, t)).not.toBeNull();
  });
  it.each([4, 6] as const)('%s kişide yeterince düşüren takım kazanır', (people) => {
    let [c, t] = fighting('dovus', people); for (let k = 0; k < FALLS[people]; k++) { t = run(c, t, RETURN.dovus + 0.1); t = fell(c, 1, 0, t); }
    expect(c).toMatchObject({ phase: 'done', winner: 0, end: 'score' });
  });
  it('süre dolunca puanı çok olan alır, eşitse berabere', () => {
    const [even, a] = fighting(); run(even, a, TEAM.fight + 0.1); expect(even).toMatchObject({ phase: 'done', winner: null, end: 'time' });
    let [c, t] = fighting(); t = fell(c, 0, 3, t); run(c, t, TEAM.fight); expect(c).toMatchObject({ winner: 1, end: 'time', score: [0, 1] });
  });
  it('mühür: rakipsiz takım puan alır, ikisi içerideyken durur, boşken kimseye yazmaz', () => {
    let [c, t] = fighting('muhur'); t = run(c, t, 2, [true, false, false, false]); expect(c.hold).toBe(0); expect(c.score[0]).toBeCloseTo(2 * SEAL.perSecond, 0);
    const had = c.score[0]; t = run(c, t, 2, [true, true, false, false]); expect(c.hold).toBe(2); expect(c.score[0] - had).toBeLessThan(0.1);
    t = run(c, t, 2); expect(c.hold).toBe(-1); expect(c.score[0] - had).toBeLessThan(0.1); expect(c.score[1]).toBe(0);
    run(c, t, SEAL.points / SEAL.perSecond + 1, [false, true, false, true]); expect(c).toMatchObject({ phase: 'done', winner: 1, end: 'score' }); expect(c.score[1]).toBe(SEAL.points);
  });
  it('mühürde düşen çemberi tutmaz ve düşürmek puan yazmaz', () => {
    let [c, t] = fighting('muhur'); t = fell(c, 1, 0, t); run(c, t, 1, [false, true, false, false]); expect(c.hold).toBe(-1); expect(c.score).toEqual([0, 0]);
  });
  it('hesap: vuran, düşüren ve mühürde duran ayrı ayrı sayılır', () => {
    let [c, t] = fighting('muhur'); t = run(c, t, 1, [true, false, false, false]); fell(c, 1, 2, t);
    expect(c.deeds[2]).toMatchObject({ dealt: HEALTH, downs: 1 }); expect(c.deeds[1]!.falls).toBe(1); expect(c.deeds[0]!.held).toBeCloseTo(1, 1);
  });
});

describe('beden hesabı düellonunkiyle aynıdır', () => {
  it.each([7, 8, 9])('rastgele vuruş dizisinde can, kilit ve süre birebir tutar (%s)', (seed) => {
    const rng = createRng(seed), ids = Object.keys(BLOWS), m = new Match(), c = new Clash(), kinds = new Set<string>(); m.start(0); c.start(0, 'muhur', 4); let t = 0; for (; t < MATCH.count + 0.1; t += 0.02) { m.tick(t); c.tick(t, NONE); }
    for (let k = 0; k < 4000 && m.fighters[1].hp > 0; k++) {
      t += 0.02; m.tick(t); c.tick(t, NONE); if (rng.next() > 0.08) continue;
      const blow = BLOWS[ids[Math.floor(rng.next() * ids.length)]!]!, share = rng.range(0.05, 0.5), a = m.strike(1, { ...blow, damage: blow.damage * 0.2 }, share, t)!, b = c.strike(1, 0, { ...blow, damage: blow.damage * 0.2 }, share, t)!;
      expect([b.damage, b.hp, b.control, b.seconds]).toEqual([a.damage, a.hp, a.control, a.seconds]); kinds.add(a.control);
      expect(c.stunned(1, t + 0.1)).toBe(m.stunned(1, t + 0.1));
    }
    expect(m.fighters[1].hp).toBe(0); expect(kinds.size).toBeGreaterThan(2);
  });
});
