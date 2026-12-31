/** Yeni arenalarda robot maçı: iki ekran aynı biter, kimse siperin ardında ya da boşlukta takılı kalmaz. */
import { expect, it } from 'vitest';
import { play, swapped } from '../series';
import { ARENAS, USUAL, alwaysFlies } from '../terms';

const DELAY = 0.05, ONE_MATCH = 180_000, /** Gökte vaktin bir kısmı adadan adaya uçmakla geçer. */ FEWEST_HITS = { ground: 25, sky: 12 };

it.each(ARENAS.filter((a) => a !== 'halka'))('%s: maç iki ekranda aynı biter', async (arena) => {
  const m = await play(4, DELAY, { ...USUAL, arena }), [mine, his] = m.ends;
  expect(mine.phase).toBe('done'); expect(his).toEqual(mine); expect(m.rounds[1]).toEqual(m.rounds[0]); expect(m.bars[0]).toEqual(mine.hp); expect(swapped(m.bars[1]!)).toEqual(mine.hp);
  expect(m.hits / mine.round).toBeGreaterThan(alwaysFlies(arena) ? FEWEST_HITS.sky : FEWEST_HITS.ground); for (const n of m.swaps) expect(n).toBeGreaterThan(0);
}, ONE_MATCH);
