import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Combatant, Damage, GameContext } from '../../contracts';
import { BREEDS, Elite, eliteKind, eliteOf } from './elite';
import { Encounter, kinds, type Kind } from './encounter';

const DT = 1 / 60, MOST = 100 * 0.35, FLAME = 4;
function arena(kind: Kind, count = 1) {
  const player = { position: new Vector3(0, 0, 0), hit: vi.fn<(d: Damage) => void>() }, emit = vi.fn();
  const ctx = {
    terrain: { heightAt: () => 0, waterAt: () => -Infinity, normalAt: (_x: number, _z: number, out: Vector3) => out.set(0, 1, 0) },
    combat: { query: (p: Vector3, r: number, _team: string, out: Combatant[]) => { out.length = 0; if (p.distanceTo(player.position) <= r) out.push(player as unknown as Combatant); return out; } },
    atmosphere: { impulse: vi.fn() }, events: { emit },
  } as unknown as GameContext;
  const elites = Array.from({ length: count }, (_, i) => new Elite(ctx, kind, 'e' + i, i)), fight = new Encounter(ctx, [], 'test', elites);
  elites.forEach((e, i) => e.settle(6 * Math.sin(i * 1.7), 6 * Math.cos(i * 1.7), 0, e.spec.hp));
  const blow = (more: Partial<Damage> = {}): Damage => ({ amount: 20, stagger: 0, element: null, source: 'player', weapon: 'sword', point: new Vector3(), dir: new Vector3(0, 0, -1), ...more });
  const run = (seconds: number, each: () => void = () => {}): void => { for (let s = 0; s < seconds; s += DT) { fight.step(DT); each(); } };
  return { player, emit, fight, elites, foe: elites[0]!, blow, run };
}

