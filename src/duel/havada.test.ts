import { describe, expect, it } from 'vitest';
import { STEP } from '../core/loop';
import { ELEMENTS, MANA, SPELLS, WEAPONS, airHold, baseOf } from '../combat/balance';
import type { Action } from '../core/actions';
import { FLY } from '../player/tuning';
import { ROWS } from './balance';
import type { Ground } from './bout';
import { readGear } from './protocol';
import { MATCH } from './rules';
import { arena } from './testkit';

const held = (id: string): number => airHold(id, ROWS[id]!);
/** Dokunuş ve ikinci kademeye yeten basış, sn; ölçülen süre: her büyünün bağı bundan uzundur. */
const TAP = 0.05, HOLD = 1.4, WATCH = 0.35, HIGH = 6;
interface Trial { /** Dolarken ve attıktan sonraki hız, m/s. */ load: number; after: number; /** Kaçmak istediği yana aldığı yol, m. */ aside: number; /** Bir adımdaki en sert hız değişimi, m/s. */ jerk: number; /** En çok alçalma, m. */ sunk: number; /** Bağ çözülmeden hemen önceki hız. */ end: number }

/** Uçarken 12 büyü, dokunarak ve basılı tutarak: attığı anda 90° dönüp Shift'siz kaçmaya çalışır. */
const measure = async (weapon: (typeof WEAPONS)[number]): Promise<{ free: Trial; rows: Record<string, { air: Trial; ground: Trial }> }> => {
  const a = await arena(5, { delay: 0.02, jitter: 0, loss: 0 }, [readGear({ weapon }), readGear({})]), [{ game, player, bout }] = a.tables, { motion: m, rig } = player, set = (k: Action, on: boolean): void => game.input.set('script', k, on);
  for (const c of a.clients) c.wear(c.gear, true);
  // Büyüler tazelenirken sunucunun hesabı izlenmez; halka da yolu kesmez.
  a.clients[0].events.deny = () => undefined; const open = bout as unknown as { place: Ground; air: number }, { plan } = open.place; open.place = { plan: Object.assign(Object.create(plan) as typeof plan, { field: { ...plan.field, radius: 400 } }), move: () => undefined };
  const step = (): void => { a.room.step(STEP); for (const t of a.tables) t.game.advance(STEP); }, run = (s: number): void => { for (let i = 0; i < Math.round(s / STEP); i++) step(); };
  run(MATCH.count + 1);
  const trial = (press: Action | null, hold: number, air: boolean): Trial => {
    game.input.releaseAll('script'); bout.fight.reset(); bout.vitals.mana = MANA.max; open.air = 7; for (const e of ELEMENTS) bout.topLeft[e] = 0;
    player.spawn(-12, 0, -Math.PI / 2); bout.foe.place(14, 0, 14, 0); rig.yaw = -Math.PI / 2; rig.pitch = FLY.lookNeutral; run(0.1);
    if (air) { m.pos.y = HIGH; m.mode = 'air'; m.mount(); m.speed = FLY.cruise; m.vel.set(FLY.cruise, 0, 0); } set('forward', true); run(0.35);
    const out: Trial = { load: 0, after: 0, aside: 0, jerk: 0, sunk: 0, end: 0 }, was = m.vel.clone(); let threw = press === null, loads = 0, left = WATCH, top = m.pos.y, z = m.pos.z;
    const off = game.ctx.events.on('spell:cast', ({ id }) => { if (baseOf(id) in SPELLS) threw = true; });
    if (press) set(press, true);
    for (let at = 0; left > 0 && at < hold + 1; at += STEP) {
      if (press && at >= hold) set(press, false); if (threw) rig.yaw = 0; const seen = threw; step();
      if (seen) { out.after += (m.vel.length() * STEP) / WATCH; left -= STEP; } else { z = m.pos.z; if (at > 0.8) { out.load += m.vel.length(); loads++; } }
      out.jerk = Math.max(out.jerk, was.distanceTo(m.vel)); was.copy(m.vel); top = Math.max(top, m.pos.y); out.sunk = Math.max(out.sunk, top - m.pos.y);
    }
    off(); out.end = m.vel.length(); out.load /= Math.max(1, loads); out.aside = Math.abs(m.pos.z - z); return out;
  };
  const free = trial(null, 0, true), rows = Object.fromEntries(ELEMENTS.flatMap((e) => ([['dokun', TAP], ['tut', HOLD]] as const).map(([name, hold]) => [`${weapon}-${e} ${name}`, { air: trial(e, hold, true), ground: trial(e, hold, false) }])));
  for (const t of a.tables) t.game.dispose(); return { free, rows };
};

describe('havada büyü bedeni bağlar', () => {
  it.each(WEAPONS)('%s: sekiz atışın hiçbirinde bedava kaçış yok, beden sarsılmaz', async (weapon) => {
    const { free, rows } = await measure(weapon); expect(Object.keys(rows)).toHaveLength(8); expect(free.after).toBeGreaterThan(FLY.cruise * 0.9);
    if (process.env.OLCUM) (await import('node:fs')).appendFileSync(process.env.OLCUM, `${weapon} serbest ${JSON.stringify(free, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))}\n${Object.entries(rows).map(([k, r]) => `${k}: ${JSON.stringify(r, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v))}`).join('\n')}\n`);
    for (const [name, { air, ground }] of Object.entries(rows)) {
      const carried = name.startsWith('sword-frost') || name.startsWith('sword-storm');
      expect.soft(air.after, name).toBeLessThan(free.after * (name.endsWith('tut') ? 0.6 : 0.85)); expect.soft(air.end, name).toBeLessThan(ground.end + 3); expect.soft(air.jerk, name).toBeLessThan(1.5);
      if (!carried) expect.soft(air.sunk, name).toBeLessThan(1); if (!carried) expect.soft(air.aside, name).toBeLessThan(Math.max(0.6, ground.aside));
      if (name.endsWith('tut')) expect.soft(air.load, name).toBeLessThan(free.after * 0.75);
    }
  }, 60_000);
  it('ok, hafif vuruş ve yıldız akıcı kalır; güçlüsü daha uzun bağlar', () => {
    for (const id of ['sword-1', 'staff-shot', 'bow-shot', 'bow-pierce', 'bow-gale']) expect(held(id)).toBe(0);
    for (const w of WEAPONS) for (const e of ELEMENTS) { expect(held(`${w}-${e}`)).toBeGreaterThan(0.3); expect(held(`${w}-${e}-1`)).toBeGreaterThan(held(`${w}-${e}`)); expect(held(`${w}-${e}-2`)).toBeGreaterThan(held(`${w}-${e}-1`)); expect(held(`${w}-${e}-2`)).toBeLessThan(1.3); }
  });
});
