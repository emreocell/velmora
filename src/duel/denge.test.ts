/** DUELLO_DENGE=1. DENGE_MAC ve DENGE_ILK ile kısa ayar serisi, -t 'uçuş açık' ile tek yarı. */
import { beforeAll, expect, it, vi } from 'vitest';
import { ELEMENTS, WEAPONS } from '../combat/balance';
import { Pool } from '../combat/pool';
import type { Weapon } from '../contracts';
import { STEP } from '../core/loop';
import { Ribbons } from '../fx/flight/ribbons';
import { Furrow } from '../player/furrow';
import { Wake } from '../player/wake';
import { readGear } from './protocol';
import { BLOWS, PAIR_BOW, ROWS, SOLO_FLIGHT, SOLO_GROUND, groundMight } from './balance';
import { MATCH, Match, SEATS, other, type Seat } from './rules';
import { CHOICES, USUAL, mostRounds, roundSeconds } from './terms';
import { arena } from './testkit';

// İki uç ve bütün maçlar aynı değişmez arazi ve katıları okuyabilir.
vi.mock('./arena', async importOriginal => {
  const actual = await importOriginal<typeof import('./arena')>();
  let plan: InstanceType<typeof actual.ArenaPlan>;
  return { ...actual, ArenaPlan: class { constructor() { return plan ??= new actual.ArenaPlan(); } } };
});

// Ayar kümesi 900000'den başlar. Yeni denemede hem ilk tohum hem maç sayısı dışarıdan verilebilir.
const SAMPLES = {
  1: { air: { first: 1_803_000, matches: 216 }, land: { first: 2_430_000, matches: 360 } },
  2: { air: { first: 1_260_000, matches: 216 }, land: { first: 1_260_000, matches: 216 } },
  3: { air: { first: 1_260_000, matches: 648 }, land: { first: 1_260_000, matches: 216 } },
};
const SERIES_TIMEOUT = 2 * 60 * 60 * 1000;
const WEATHER = { delay: 0.05, jitter: 0.012, loss: 0.02 };
const RULES = CHOICES.arms.flatMap(arms => CHOICES.fly.map(fly => ({
  label: `${arms} silah, uçuş ${fly ? 'açık' : 'kapalı'}`, terms: { ...USUAL, arms, fly },
})));
const pairs = WEAPONS.flatMap(a => WEAPONS.filter(b => a !== b).map(b => [a, b] as const));
const BLOCK = pairs.length * 4; // Her sıralı baş silah çifti için dört yedek birleşimi.
const counts = (): Record<Weapon, number> => ({ sword: 0, staff: 0, bow: 0 });

function gearOf(first: number, n: number, seat: Seat) {
  const weapon = pairs[n % pairs.length]![seat], turn = Math.floor(n / pairs.length);
  const spare = WEAPONS.filter(w => w !== weapon)[(turn >> seat) & 1]!;
  const element = ELEMENTS[(first + n + seat) % ELEMENTS.length]!;
  return readGear({ weapon, spare, element, outfit: seat ? 'gokcizer' : 'cirak' });
}

it('silah katları oda kuralına uyar, mühürler ve tepkimeler değişmez', () => {
  for (const { terms } of RULES) {
    for (const id of ['bow-shot', 'bow-frost-2', 'bow-seal', 'fire-wind', 'sword-1', 'staff-shot']) {
      const match = new Match(), blow = BLOWS[id]!;
      match.start(0, terms); match.tick(MATCH.count);
      const ground = !terms.fly && terms.arms > 1 ? groundMight(id) : 1;
      const flyingBow = terms.fly && terms.arms === 2 && (id === 'bow-shot' || id === 'bow-frost-2');
      const weapon = ROWS[id]!.weapon;
      const solo = terms.arms === 1 && weapon && !id.endsWith('-seal') ? (terms.fly ? SOLO_FLIGHT : SOLO_GROUND)[weapon] : 1;
      const expected = blow.damage * ground * solo * (flyingBow ? PAIR_BOW : 1);
      expect(match.strike(1, blow, 1, MATCH.count, ground)!.damage).toBe(Math.round(expected * 10) / 10);
    }
  }
});

// Kör uçların görsel izleri ile güneş aramasını atla. İki oyuncunun fizik ve büyüleri çalışır.
beforeAll(() => {
  if (process.env.DUELLO_DENGE !== '1') return;
  const { readAir } = Pool.prototype, ribbons = Ribbons.prototype.update, wake = Wake.prototype.update, furrow = Furrow.prototype.update;
  Pool.prototype.readAir = function () { return this.air; };
  Ribbons.prototype.update = Wake.prototype.update = Furrow.prototype.update = () => {};
  return () => {
    Pool.prototype.readAir = readAir;
    Ribbons.prototype.update = ribbons; Wake.prototype.update = wake; Furrow.prototype.update = furrow;
  };
});

it.runIf(process.env.DUELLO_DENGE === '1').each(RULES)('$label — baş silahların kazanma payı %42–58', async ({ terms }) => {
  const sample = SAMPLES[terms.arms][terms.fly ? 'air' : 'land'];
  const first = Number(process.env.DENGE_ILK ?? sample.first), matches = Number(process.env.DENGE_MAC ?? sample.matches);
  expect(Number.isSafeInteger(first) && Number.isSafeInteger(matches) && matches >= pairs.length).toBe(true);

  const won = counts(), met = counts(), spareWins = counts(), damage = counts(), dodges = counts(), casts = counts();
  const limit = mostRounds(terms) * (MATCH.count + roundSeconds(terms) + MATCH.rest);
  for (let n = 0; n < matches; n++) {
    const gears = [gearOf(first, n, 0), gearOf(first, n, 1)] as const;
    const a = await arena(first + n, WEATHER, gears, [{
      cast: () => casts[gears[1].weapon]++,
      dodged: m => dodges[gears[m.seat].weapon]++,
      struck: m => { damage[gears[other(m.seat)].weapon] += m.damage; },
    }, { cast: () => casts[gears[0].weapon]++ }], terms);
    for (const { game } of a.tables) {
      game.provide('quality', 'low');
      game.ctx.scene.getObjectByName = () => undefined; // Kör uçta el modeli yok.
    }
    for (const c of a.clients) c.wear(c.gear, true);
    const [a0, a1] = a.clients;
    for (let k = 0; k < limit / STEP && (a0.view.phase !== 'done' || a1.view.phase !== 'done'); k++) a.frame();
    for (const { game } of a.tables) game.dispose();
    expect(a0.view.phase).toBe('done');
    expect(a1.view.phase).toBe('done');
    expect(a1.view.winner).toBe(a0.view.winner);
    for (const seat of SEATS) {
      const { weapon, spare } = gears[seat];
      met[weapon]++;
      if (a0.view.winner === seat) { won[weapon]++; spareWins[spare]++; }
    }
    if ((n + 1) % BLOCK === 0) console.info(terms.arms, terms.fly, n + 1, won, terms.arms === 2 ? spareWins : '');
  }
  console.info({ first, won, met, damage, dodges, casts });
  for (const w of WEAPONS) {
    expect.soft(won[w] / met[w], w).toBeGreaterThanOrEqual(0.42);
    expect.soft(won[w] / met[w], w).toBeLessThanOrEqual(0.58);
  }
}, SERIES_TIMEOUT);
