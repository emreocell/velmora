import { describe, expect, it } from 'vitest';
import { ROWS } from '../duel/balance';
import { Judge } from '../duel/judge';
import { DEFAULT_GEAR, type Cast, type Pose, type Triple } from '../duel/protocol';
import { SPREAD } from './balance';
import { Tab, preyOf } from './judge';

const STEP = 1 / 30;
const pose = (t: number, p: Triple): Pose => ({ t, p, v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 });
const cast = (n: number, id: string, t: number, a: Triple): Cast => ({ n, id, seed: 1, o: [0, 0, 0], a, d: [0, 0, -1], pw: 1, t, lag: 0 });
const judge = (): Judge => { const j = new Judge({ ...DEFAULT_GEAR }); j.begin(0, true); return j; };
const still = (p: Triple) => (): Triple => p;
/** Hepsi 1. saniyeden `until`e dek verilen yolda yürür. */
const walk = (paths: readonly [Judge, (t: number) => Triple][], until: number): void => { for (let t = 1; t <= until; t += STEP) for (const [j, at] of paths) j.place(pose(t, at(t)), t); };

describe('hakemin takım uzatması', () => {
  const land = 1 + ROWS['staff-fire']!.impactAt, end = land + 0.3, at = land + 0.1;
  const caster = (): Judge => { const me = judge(); me.place(pose(1, [0, 0, 0]), 1); expect(me.cast(cast(1, 'staff-fire', 1, [0, 0, -10]), 1)).not.toBeNull(); return me; };
  const purse = (): { spent: number } => ({ spent: 0 });

  it('çember avını kovalar: avın yanındaki yanar, eski yerde duran yanmaz', () => {
    const me = caster(), prey = judge(), beside = judge(), behind = judge(), run = (t: number): Triple => [Math.max(0, t - 1) * 9, 0, -10];
    walk([[prey, run], [beside, (t) => [run(t)[0] + 4, 0, -10]], [behind, still([-4, 0, -10])]], end);
    expect(me.claim(1, 1, at, beside, end, { purse: purse(), prey })).toBe(1);
    expect(me.claim(1, 1, at, behind, end, { purse: purse(), prey })).toBe(0);
    expect(me.claim(1, 1, at, behind, end, { purse: purse(), prey: behind })).toBe(1);
  });
  it('avı olmayan çember nişan noktasında kalır', () => {
    const me = caster(), runner = judge(), waiting = judge(); walk([[runner, (t) => [Math.max(0, t - 1) * 16, 0, -10]], [waiting, still([1, 0, -10])]], end);
    expect(me.claim(1, 1, at, runner, end, { purse: purse(), prey: null })).toBe(0);
    expect(me.claim(1, 1, at, waiting, end, { purse: purse(), prey: null })).toBe(1);
  });
  it('pay kurban başınadır; kese verilmezse düellodaki gibi tektir', () => {
    const me = judge(), a = judge(), b = judge(); me.place(pose(1, [0, 0, 0]), 1); me.cast(cast(1, 'staff-shot', 1, [0, 0, -8]), 1); walk([[a, still([0, 0, -8])], [b, still([1, 0, -8])]], 1.4);
    const one = purse(), two = purse();
    expect(me.claim(1, 1, 1.3, a, 1.4, { purse: one })).toBe(1); expect(me.claim(1, 1, 1.3, b, 1.4, { purse: two })).toBe(1);
    expect(me.claim(1, 1, 1.3, a, 1.4, { purse: one })).toBeLessThan(0.2);
    expect(me.claim(1, 1, 1.3, a, 1.4)).toBe(1); expect(me.claim(1, 1, 1.3, b, 1.4)).toBeLessThan(0.2);
  });
  it('yerdeki dost izi tepkimeye sayılır', () => {
    const me = judge(), mate = judge(), foe = judge(); for (const j of [me, mate]) j.place(pose(1, [0, 0, 0]), 1);
    mate.cast(cast(1, 'staff-fire', 1, [0, 0, -8]), 1); me.cast(cast(1, 'staff-wind', 1.1, [0, 0, -8]), 1.1);
    expect(me.cast(cast(2, 'fire-wind', 2, [0, 0, -8]), 2, foe)).toBeNull();
    expect(me.cast(cast(3, 'fire-wind', 2, [0, 0, -8]), 2, foe, undefined, mate)).not.toBeNull();
  });
});

describe('hedef ve pay', () => {
  it('av, atış anında nişana en yakın olandır; ayakta olmayan ve yeri bilinmeyen seçilmez', () => {
    const near = judge(), far = judge(), blank = judge(); near.place(pose(1, [2, 0, -10]), 1); far.place(pose(1, [9, 0, -10]), 1);
    const c = cast(1, 'staff-fire', 1, [0, 0, -10]);
    expect(preyOf(c, [null, far, null, near, null, blank])).toBe(3);
    expect(preyOf(c, [null, far, null, null, null, blank])).toBe(1);
    expect(preyOf(c, [null, null])).toBe(-1); expect(preyOf(cast(1, 'bow-shot', 1, [0, 0, -10]), [near])).toBe(-1);
  });
  it('ilk değen tam, sonrakiler azalan payla vurulur; sıra değişmez', () => {
    const tab = new Tab(-1); expect(tab.part(3)).toBe(1); expect(tab.part(1)).toBe(SPREAD); expect(tab.part(3)).toBe(1);
    expect(tab.purse(1)).toBe(tab.purse(1)); expect(tab.purse(1)).not.toBe(tab.purse(3));
  });
});
