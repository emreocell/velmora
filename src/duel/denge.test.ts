/** Üç silahlı robot maçlarının dengesi. Uzun sürer (kural başına ~25 dk), yalnız `DUELLO_DENGE=1` ile koşar; sayılar ya da robot değişince koşulur. */
import { expect, it } from 'vitest';
import type { Weapon } from '../contracts';
import { play } from './series';
import { SEATS } from './rules';
import { USUAL } from './terms';

const MATCHES = 200, DELAY = 0.05;
const RULES = [['her zamanki kurallarda', USUAL, 70_000], ['uçuş kapalıyken', { ...USUAL, fly: false }, 91_001]] as const;

it.runIf(process.env.DUELLO_DENGE !== undefined).each(RULES)('%s 200 maçta baş silahların kazanma payı %%42–58', async (_, terms, first) => {
  const won: Record<Weapon, number> = { sword: 0, staff: 0, bow: 0 }, met = { ...won };
  for (let seed: number = first, n = 0; n < MATCHES; seed++) {
    if (seed % 3 === Math.floor(seed / 3) % 3) continue; // iki yan aynı silahla başlar
    const { gears, ends } = await play(seed, DELAY, terms); n++;
    for (const seat of SEATS) { const { weapon } = gears[seat]; met[weapon]++; if (ends[0].winner === seat) won[weapon]++; }
  }
  console.info({ won, met });
  for (const w of ['sword', 'staff', 'bow'] as const) { expect(won[w] / met[w]).toBeGreaterThanOrEqual(0.42); expect(won[w] / met[w]).toBeLessThanOrEqual(0.58); }
}, 3_600_000);
