/** Silahların bir dakikalık hasarı. Bütün tablo: `SILAH=staff BASAMAK=1 CIKTI=shots/asa/sonra-staff.tsv npx vitest run src/combat/olcum.test.ts`. */
import { appendFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Weapon } from '../contracts';
import { ELEMENTS, WEAPONS } from './balance';
import { ALONE, best, minute, type Grade } from './minute';
import { stubCanvas } from './testkit';

const { SILAH: weapon, BASAMAK: only, CIKTI: out = '' } = process.env as { SILAH?: Weapon; BASAMAK?: string; CIKTI?: string };
const RANKS = [1, 3, 5];
/** Kaçan hedefin hızı (m/sn) ve atılan oyuncunun aralığı, sn */
const STRAFE = 5, DASH = 2.4;
/** Kalabalıkta en az bu kat önde; tek hedefte yayı en çok bu kat geçer */
const AHEAD = 1.25, CLOSE = 1.25;

describe('bir dakikalık dövüş', () => {
  beforeAll(stubCanvas);
  it.each([[1, 0], [5, 2]] as [number, Grade][])('basamak %i: asa tek hedefte kılıçtan ve yaydan geri kalmaz, kalabalıkta öndedir', (rank, spell) => {
    const [alone, crowd] = [false, true].map((many) => Object.fromEntries(WEAPONS.map((w) => [w, minute({ weapon: w, elements: ELEMENTS, rank, spell, blow: 2, crowd: many })])) as Record<Weapon, number>) as [Record<Weapon, number>, Record<Weapon, number>];
    for (const other of ['sword', 'bow'] as const) { expect(alone.staff).toBeGreaterThanOrEqual(alone[other]); expect(crowd.staff).toBeGreaterThan(crowd[other] * AHEAD); } expect(alone.staff).toBeLessThan(alone.bow * CLOSE);
  });
  it('oyuncunun atılması asanın hasarını düşürmez', () => { const bout = { weapon: 'staff', elements: ELEMENTS, rank: 1, spell: 0, blow: 2, strafe: STRAFE } as const; expect(minute({ ...bout, dash: DASH })).toBeGreaterThan(minute(bout) * 0.98); });
  it.skipIf(!weapon)('tablo: silah, basamak, element, büyünün ve vuruşun kademesi; tek hedef, beş hedef, kaçan hedef, atılan oyuncu', () => {
    for (const rank of only ? [Number(only)] : RANKS) for (const elements of ALONE) {
      const { spell, blow, rate } = best({ weapon: weapon!, elements, rank }), bout = { weapon: weapon!, elements, rank, spell, blow };
      const row = [rate, minute({ ...bout, crowd: true }), minute({ ...bout, strafe: STRAFE }), minute({ ...bout, strafe: STRAFE, dash: DASH })];
      appendFileSync(out, `${[weapon, rank, elements.length > 1 ? 'dördü' : elements[0], spell, blow, ...row.map((x) => x.toFixed(1))].join('\t')}\n`);
    }
  }, 600_000);
});
