import { describe, expect, it } from 'vitest';
import { advance, initialState, isPast } from './machine';
import { LINES, QUESTS } from './quests';
import { OUTFITS } from '../player/outfits';
import { GEAR, REWARDS, ROBES, TOP_TIER, earned, isEarned, nextOf, stepAt, tierOf, type Gift } from './rewards';
import type { LineId, StoryState } from './types';

const WEAPONS = ['sword', 'staff', 'bow'] as const, GIFTS: Gift[] = [...WEAPONS, 'cape'];
const ORDERS: LineId[][] = LINES.flatMap((a) => LINES.filter((b) => b !== a).map((b) => [a, b, LINES.find((c) => c !== a && c !== b)!]));
const LONGEST = 90;

/** Zorunlu yolu tek tek yürür; her adımdan sonraki durumu verir. */
function* walk(order: LineId[]): Generator<StoryState> {
  let s = initialState();
  yield s;
  for (const id of ['herbs', 'spark', 'sentinel', 'drawing', ...order, 'tide', 'heart']) {
    const { steps } = QUESTS.find((q) => q.id === id)!;
    while ((s.step[id as LineId] ?? 0) < steps.length) {
      const { when } = steps[s.step[id as LineId] ?? 0]!;
      s = advance(s, when).state;
      yield s;
    }
  }
}

describe('ödüller', () => {
  it('her ödülün adımı vardır', () => {
    for (const r of REWARDS) expect(stepAt(r), r.step).toBeGreaterThanOrEqual(0);
    for (const g of GIFTS) expect(REWARDS.filter((r) => r.gift === g).length).toBe(TOP_TIER - 1);
    expect(REWARDS.filter((r) => r.gift === 'cape').map((r) => r.step)).toEqual(['observatory.meet', 'windteeth.crane', 'ashcrown']); expect(ROBES.length).toBe(OUTFITS.length);
  });

  it.each(ORDERS)('%s → %s → %s: ödüller, kıyafetler hep aynı sırayla, tek tek gelir, son koruyucudan önce tamamdır', (...order) => {
    const last = QUESTS.find((q) => q.id === 'heart')!.steps.findIndex((s) => s.say === 'ashcrown.odaVoice');
    let before = 0; const robes: string[] = [];
    for (const s of walk(order)) {
      const now = earned(s);
      expect(now.length - before).toBeLessThanOrEqual(1);
      for (const r of now) if (r.gift === 'staff' || r.gift === 'bow') expect(s.flags).toContain('unlock.flight');
      if (isPast(s, 'heart', last - 1)) { for (const g of GIFTS) expect(tierOf(s, g)).toBe(TOP_TIER); }
      for (const r of now) if (r.gift === 'cape' && !robes.includes(r.step)) robes.push(r.step);
      before = now.length;
    }
    expect(before).toBe(REWARDS.length); expect(robes).toEqual(REWARDS.filter((r) => r.gift === 'cape').map((r) => r.step));
  });

  it('her bölgenin görevi en az bir ödül getirir', () => {
    for (const id of ['sentinel', 'drawing', 'wind', 'root', 'frost', 'tide', 'heart']) expect(REWARDS.some((r) => r.quest === id), id).toBe(true);
  });

  it('sıradaki ödül açık görevden seçilir, parça tamamsa yoktur', () => {
    const start = initialState();
    for (const g of GIFTS) expect(nextOf(start, g, ['herbs'])?.gift).toBe(g);
    expect(nextOf(start, 'bow', ['frost'])?.quest).toBe('frost');
    const states = [...walk(ORDERS[0]!)], end = states[states.length - 1]!;
    for (const g of GIFTS) expect(nextOf(end, g, [])).toBeNull();
    for (const r of REWARDS) expect(isEarned(end, r)).toBe(true);
  });

  it('adlar ve sözler iki dilde kısadır', () => {
    for (const { name, line } of [...WEAPONS.flatMap((w) => GEAR[w]), ...ROBES]) for (const text of [name, line]) for (const v of Object.values(text)) {
      expect(v.length).toBeGreaterThan(0); expect(v.length, v).toBeLessThanOrEqual(LONGEST);
    }
  });
});