describe('yaban seçkini', () => {
  it('altı türün iki dilde adı, kendi canı ve olay adı vardır', () => {
    for (const kind of kinds) {
      const { foe } = arena(kind);
      expect(foe.rank).toBe('elite');
      expect(foe.name.tr && foe.name.en && foe.name.tr !== foe.name.en).toBeTruthy();
      expect(foe.kind).toBe(eliteKind(kind));
      expect(eliteOf(foe.kind)).toBe(kind);
      expect(eliteOf(kind)).toBeNull();
    }
  });

  it('üç hamlesini de yapar; işareti görülmeden vurmaz, tek vuruş canın üçte birini geçmez', () => {
    for (const kind of kinds) {
      const { foe, player, run } = arena(kind), roles = new Set<string>();
      let warned = 0, hits = 0;
      run(45, () => {
        if (foe.marked) warned += DT;
        if (foe.state === 'attack') roles.add(foe.role);
        if (player.hit.mock.calls.length > hits) { /* Yerdeki alev zaten görünür. */ if (player.hit.mock.calls.at(-1)![0].amount > FLAME) expect(warned, kind + ' ' + foe.role).toBeGreaterThan(0.4); hits = player.hit.mock.calls.length; }
        if (foe.state === 'run' && !foe.marked) warned = 0;
      });
      expect([...roles].sort(), kind).toEqual(['heavy', 'own', 'quick']);
      expect(hits, kind).toBeGreaterThan(4);
      for (const [d] of player.hit.mock.calls) expect(d.amount * 1.35, kind).toBeLessThanOrEqual(MOST);
    }
  });

  it('ağır hamlenin işaretinden çıkan yara almaz', () => {
    for (const kind of kinds) {
      const { foe, player, run } = arena(kind);
      let struck = 0, seen = 0;
      run(60, () => {
        if (foe.role !== 'heavy' || (foe.state !== 'prepare' && foe.state !== 'attack')) { player.position.set(0, 0, 0); return; }
        if (foe.state === 'prepare' && foe.charge > 0.45) player.position.set(foe.position.x + 9, 0, foe.position.z + 9);
        if (foe.state === 'attack') { seen++; struck += player.hit.mock.calls.filter(([d]) => d.amount >= BREEDS[kind].moves.heavy.power).length; }
        player.hit.mockClear();
      });
      expect(seen, kind).toBeGreaterThan(0);
      expect(struck, kind).toBe(0);
    }
  });

  it('şok halkasının üstünden atlanır', () => {
    for (const up of [0, 1.2]) {
      const { foe, player, run } = arena('bell-warden');
      let rung = 0;
      run(30, () => { const ringing = foe.role === 'own' && foe.state === 'attack'; player.position.y = ringing ? up : 0; if (!ringing) player.hit.mockClear(); else rung = Math.max(rung, player.hit.mock.calls.length); });
      expect(rung).toBe(up ? 0 : 1);
    }
  });

  it('dört seçkinden en çok ikisi aynı anda saldırır', () => {
    const { elites, run } = arena('ink-hound', 4);
    let most = 0;
    run(30, () => { most = Math.max(most, elites.filter((e) => e.busy).length); });
    expect(most).toBe(2);
  });

  it('bir element kısa sürede canın üçte birinden fazlasını alamaz', () => {
    const { foe, blow, run } = arena('ink-hound');
    for (let i = 0; i < 60; i++) { foe.hit(blow({ element: 'storm', amount: 60 })); run(DT); }
    expect(foe.hp / foe.maxHp).toBeCloseTo(0.65, 2);
    foe.hit(blow({ amount: 30 }));
    expect(foe.hp / foe.maxHp).toBeLessThan(0.65);
    run(6);
    const before = foe.hp;
    foe.hit(blow({ element: 'storm', amount: 60 }));
    expect(foe.hp).toBeLessThan(before);
  });

  it('kabuklunun arkası yumuşak, kapalı önü taştır', () => {
    const { foe, blow, run } = arena('shell-back');
    const loss = (dir: Vector3): number => { const was = foe.hp; foe.hit(blow({ dir })); return was - foe.hp; };
    const ahead = new Vector3(-Math.sin(foe.yaw), 0, -Math.cos(foe.yaw));
    expect(loss(ahead)).toBeGreaterThan(2 * loss(ahead.clone().negate()));
    let shut = 0;
    run(30, () => { if (!shut && foe.shut) shut = loss(new Vector3(Math.sin(foe.yaw), 0, Math.cos(foe.yaw))); });
    expect(shut).toBeGreaterThan(0);
    expect(shut).toBeLessThan(4);
  });

  it('duruşu kırılınca hamlesi düşer ve açık kalır', () => {
    const { foe, blow, player, run } = arena('bell-warden');
    for (let t = 0; t < 10 && foe.state !== 'prepare'; t += DT) run(DT);
    for (let i = 0; i < 12 && !foe.exposed; i++) foe.hit(blow({ amount: 1, stagger: 1 }));
    expect(foe.exposed).toBe(true);
    expect(foe.marked).toBe(0);
    player.hit.mockClear();
    run(2.4);
    expect(foe.exposed).toBe(true);
    expect(player.hit).not.toHaveBeenCalled();
  });

  it('uçana sataşmaz; kaçanı bırakır, evine döner ve iyileşir', () => {
    for (const away of [new Vector3(0, 14, 0), new Vector3(90, 0, 0)]) {
      const { foe, player, blow, run } = arena('ember-crow');
      run(4);
      foe.hit(blow({ amount: 200 }));
      player.position.copy(away);
      run(6); player.hit.mockClear();
      run(12, () => expect(foe.busy).toBe(false));
      expect(player.hit).not.toHaveBeenCalled();
      expect(foe.hp).toBe(foe.maxHp);
    }
  });

  it('ölünce bir kez duyurur, alevi söner', () => {
    const { foe, emit, blow, run, player } = arena('ember-crow');
    for (const element of ['frost', 'wind', 'storm', 'fire'] as const) foe.hit(blow({ amount: 999, element }));
    expect(emit.mock.calls.filter(([e]) => e === 'foe.elite')).toHaveLength(1);
    expect(emit.mock.calls.filter(([e]) => e === 'combat:death')).toHaveLength(1);
    player.hit.mockClear(); run(5);
    expect(player.hit).not.toHaveBeenCalled();
  });
});
