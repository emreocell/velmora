/** Robot maçlarının ortak sınaması; gecikme başına bir dosya koşar ki maçlar yan yana yürüsün.
 *  Her sınamada gecikme başına iki maç; `DUELLO_HEPSI=1` ile yirmisi birden koşar ve `shots/duello/` içine dökümü yazılır. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HEALTH, POISE } from './balance';
import { MATCH } from './rules';
import { play, swapped, type Played } from './series';

/** İki ekran aynı tur sonucunu en çok bu kadar arayla yazar: tek yön gecikme, oynama ve arka arkaya iki kayıp, sn. */
const APART = 1;
const ONE_MATCH = 180_000, QUICK = 2, FOLDER = 'shots/duello', ALL = process.env.DUELLO_HEPSI !== undefined;
const line = (m: Played): string => `#${m.seed} ${m.gears.map((g) => `${g.weapon}/${g.element}`).join(' x ')} | ${m.ends[0].wins.join(':')} | canlar ${m.rounds[0].map((r) => r.hp.join('/')).join(', ')} | ${m.seconds.toFixed(0)} sn, iki ekran arası ${m.apart.toFixed(2)} sn, en uzun kilit ${m.locked.toFixed(2)} sn, kayıp paket ${m.lost}, geri çevrilen ${m.denied}, kaçınma ${m.dodged}, vuruş ${m.hits}, değişim ${m.swaps.join('/')}`;

export function matches(ms: number, first: number, count: number): void {
  describe(`robotlar, tek yön ${ms} ms, %2 kayıp`, () => {
    const all: Played[] = [], seeds = Array.from({ length: ALL ? count : QUICK }, (_, i) => first + i);
    it.each(seeds)('maç %i iki ekranda aynı biter', async (seed) => {
      const m = await play(seed, ms / 1000), [mine, his] = m.ends; all.push(m); if (ALL) { mkdirSync(FOLDER, { recursive: true }); writeFileSync(`${FOLDER}/robot-${ms}ms.txt`, `${all.map(line).join('\n')}\n`); }
      expect(mine.phase).toBe('done'); expect(his).toEqual(mine); expect(m.rounds[1]).toEqual(m.rounds[0]); expect(m.rounds[0]).toHaveLength(mine.round);
      expect(m.bars[0]).toEqual(mine.hp); expect(swapped(m.bars[1]!)).toEqual(mine.hp);
      expect(m.apart).toBeLessThan(APART); expect(mine.round).toBeGreaterThanOrEqual(MATCH.wins); for (const { hp } of m.rounds[0]) for (const x of hp) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(HEALTH); }
      expect(m.locked).toBeLessThan(POISE.guard);
    }, ONE_MATCH);
    it('hat gerçekten paket düşürdü', () => { for (const m of all) expect(m.lost).toBeGreaterThan(10); });
  });
}
