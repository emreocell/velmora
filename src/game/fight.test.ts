import { Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Damage } from '../contracts';
import { HELD, MANA, SEALS, SPELLS, WEAPONS } from '../combat/balance';
import { ALL } from '../combat/book';
import { HELD_SPELLS } from '../combat/spells/held';
import { MAX_FRAME } from '../core/loop';
import { ELEMENTS, manaOf, spellId, spellKey } from './spellbook';
import { blow, memory, open, playTo } from './testing';
import { CALM_AFTER, GRAND } from './tuning';
import { Vitals } from './vitals';

const DT = 1 / 60;
/** Yolda atılmış büyülerin beklemesi biter. */
const COOL = 15;
const run = (seconds: number, f: () => void): void => { for (let i = 0; i < Math.round(seconds / DT); i++) f(); };

describe('oyuncu kaynakları', () => {
  const setup = () => { const body = { hp: 100, maxHp: 100 }, v = new Vitals(body); return { body, v, wait: (s: number) => run(s, () => v.step(DT)) }; };
  it('can savaşta yenilenmez, dört saniye sonra hızla dolar', () => {
    const { body, v, wait } = setup();
    body.hp = 40; v.stir();
    wait(CALM_AFTER - 0.1);
    expect([v.fighting, body.hp]).toEqual([true, 40]);
    wait(3);
    expect(v.fighting).toBe(false);
    expect(body.hp).toBeGreaterThan(75);
  });
  it('kalkınca Büyük Mühür dolumu durur', () => {
    const { body, v } = setup();
    v.dealt(130); body.hp = 0; v.mana = 3;
    const { grand } = v;
    v.revive();
    expect([body.hp, v.mana, v.grand, v.fighting]).toEqual([100, MANA.max, grand, false]);
    expect(grand).toBeGreaterThan(0.2);
  });
});

it('arayüzdeki on iki yuvanın ve üç mührün büyüsü vardır', () => {
  for (const w of WEAPONS) for (const e of [...ELEMENTS, null]) expect(ALL.some((s) => s.weapon === w && s.element === e)).toBe(true);
});

