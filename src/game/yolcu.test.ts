/** Yeni oyuncunun takıldığı yerler: ayaküstü söz, kilitli güç, hedefin yolu. */
import { describe, expect, it } from 'vitest';
import type { Action } from '../core/actions';
import { STEP } from '../core/loop';
import { LOCKED } from '../story/locks';
import { memory, open } from './testing';
import { CHAT } from './tuning';

const start = async (save = memory().save()) => {
  const s = await open(save), { game, flow, player } = s;
  const rest = (n: number): void => { for (let i = 0; i < n; i++) game.advance(STEP); };
  const press = (a: Action): void => { game.input.set('script', a, true); rest(2); game.input.set('script', a, false); rest(4); };
  /** Görev beklemeyen, evinde duran birinin yanına koyar. */
  const visit = () => {
    rest(4); flow.journey.talks.length = 0;
    const who = flow.people.list.find((p) => p.present && !flow.journey.waiting('talk', p.npc.id) && p.npc.region === 'goldenfield')!, { x, z } = who.view.position;
    player.spawn(x, z + 2, 0, who.view.position.y + 0.2); rest(20); flow.journey.talks.length = 0; rest(1);
    return who;
  };
  return { ...s, rest, press, visit };
};

describe('ayaküstü söz', () => {
  it('art arda E sıraya söz dizmez, söz sürerken ipucu susar', async () => {
    const { flow, press, visit } = await start(), who = visit();
    expect(flow.view.prompt?.name).toBe(who.npc.name);
    for (let i = 0; i < 5; i++) press('interact');
    expect(flow.journey.talks.map((t) => t.near)).toEqual([who.npc.id]);
    expect(flow.view.prompt).toBeNull();
    flow.talkDone(flow.journey.talk!); press('interact');
    expect(flow.journey.talks).toHaveLength(1);
  });
  it('kişiden uzaklaşınca söz biter, kahramanın mırıltısı sürer', async () => {
    const { flow, player, press, rest, visit } = await start(), who = visit();
    flow.journey.talks.push({ lines: [{ who: 'hero', text: { tr: 'a', en: 'a' } }], murmur: true });
    press('interact');
    expect(flow.journey.talk?.near).toBe(who.npc.id);
    player.spawn(player.position.x, who.view.position.z + CHAT.leave + 2, 0); rest(2);
    expect(flow.view.talk?.lines[0]?.who).toBe('hero');
  });
  it('söz başlarken kamera kişiyi kahramanın yanına alır, farenin dediği olur', async () => {
    const { player, press, rest, visit } = await start(); visit();
    const before = player.rig.yaw; press('interact'); rest(80);
    expect(Math.abs(player.rig.yaw - before)).toBeGreaterThan(CHAT.side * 0.5);
  });
});

describe('kilitli güç', () => {
  it('nedeni bir kez söylenir, kayıttan sonra da yinelenmez', async () => {
    const kept = memory(), { flow, press, rest } = await start(kept.save()); rest(4); flow.journey.talks.length = 0;
    const said = (): string | undefined => { const t = flow.journey.talk; if (t) flow.talkDone(t); return t?.lines[0]?.text.tr; };
    press('jump'); expect(said()).toBeUndefined();
    press('jump'); expect(said()).toBe(LOCKED.flight.tr);
    press('jump'); expect(said()).toBeUndefined();
    press('fire'); expect(said()).toBe(LOCKED.spells.tr);
    press('frost'); expect(said()).toBeUndefined();
    flow.store();
    const again = await start(kept.save()); again.rest(4); again.flow.journey.talks.length = 0;
    again.press('wind'); expect(again.flow.journey.talk).toBeNull();
  });
});
