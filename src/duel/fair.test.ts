import { expect, it } from 'vitest';
import { CHAIN_REST, DRAW, ELEMENTS, MANA, handBusy } from '../combat/balance';
import type { Weapon } from '../contracts';
import { createRng } from '../core/rng';
import { ROWS } from './balance';
import { SEATS, type Seat } from './rules';
import { Trial } from './wire.testkit';

const STEP = .025, MATCHES = 200, LIMIT = 300;
const SPELLS = ['staff-fire', 'staff-shot', 'staff-frost', 'staff-wind'] as const;

/** Aynı donanım ve karar dağılımı, bağımsız refleksler. Her atışın tek bir isabet anı var. */
function robot(t: Trial, seat: Seat, seed: number) {
  const c = t.clients[seat], rng = createRng(seed).fork(String(seat));
  let next = 0, hit = 0, n = 0;
  return () => {
    if (c.view.phase !== 'fight') { n = next = 0; return; }
    if (n && t.now >= hit) { c.claim(n, 1); n = 0; }
    if (t.now < next) return;
    if (rng.next() < .35) c.dodge(rng.next() < .5);
    const id = SPELLS[Math.floor(rng.next() * SPELLS.length)]!;
    n = t.cast(seat, id); hit = t.now + ROWS[id]!.impactAt;
    next = hit + rng.range(.25, .75);
  };
}

const BASIC = { staff: ['staff-shot'], bow: ['bow-pierce'], sword: ['sword-1', 'sword-2', 'sword-3'] };

/** Aynı karar dağılımı, bağımsız refleksler. El boşalınca önceki çember hâlâ iniyor olabilir. */
function armed(t: Trial, seat: Seat, seed: number) {
  const c = t.clients[seat], rng = createRng(seed).fork(String(seat)), weapon = c.gear.weapon;
  const spells = ELEMENTS.map(e => `${weapon}-${e}`), basic = BASIC[weapon];
  const due = new Map<number, number>(), ready = new Map<string, number>();
  let next = 0, chain = 0, last = 0, mana: number = MANA.max;
  return () => {
    if (c.view.phase !== 'fight') { next = chain = last = 0; mana = MANA.max; due.clear(); ready.clear(); return; }
    mana = Math.min(MANA.max, mana + STEP * MANA.perSecond);
    for (const [n, hit] of due) if (t.now >= hit) { c.claim(n, 1); due.delete(n); }
    if (t.now < next) return;
    if (rng.next() < .35) c.dodge(rng.next() < .5);
    const spell = spells[Math.floor(rng.next() * (spells.length + 1))];
    if (t.now - last > CHAIN_REST) chain = 0;
    const id = spell && mana >= ROWS[spell]!.mana && t.now >= (ready.get(spell) ?? 0) ? spell : basic[chain++ % basic.length]!;
    const row = ROWS[id]!;
    if (row.element) mana -= row.mana; else { last = t.now; mana = Math.min(MANA.max, mana + MANA.perHit); }
    due.set(t.cast(seat, id), t.now + row.impactAt); ready.set(id, t.now + row.cooldown);
    next = t.now + handBusy(row) + rng.range(.25, .75) + (id === 'bow-pierce' ? DRAW.seconds : 0);
  };
}

it('yerel vuruş, ölçülen tek yön süresinden önce kesinleşmez', () => {
  const t = new Trial(1, .06);
  t.start(); t.place(); t.step(.05);
  const n = t.cast(0, 'staff-shot'); t.step(.15); t.clients[0].claim(n, 1);
  t.place(); t.step(.001); t.step(.058); expect(t.clients[1].hp).toBe(100);
  t.step(.003); expect(t.clients[1].hp).toBeLessThan(100);
});

function series(first: Weapon, second: Weapon): number {
  let won = 0, draws = 0;
  for (let seed = 1; seed <= MATCHES; seed++) {
    const delay = [.025, .05, .075, .1][seed % 4]!;
    const same = first === second, t = new Trial(seed, Math.min(.06, delay), same ? undefined : [[0, 0, 1], [0, 0, -1]]);
    const seat = Math.floor(seed / 4) % 2;
    t.clients.forEach((c, i) => { c.gear.weapon = i === seat ? first : second; });
    const bots = SEATS.map(i => (same ? robot : armed)(t, i, seed));
    t.start({ delay, jitter: 0, loss: 0 });
    for (let k = 0; k < LIMIT / STEP && t.clients[1].view.phase !== 'done'; k++) {
      t.step(STEP);
      if (t.clients[0].view.phase === 'fight' && k % 2 === 0) t.place();
      for (const play of bots) play();
    }
    const [a, b] = t.clients;
    expect(b.view.phase).toBe('done'); expect(b.view.winner).toBe(a.view.winner);
    if (a.view.winner === (first === second ? 0 : seat)) won++;
    if (a.view.winner === null) draws++;
  }
  console.info({ first, second, won, draws, matches: MATCHES });
  return won / MATCHES;
}

it('200 maçta ev sahibinin kazanma payı %45–55', () => {
  const share = series('staff', 'staff');
  expect(share).toBeGreaterThanOrEqual(.45);
  expect(share).toBeLessThanOrEqual(.55);
}, 120_000);

it.each([['staff', 'sword'], ['staff', 'bow'], ['sword', 'bow']] as const)('%s – %s: 200 maçta %42–58', (a, b) => {
  const share = series(a, b);
  expect(share).toBeGreaterThanOrEqual(.42);
  expect(share).toBeLessThanOrEqual(.58);
}, 120_000);
