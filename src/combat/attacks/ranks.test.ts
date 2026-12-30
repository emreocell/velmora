import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CHARGED_ACTS, CHARGING, PLUNGE_ACTS, PLUNGE_FALLS, type Four } from '.';
import type { SpellCast, SpellDef, Weapon } from '../../contracts';
import { CHARGED, PLUNGES } from '../balance';
import { Puppet, fingerprint, stubCanvas, testWorld } from '../testkit';

const STEP = 1 / 30;
const LONGEST = 12;
/** Dağılım değişebilir, toplam en çok bu kadar oynar */
const SWAY = 0.1;
const GAP: Record<Weapon, number> = { sword: 2.2, staff: 9, bow: 9 };
const WEAPONS = ['sword', 'staff', 'bow'] as const;

interface Row { id: string; weapon: Weapon; gap: number; four: Four<SpellDef> }
const row = (weapon: Weapon, gap: number, four: Four<SpellDef>): Row => ({ id: four[0].id, weapon, gap, four });
const STRIKES: Row[] = WEAPONS.flatMap((w) => [...CHARGED_ACTS[w].map((four) => row(w, GAP[w], four)), row(w, 1.6, PLUNGE_ACTS[w])]);
const HOLDS: Row[] = WEAPONS.flatMap((w) => [row(w, 3, CHARGING[w]), row(w, 3, PLUNGE_FALLS[w])]);

const cast = (gap: number): SpellCast => ({ origin: new Vector3(), target: new Vector3(0, 0, -gap), dir: new Vector3(0, 0, -1), seed: 3, power: 1 });
const play = (def: SpellDef, gap: number, until: number) => {
  const w = testWorld(), foe = new Puppet('hedef', new Vector3(0, 0, -gap)); w.units.push(foe); const act = def.cast(w.ctx, cast(gap)); let t = 0, first = Infinity;
  for (; t < until; t += STEP) { act.update(STEP); if (foe.taken && first === Infinity) first = t; } const print = fingerprint(w.ctx.scene); for (; t < LONGEST && !act.done; t += STEP) act.update(STEP); act.dispose();
  return { print, taken: foe.taken, first };
};

describe('silah kademeleri', () => {
  beforeAll(stubCanvas);
  it.each([...STRIKES, ...HOLDS])('$id: dört kademenin sahnesi ve resmi ayrıdır', ({ four, gap }) => {
    expect(new Set(four.map((s) => play(s, gap, s.impactAt === Infinity ? 1 : s.impactAt + 0.5).print)).size).toBe(4);
  });
  it.each(STRIKES)('$id: kimlik, an ve süre kademeyle değişmez', ({ four, id }) => {
    const base = { ...CHARGED, ...PLUNGES }[id as keyof typeof CHARGED]; for (const s of four) expect(s).toMatchObject({ id, impactAt: base.impactAt, duration: base.duration });
  });
  it.each(STRIKES)('$id: tek hedefe toplam hasar kademeler arasında korunur', ({ four, gap }) => {
    const [base, ...rest] = four.map((s) => play(s, gap, 0).taken); expect(base).toBeGreaterThan(0); for (const taken of rest) { expect(taken).toBeLessThanOrEqual(base! * (1 + SWAY)); expect(taken).toBeGreaterThanOrEqual(base! * (1 - SWAY)); }
  });
  it.each(STRIKES)('$id: ilk vuruş hiçbir kademede gecikmez', ({ four, gap }) => {
    const [base, ...rest] = four.map((s) => play(s, gap, 1).first); for (const first of rest) expect(Math.abs(first - base!)).toBeLessThanOrEqual(STEP * 4);
  });
});
