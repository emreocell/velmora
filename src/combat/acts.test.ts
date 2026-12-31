import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SpellCast, SpellDef } from '../contracts';
import { Act, warmActs } from './act';
import { ATTACK_ACTS, HELD_ACTS, STRIKE_ACTS } from './attacks';
import { PLUNGES, REACTIONS, SPELLS } from './balance';
import { ACTS, REACTION_CASTS, REACTION_IDS } from './book';
import { disposePools, poolOf } from './pool';
import { atRank } from './spells/mastery';
import { GATHERING, HELD_SPELLS } from './spells/held';
import { disposeStorm } from './spells/staff-storm';
import { Puppet, fingerprint, stubCanvas, testWorld, watchLeaks } from './testkit';

const STEP = 1 / 30;
const GAP = { sword: 2.5, staff: 12, bow: 16 };
/** Göğün Hükmü'nün bulutu ancak bu sürede dağılır, sn */
const LONGEST = 30;

interface Subject { id: string; gap: number; impactAt: number; cast: SpellDef['cast'] }
const SUBJECTS: Subject[] = [
  ...[...ACTS, ...STRIKE_ACTS].map((s) => ({ id: s.id, gap: s.id in PLUNGES ? GAP.sword : GAP[s.weapon], impactAt: s.impactAt, cast: s.cast })),
  ...HELD_SPELLS.map((s) => ({ id: s.id, gap: GAP[s.weapon], impactAt: s.impactAt, cast: s.cast })),
  ...REACTION_CASTS.map((s, i) => ({ id: REACTION_IDS[i]!, gap: 12, impactAt: REACTIONS[REACTION_IDS[i]!].impactAt, cast: s.cast })),
];

const world = (gap: number) => { const w = testWorld(); w.units.push(new Puppet('yakın', new Vector3(0, 0, -gap)), new Puppet('uzak', new Vector3(1.5, 0, -gap - 1))); return w; };
const aimAt = (gap: number, seed: number): SpellCast => ({ origin: new Vector3(), target: new Vector3(0, 0, -gap), dir: new Vector3(0, 0, -1), seed, power: 1 });
/** Vuruşun biraz sonrasına dek; izlenimi alır, sonra sonuna kadar yürütür. */
const run = (s: Subject, seed: number) => {
  const w = world(s.gap), act = s.cast(w.ctx, aimAt(s.gap, seed)); let t = 0;
  for (; t < s.impactAt + 0.4; t += STEP) act.update(STEP); const print = fingerprint(w.ctx.scene);
  for (; t < LONGEST && !act.done; t += STEP) act.update(STEP); return { ...w, act, print };
};

describe('büyüler, mühürler, tepkimeler ve temel saldırılar', () => {
  beforeAll(stubCanvas);
  it('ilk usta atışı hazır diskleri kullanır, boyu üst üste ya da sonraki atışa geçmez', () => {
    const { ctx } = world(12), fire = ACTS.find(d => d.id === 'staff-fire')!;
    const cast = (rank: number) => atRank(fire, rank).cast(ctx, aimAt(12, 3));
    warmActs(ctx, [fire], false);
    const parts = poolOf(ctx).group.children, count = parts.length;
    const wide = cast(4), discs = parts.filter(o => o.scale.x === 1.16);
    expect(discs).toHaveLength(2);
    expect(parts).toHaveLength(count);
    const top = cast(5);
    expect(parts.filter(o => o.scale.x === 1.38)).toHaveLength(2);
    expect(discs.every(o => o.scale.x === 1.16)).toBe(true);
    wide.dispose();
    const plain = cast(1);
    expect(discs.every(o => o.scale.equals(new Vector3(1, 1, 1)))).toBe(true);
    plain.dispose(); top.dispose(); disposePools(ctx);
  });
  it('alan sorgusu kendi listesini yeniler, iç içe vuruşlar hedef atlamaz', () => {
    const { ctx, units } = world(2), aim = aimAt(2, 3), one = () => new Act(ctx, aim, 'staff-fire', SPELLS['staff-fire'], () => () => {});
    const a = one(), b = one(), seen: string[] = [];
    const first = a.around(aim.target);
    expect(first).toEqual(units); expect(b.around(aim.target)).not.toBe(first);
    units[0]!.hit = () => { seen.push('a'); b.around(aim.target); };
    units[1]!.hit = () => { seen.push('b'); };
    a.blast(aim.target); expect(seen).toEqual(['a', 'b']);
    units.pop(); const next = a.around(aim.target);
    expect(next).toEqual(units); expect(next === first).toBe(true);
    a.dispose(); b.dispose(); disposePools(ctx);
  });
  it.each(SUBJECTS)('$id: aynı tohum aynı sonuç, başka tohum başka resim', (s) => {
    const a = run(s, 5), b = run(s, 5), c = run(s, 6);
    expect(a.log).toEqual(b.log); expect(a.print).toBe(b.print); expect(a.print).not.toBe(c.print);
  });
  it.each(SUBJECTS)('$id: vurur, duyurur, ses çıkarır ve göğü bulduğu gibi bırakır', (s) => {
    const { units, events, log, act, ctx } = run(s, 1);
    expect(units[0]!.taken).toBeGreaterThan(0); expect(events.has('spell:impact')).toBe(true); expect(log.some((l) => l.startsWith('ses:'))).toBe(true);
    expect(act.done).toBe(true); expect(ctx.atmosphere.darken).toBeCloseTo(0);
  });
  it.each(SUBJECTS.filter((s) => s.impactAt > 0.1))('$id: inmeden bozulursa kimseye değmez', (s) => {
    const w = world(s.gap), act = s.cast(w.ctx, aimAt(s.gap, 1)); act.update(STEP); act.cancel();
    for (let t = 0; t < 1; t += STEP) act.update(STEP);
    expect(act.done).toBe(true); expect(w.units[0]!.taken).toBe(0);
  });
  it.each([...HELD_ACTS, ...Object.values(GATHERING)].map((s) => ({ id: s.id, cast: s.cast })))('$id: düşen bedeni izler, kimseye vurmaz, bırakılınca söner', (s) => {
    const w = world(3), cast = aimAt(3, 1), act = s.cast(w.ctx, cast); cast.origin.y = 12; for (let t = 0; t < 1.5; t += STEP) { cast.origin.y -= 10 * STEP; act.update(STEP); } expect(act.done).toBe(false);
    act.cancel(); for (let t = 0; t < 1; t += STEP) act.update(STEP); expect(act.done).toBe(true); expect(w.units[0]!.taken).toBe(0); expect(w.log.some((l) => l.startsWith('ses:'))).toBe(true);
  });
  it('havuz ısındıktan sonra büyümez, bırakılınca ekran kartında bir şey kalmaz', () => {
    const { ctx } = testWorld(), all = [...ACTS, ...ATTACK_ACTS, ...REACTION_CASTS, ...Object.values(GATHERING), ...HELD_SPELLS]; warmActs(ctx, all);
    const parts = (): number => { let n = 0; ctx.scene.traverse(() => { n++; }); return n; }, before = parts(), left = watchLeaks(ctx.scene); expect(left()).toBeGreaterThan(20);
    for (const s of all) for (let i = 0; i < 2; i++) { const act = s.cast(ctx, aimAt(8, i)); act.update(STEP); act.update(STEP); act.dispose(); }
    expect(parts()).toBe(before); disposePools(ctx); disposeStorm(ctx); expect(left()).toBe(0); expect(ctx.scene.children).toHaveLength(0);
  });
});