describe('oyundaki savaş', () => {
  let s: Awaited<ReturnType<typeof open>>;
  const step = (seconds: number, down: string[] = []): void => {
    for (let t = 0; t < seconds; t += MAX_FRAME) {
      for (const a of [...ELEMENTS, 'seal', 'swap', 'attack'] as const) s.game.input.set('script', a, down.includes(a));
      if (s.flow.view.talk) s.flow.talkDone(s.flow.view.talk);
      s.game.advance(MAX_FRAME);
    }
  };
  beforeAll(async () => { s = await playTo('tide.0'); s.game.input.releaseAll('script'); s.player.spawn(-12, 636, 0); s.flow.encounters.clear(); step(COOL); }, 300_000);

  it('her silahın dört büyüsü manayı harcar, beklemeye girer ve kahramanı oynatır', () => {
    const { flow } = s;
    for (const w of WEAPONS) ELEMENTS.forEach((e, i) => {
      if (spellKey(w, e) === 'staff.storm') return;
      flow.vitals.weapon = w; flow.vitals.mana = MANA.max; flow.vitals.stir();
      step(0.4);
      flow.vitals.mana = MANA.max;
      const before = flow.fight.used[spellKey(w, e)] ?? 0;
      step(0.1, [e]); step(0.1);
      expect(flow.fight.used[spellKey(w, e)], spellId(w, e)).toBe(before + 1);
      expect(flow.vitals.mana).toBeLessThan(MANA.max - manaOf(w, e) * 0.7);
      expect(flow.vitals.cooldowns[i]).toBeGreaterThan(0.5);
      step(SPELLS[spellId(w, e)].duration);
    });
  });
  it.each(['attack', 'descend'] as const)('uçarken %s ile dalar, yere saplanınca hedefi vurur', (key) => {
    const { flow, game, player } = s, { ctx } = game, at = player.position.clone(), hits: number[] = [];
    flow.vitals.weapon = 'sword'; step(3);
    player.spawn(at.x, at.z, 0, ctx.terrain.heightAt(at.x, at.z) + 16);
    const spot = at.clone().setY(ctx.terrain.heightAt(at.x, at.z));
    const off = ctx.combat.register({ id: 'korkuluk', team: 'enemy', radius: 0.6, height: 1.8, position: spot, hp: 999, maxHp: 999, alive: true, hit: (d) => { hits.push(d.amount); } });
    player.motion.mode = 'air'; player.motion.mount(); step(0.1);
    if (key === 'attack') step(0.1, ['attack']); else for (const on of [true, false, true, false]) { game.input.set('script', 'descend', on); game.advance(MAX_FRAME); }
    expect(player.motion.plunging).not.toBeNull();
    step(1.6); off();
    expect(player.motion.mode).toBe('ground');
    expect(hits.length).toBeGreaterThan(0);
    expect(Math.max(...hits)).toBeGreaterThan(30);
    player.spawn(at.x, at.z, 0); step(1);
  });
  it('sağ tuş düşmana kilitler: kamera ve ok onu izler, bırakınca çözülür; tekerlek sınırda durur', () => {
    const { flow, game, player } = s, { ctx } = game, at = player.position.clone(), hits: number[] = [];
    flow.vitals.weapon = 'bow'; step(2); player.spawn(at.x, at.z, 0); step(0.5);
    const spot = new Vector3(at.x + 5, 0, at.z - 11); spot.y = ctx.terrain.heightAt(spot.x, spot.z) + 4;
    const off = ctx.combat.register({ id: 'uçan', team: 'enemy', radius: 0.6, height: 1.6, position: spot, hp: 999, maxHp: 999, alive: true, hit: (d) => { hits.push(d.amount); } });
    const range = (): number => ctx.camera.position.distanceTo(player.position), aimed = (): void => { game.input.set('script', 'aim', true); game.input.endFrame(); };
    aimed(); step(1.2);
    expect(flow.fight.lock.foe?.id).toBe('uçan'); expect(flow.view.lock).toBeTruthy();
    const yaw = Math.atan2(player.position.x - spot.x, player.position.z - spot.z); expect(Math.abs(player.rig.yaw - yaw)).toBeLessThan(0.15);
    step(0.9, ['attack']); step(0.6); expect(hits.length).toBeGreaterThan(0);
    game.input.set('script', 'aim', false); step(0.2); expect(flow.fight.lock.foe).toBeNull(); expect(flow.view.lock).toBeNull(); off();
    player.spawn(at.x, at.z, 0); step(6); const usual = range(); player.rig.dolly(40); step(1.5); const wide = range(); player.rig.dolly(-80); step(1.5);
    expect(wide).toBeGreaterThan(usual * 1.5); expect(wide).toBeLessThan(12); expect(range()).toBeLessThan(usual); expect(range()).toBeGreaterThan(1.8);
    player.rig.dolly(Math.log(1 / 0.6) / 0.13); step(1);
  });
  it('kilitli hüküm atılmaz, bekleyen büyü ikinci kez atılmaz', async () => {
    const { flow } = s, storm = flow.fight.used['staff.storm'] ?? 0;
    flow.vitals.weapon = 'staff'; flow.vitals.mana = MANA.max;
    if (!flow.journey.has('unlock.judgement')) { step(0.1, ['storm']); expect(flow.fight.used['staff.storm'] ?? 0).toBe(storm); }
    step(8);
    const fire = flow.fight.used['staff.fire']!;
    step(0.1, ['fire']); step(1.2); step(0.1, ['fire']);
    expect(flow.fight.used['staff.fire']).toBe(fire + 1);
  });
  it('Büyük Mühür yalnız dolunca ve basılı tutunca açılır', () => {
    const { flow } = s;
    for (const w of WEAPONS) {
      flow.vitals.weapon = w; flow.vitals.grand = 0.5;
      const count = (): number => flow.fight.used[`${w}.grand`] ?? 0, was = count();
      step(1, ['seal']); step(0.1);
      expect(count()).toBe(was);
      flow.vitals.grand = 1;
      step(1, ['seal']); step(0.1);
      expect(count(), w).toBe(was + 1);
      expect(flow.vitals.grand).toBeLessThan(0.5);
      step(SEALS[`${w}-seal`].duration + 0.5);
    }
  });
  it('Büyük Mührün kendi vuruşu dolumunu beslemez, öteki vuruş kalan can kadar besler', () => {
    const { flow, game, player } = s, { ctx } = game, at = player.position.clone();
    let hits = 0;
    const foe = { id: 'dolum', team: 'enemy' as const, radius: 0.6, height: 1.8, position: at.clone().add(new Vector3(0, 0, -4)), hp: 9999, maxHp: 9999, alive: true, hit(d: Damage) { hits++; this.hp = Math.max(0, this.hp - d.amount); ctx.events.emit('combat:hit', { target: this, damage: d }); } };
    const off = ctx.combat.register(foe);
    for (const w of WEAPONS) {
      player.spawn(at.x, at.z, 0); player.rig.pitch = -0.1; flow.vitals.weapon = w; step(1);
      flow.vitals.grand = 1; hits = 0;
      step(0.7, ['seal']); step(SEALS[`${w}-seal`].duration + 1);
      expect(hits, w).toBeGreaterThan(0);
      expect(flow.vitals.grand, w).toBe(0);
      hits = 0; foe.position.copy(player.position).add(new Vector3(0, 0, -1.6)); step(0.1, ['attack']); step(1.4);
      expect(hits, w).toBeGreaterThan(0);
      expect(flow.vitals.grand, w).toBeGreaterThan(0);
    }
    flow.vitals.grand = 0; foe.hp = 2;
    ctx.events.emit('combat:hit', { target: foe, damage: blow(0) });
    foe.hit(blow(500));
    expect(flow.vitals.grand).toBeCloseTo(2 * GRAND.perDamage, 6);
    off(); step(COOL);
  });
  it('basılı tutmak yükler: oran ve kademe dışa açılır, kahraman ağırlaşır, bırakınca yüklü vuruş çıkar', () => {
    const { flow, player, game } = s, out: string[] = [], stop = game.ctx.events.on('spell:cast', ({ id }) => out.push(id));
    const loads = { sword: ['sword-1', 'sword-arc'], staff: ['staff-shot', 'staff-star'], bow: ['bow-pierce'] };
    for (const w of WEAPONS) {
      flow.vitals.weapon = w; step(2); out.length = 0;
      const mana = flow.vitals.mana = MANA.max, used = { ...flow.fight.used };
      step(0.9, ['attack']);
      expect([flow.fight.tier, flow.fight.hold > 0.5, player.pace < 1, player.rig.aiming], w).toEqual([1, true, true, w === 'bow']);
      step(0.1);
      expect([out, flow.fight.hold, flow.fight.tier, flow.vitals.mana], w).toEqual([loads[w], 0, 0, mana]);
      expect(flow.fight.used).toEqual(used);
    }
    stop();
  });
  it('büyü basılı tutulunca kademe dolar: yuva ve nişan görür, beden ağırlaşır, bırakınca kademenin büyüsü çıkar ve sayılır', () => {
    const { flow, player, game } = s, out: string[] = [], stop = game.ctx.events.on('spell:cast', ({ id }) => out.push(id));
    for (const w of WEAPONS) {
      flow.vitals.weapon = w; step(COOL); flow.vitals.mana = MANA.max; out.length = 0;
      const used = flow.fight.used[`${w}.fire`] ?? 0, ids = [HELD_SPELLS.find((d) => d.id === `${w}-fire-1`)!.id];
      step(0.2, ['fire']); expect(flow.view.load, w).toBeNull(); expect(player.pace).toBe(1);
      step(0.6, ['fire']); expect(flow.view.load, w).toMatchObject({ slot: 0, tier: 1, stalled: false }); expect([player.pace < 1, player.rig.aiming], w).toEqual([true, w === 'bow']);
      step(0.1); expect([out, flow.view.load, flow.fight.used[`${w}.fire`]], w).toEqual([ids, null, used + 1]); expect(flow.vitals.mana).toBeLessThan(MANA.max - HELD[`${w}-fire-1`].mana + 2);
    }
    stop();
  });
  it('baygınlık ve menü yüklemeyi vuruşsuz bırakır', () => {
    const { flow, player, game } = s, out: string[] = [], stop = game.ctx.events.on('spell:cast', ({ id }) => out.push(id));
    flow.vitals.weapon = 'staff'; step(2);
    step(0.9, ['attack']); out.length = 0;
    flow.fight.clear();
    expect([flow.fight.hold, player.pace, player.face]).toEqual([0, 1, null]);
    step(0.3);
    expect(out).toEqual([]);
    stop();
  });
  it('buz küçük yaratığı dondurur, itme yerinden oynatır; ayaz kahramanı ağırlaştırır', () => {
    const { player } = s;
    player.immune = 0;
    player.hit({ ...blow(1, 'frost'), source: 'enemy' });
    expect(player.chill).toBeGreaterThan(1);
    step(2.5);
    expect(player.chill).toBe(0);
  });
});

it('yeni oyunda bekleme ve sayaç sıfırlanır', async () => {
  const { flow } = await open(memory().save());
  flow.fight.used['staff.fire'] = 3;
  flow.begin(true);
  expect(flow.fight.used).toEqual({});
});
