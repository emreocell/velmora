/** Nişana kilitlenip yalnız sol tuşa basan, büyü atmayan ve kaçmayan oyuncu ustayı yenemez. Maçlı ölçüm DUELLO_DENGE=1 ister. */
import { beforeAll, expect, it } from 'vitest';
import { ATTACKS, CHARGED, DRAW, ELEMENTS, WEAPONS } from '../combat/balance';
import { Pool } from '../combat/pool';
import type { Rng, Weapon } from '../contracts';
import type { Action } from '../core/actions';
import { STEP } from '../core/loop';
import { Ribbons } from '../fx/flight/ribbons';
import { Furrow } from '../player/furrow';
import { Wake } from '../player/wake';
import { BLOWS, HEALTH } from './balance';
import type { Table } from './open';
import { readGear } from './protocol';
import { MATCH } from './rules';
import { USUAL, mostRounds, roundSeconds } from './terms';
import { arena } from './testkit';

/** Hepsi değse bile dolu canı bu kadar sürede bitirir, sn. */
const seconds = (damage: number, every: number): number => (HEALTH / damage) * every;

it('sürekli dokunmak canı yavaş, tam gerilen ok ancak on saniyede bitirir', () => {
  expect(seconds(BLOWS['staff-shot']!.damage, ATTACKS['staff-shot'].cooldown)).toBeGreaterThan(13);
  expect(seconds(BLOWS['bow-shot']!.damage * DRAW.least, ATTACKS['bow-shot'].cooldown)).toBeGreaterThan(15);
  expect(seconds(BLOWS['bow-pierce']!.damage, DRAW.seconds + CHARGED['bow-pierce'].duration)).toBeGreaterThan(10);
});
it('uzaktan atılan her büyü iki tam düz atışa yakındır, dördü birden dolu canı bitirmez', () => {
  for (const [w, plain] of [['staff', 'staff-shot'], ['bow', 'bow-pierce']] as const) {
    const spells = ELEMENTS.map((e) => BLOWS[`${w}-${e}`]!.damage);
    expect(Math.min(...spells), w).toBeGreaterThan(BLOWS[plain]!.damage * 1.8);
    if (w === 'bow') expect(spells.reduce((a, b) => a + b), w).toBeLessThan(HEALTH * 0.9);
  }
});

const KEYS: readonly Action[] = ['forward', 'back', 'left', 'right', 'attack', 'aim'], CLICK = { every: 0.16, press: 0.08 }, KEEP = { near: 9, far: 20 };
class Masher {
  private readonly held = new Set<Action>();
  private time = 0;
  private side = 1;
  private sideAt = 0;
  constructor(private readonly table: Table, private readonly rng: Rng, private readonly draws: boolean) {}
  step(dt: number): void {
    const { bout: { fighting, player, foe, fight, vitals }, game } = this.table; this.time += dt; this.held.clear();
    if (fighting && player.alive && foe.alive) {
      const { position: p, rig } = player, q = foe.position, d = Math.hypot(p.x - q.x, p.z - q.z);
      if (!fight.lock.foe) { const off = Math.atan2(p.x - q.x, p.z - q.z) - rig.yaw; game.input.turn(-Math.atan2(Math.sin(off), Math.cos(off)) * 0.2, 0); }
      if (this.time > this.sideAt) { this.side = -this.side; this.sideAt = this.time + this.rng.range(0.6, 1.8); }
      this.held.add('aim').add(this.side > 0 ? 'right' : 'left');
      if (vitals.weapon === 'bow' && this.draws ? fight.combat.draw < 1 : this.time % CLICK.every < CLICK.press) this.held.add('attack');
      if (d < KEEP.near) this.held.add('back'); else if (d > KEEP.far) this.held.add('forward');
    }
    for (const key of KEYS) game.input.set('script', key, this.held.has(key));
  }
}

// Kör uçların görsel izleri atlanır; iki oyuncunun fizik ve büyüleri çalışır.
beforeAll(() => {
  if (process.env.DUELLO_DENGE !== '1') return;
  const { readAir } = Pool.prototype, ribbons = Ribbons.prototype.update, wake = Wake.prototype.update, furrow = Furrow.prototype.update;
  Pool.prototype.readAir = function () { return this.air; }; Ribbons.prototype.update = Wake.prototype.update = Furrow.prototype.update = () => {};
  return () => { Pool.prototype.readAir = readAir; Ribbons.prototype.update = ribbons; Wake.prototype.update = wake; Furrow.prototype.update = furrow; };
});
const MASHERS: readonly { weapon: Weapon; draws: boolean; arms: 1 | 3 }[] = [{ weapon: 'staff', draws: false, arms: 1 }, { weapon: 'staff', draws: false, arms: 3 }, { weapon: 'bow', draws: false, arms: 1 }, { weapon: 'bow', draws: true, arms: 1 }, { weapon: 'bow', draws: true, arms: 3 }];
it.runIf(process.env.DUELLO_DENGE === '1').each(MASHERS)('$weapon (gererek $draws), $arms silah — yalnız basan on maçta üçü bulamaz', async ({ weapon, draws, arms }) => {
  const first = Number(process.env.DENGE_ILK ?? 5_100_000), matches = Number(process.env.DENGE_MAC ?? 24), terms = { ...USUAL, arms, wins: 1 } as const, spare = (w: Weapon): Weapon => WEAPONS.find((x) => x !== w)!; let won = 0;
  for (let n = 0; n < matches; n++) {
    const foe = WEAPONS[n % 3]!, gears = [readGear({ weapon, spare: spare(weapon), element: ELEMENTS[n % 4]!, outfit: 'cirak' }), readGear({ weapon: foe, spare: spare(foe), element: ELEMENTS[(n + 1) % 4]!, outfit: 'gokcizer' })] as const;
    const a = await arena(first + n, { delay: 0.05, jitter: 0.012, loss: 0.02 }, gears, [{}, {}], terms), masher = new Masher(a.tables[0], a.room.rng.fork('basan'), draws); a.bots[0].step = (dt) => masher.step(dt);
    for (const { game } of a.tables) { game.provide('quality', 'low'); game.ctx.scene.getObjectByName = () => undefined; } for (const c of a.clients) c.wear(c.gear, true);
    for (let k = (mostRounds(terms) * (MATCH.count + roundSeconds(terms) + MATCH.rest)) / STEP; k > 0 && a.clients[0].view.phase !== 'done'; k--) a.frame();
    expect(a.clients[0].view.phase).toBe('done'); if (a.clients[0].view.winner === 0) won++; for (const { game } of a.tables) game.dispose();
  }
  console.info({ weapon, draws, arms, won, matches }); expect(won / matches).toBeLessThan(0.3);
}, 60 * 60 * 1000);
