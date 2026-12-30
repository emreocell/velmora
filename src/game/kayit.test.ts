import { describe, expect, it } from 'vitest';
import { MAX_FRAME, STEP } from '../core/loop';
import type { LineId } from '../story/types';
import { flatDistance, safePlaces } from './places';
import { Robot } from './robot';
import { blow, hurt, memory, open, ORDERS, playTo } from './testing';
import { DOWN } from './tuning';

describe('kayıt', () => {
  it('dört ayrı yerde kapatılıp açılan oyun sona ulaşır', async () => {
    const disk = memory(), order: LineId[] = ['root', 'wind', 'frost'];
    for (const step of ['herbs.4', 'sentinel.2', 'wind.2', 'tide.5', 'heart.3']) {
      const s = await open(disk.save(), order);
      expect(s.flow.view.finale).toBeNull();
      s.until(() => s.flow.journey.needs.some((n) => `${n.quest.id}.${n.step}` === step && (n.count < 3 || n.have > 0)));
      const { state } = s.flow.journey, { hp } = s.player;
      s.flow.store();
      const next = await open(disk.save(), order);
      expect(next.flow.journey.state).toEqual(state);
      expect(next.player.hp).toBeCloseTo(hp);
      expect(flatDistance(next.player.position, s.player.position)).toBeLessThan(0.01);
      expect(next.player.motion.canFly).toBe(true);
      next.game.advance(STEP); s.game.advance(STEP);
      expect(next.flow.things.left).toHaveLength(s.flow.things.left.length);
    }
    const last = await open(disk.save(), order);
    last.until(() => last.robot.finished);
    last.flow.store();
    const { finale } = (await open(disk.save(), order)).flow.view;
    expect(finale).toEqual(last.flow.view.finale);
    expect(finale!.firstLine).toBe('root');
  }, 300_000);

  it('yeni oyun eski kaydı siler', async () => {
    const disk = memory(), s = await playTo('herbs.1', disk.save());
    s.flow.store();
    s.flow.begin(true);
    expect(s.flow.journey.state.step).toEqual({});
    expect(s.player.motion.canFly).toBe(false);
  });
});

describe('düşme ve kalkma', () => {
  it('en yakın güvenli noktada, dolu canla ve kayıpsız kalkar; koruyucu baştan başlar', async () => {
    const { flow, player, until, game } = await playTo('sentinel.1');
    until(() => flow.encounters.guardian !== null && player.motion.mode === 'ground');
    const { foe } = flow.encounters.guardian!;
    foe.hit(blow(foe.maxHp * 0.15));
    expect(foe.hp).toBeLessThan(foe.maxHp);
    const before = structuredClone(flow.journey.state);
    player.immune = 0;
    player.motion.dashLeft = player.motion.rollLeft = 0;
    player.hit(hurt(999));
    expect([player.hp, flow.fallen, player.anim.state !== 'ride']).toEqual([0, true, true]);
    for (let i = 0; i < 400 && flow.fallen; i++) game.advance(STEP);
    expect([player.hp, flow.view.mana, flow.encounters.guardian, foe.hp]).toEqual([player.maxHp, 100, null, foe.maxHp]);
    expect(safePlaces(flow.places).some((p) => flatDistance(p, player.position) < 1)).toBe(true);
    expect(flatDistance(foe.position, player.position)).toBeGreaterThan(DOWN.clear);
    expect(flow.journey.state).toEqual(before);
    player.hit(hurt(20));
    expect(player.hp).toBe(player.maxHp);
  }, 60_000);

  it('düştükten sonra hikâye sürer', async () => {
    const { flow, player, until } = await playTo('spark.1');
    until(() => flow.vitals.fighting);
    player.immune = player.motion.dashLeft = player.motion.rollLeft = 0;
    player.hit(hurt(999));
    until(() => flow.journey.done('spark'));
    expect(flow.journey.waiting('talk', 'rukka')).toBeDefined();
  }, 60_000);
});

it('yeni oyun, arada başka bir oyun oynansa da aynı girdiyle aynı kareleri verir', async () => {
  const { game, flow, player } = await open(memory().save()), play = (order: LineId[], seconds: number): string[] => {
    game.input.releaseAll('script');
    game.rewind();
    flow.begin(true);
    const robot = new Robot(flow, game.input, order), trail: string[] = [];
    for (let t = 0; t < seconds; t += MAX_FRAME) {
      robot.step(MAX_FRAME);
      game.advance(MAX_FRAME);
      trail.push([...player.position.toArray(), player.rig.yaw, player.hp].join());
    }
    return trail;
  };
  const first = play(ORDERS[0]!, 130);
  play(ORDERS[3]!, 60);
  expect(play(ORDERS[0]!, 130)).toEqual(first);
}, 60_000);
