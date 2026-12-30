/** Düşman çubuklarının ve hasar yazılarının verisi. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Combatant, Damage, Element } from '../contracts';
import { testWorld, type Puppet } from '../combat/testkit';
import { FoeWatch, MOST, noticed, weakOf, type FoeView } from './foes';
import { blow } from './testing';

const DT = 1 / 60, HERO = new Vector3(), HP = 40;
interface Beast extends Combatant { alive: boolean; state: string; rank?: string; exposed?: boolean; spec: { weak: Element } }
const beast = (id: string, distance: number, over: Partial<Beast> = {}): Beast => ({
  id, team: 'enemy', kind: 'ink-hound', position: new Vector3(distance, 0, 0), radius: 0.5, height: 1, hp: HP, maxHp: HP, alive: true, state: 'run', spec: { weak: 'fire' },
  hit(d: Damage) { this.hp = Math.max(0, this.hp - d.amount); this.alive = this.hp > 0; }, ...over,
});
const watch = (...beasts: Beast[]) => {
  const world = testWorld(), view: FoeView = {};
  world.units.push(...(beasts as unknown as Puppet[]));
  const foes = new FoeWatch(world.ctx, view);
  const strike = (target: Beast, damage: Damage): void => { target.hit(damage); world.ctx.events.emit('combat:hit', { target, damage }); };
  return { world, view, foes, strike, step: (lock: Combatant | null = null, dt = DT) => foes.update(dt, HERO, lock), ids: () => view.foes!.map((f) => f.id).sort() };
};

describe('düşman çubukları', () => {
  it('yalnız fark etmiş, yaralı ya da kilitli düşman gösterilir', () => {
    const calm = beast('dalgın', 5, { state: 'roam' });
    expect(noticed(calm, null)).toBe(false);
    expect(noticed(calm, calm)).toBe(true);
    expect(noticed(beast('yaralı', 5, { state: 'roam', hp: HP - 1 }), null)).toBe(true);
    expect(noticed(beast('kızgın', 5, { state: 'attack' }), null)).toBe(true);
    expect(weakOf(calm)).toBe('fire');
  });

  it('en çok altı çubuk: kilitli ve güçlü olan her zaman, sonra yakındakiler', () => {
    const crowd = Array.from({ length: 10 }, (_, i) => beast(`it${i}`, 4 + i)), w = watch(...crowd);
    crowd[8]!.rank = 'elite';
    w.step(crowd[9]!);
    expect(w.view.foes).toHaveLength(MOST);
    expect(w.ids()).toEqual(['it0', 'it1', 'it2', 'it3', 'it8', 'it9']);
    expect(w.view.foes!.find((f) => f.id === 'it8')).toMatchObject({ elite: true, name: { tr: 'Mürekkep İti' } });
    expect(w.view.foes!.find((f) => f.id === 'it9')!.locked).toBe(true);
  });

  it('koruyucunun çubuğu baş üstünde değildir', () => {
    const w = watch(beast('geyik', 6, { kind: 'frost-stag' }));
    w.step();
    expect(w.view.foes).toHaveLength(0);
  });

  it('ölenin çubuğu kısa süre boş kalır, sonra gider', () => {
    const foe = beast('it', 5), w = watch(foe);
    w.step();
    w.strike(foe, blow(HP));
    w.world.units.length = 0;
    w.step();
    expect(w.view.foes![0]).toMatchObject({ id: 'it', hp: 0 });
    for (let i = 0; i < 70; i++) w.step();
    expect(w.view.foes).toHaveLength(0);
  });

  it('zayıflık mührü yanınca çubuk altına iner', () => {
    const foe = beast('it', 5), w = watch(foe);
    w.step();
    const before = w.view.foes![0]!.y;
    foe.exposed = true;
    for (let i = 0; i < 60; i++) w.step();
    expect(w.view.foes![0]!.y).toBeLessThan(before - 0.3);
  });

  it('kareler aynı kayıtları kullanır', () => {
    const w = watch(beast('it', 5));
    w.step();
    const list = w.view.foes, first = list![0];
    w.step();
    expect(w.view.foes).toBe(list);
    expect(w.view.foes![0]).toBe(first);
  });
});

describe('hasar yazısının verisi', () => {
  it('vuruşun değil, düşen canın sayısıdır', () => {
    const foe = beast('it', 5), w = watch(foe);
    w.step();
    w.strike(foe, blow(12, 'fire'));
    w.strike(foe, blow(HP, 'wind'));
    expect(w.view.hits!.map((h) => [h.amount, h.element, h.strong])).toEqual([[12, 'fire', true], [HP - 12, 'wind', false]]);
  });

  it('oyuncunun vurmadığı hasar yazılmaz', () => {
    const foe = beast('it', 5), w = watch(foe);
    w.step();
    w.strike(foe, { ...blow(5), source: 'enemy' });
    expect(w.view.hits).toHaveLength(0);
    w.foes.dispose();
    w.strike(foe, blow(5));
    expect(w.view.hits).toHaveLength(0);
  });
});
