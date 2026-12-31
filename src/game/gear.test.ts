import { describe, expect, it } from 'vitest';
import type { Damage } from '../contracts';
import { STEP } from '../core/loop';
import { advance, initialState } from '../story/machine';
import { QUESTS } from '../story/quests';
import type { QuestId, StoryState } from '../story/types';
import { Award } from './award';
import type { Foe } from './foe';
import { OUTFITS, type Outfit } from '../player/outfits';
import { lookOf, mighty } from './gear';
import type { PlayerSave, StorySave } from './record';
import { blow, memory, open } from './testing';
import { chosenOf, MIGHT, Vitals, type WornSave } from './vitals';

const HIT = 100, PATIENCE = 20;
/** Her sınama koca oyunu bir iki kez açar. */
const ROOM = { timeout: 60_000 };
/** Hikâyeyi sırayla bu adımın başına getirir. */
function upTo(quest: QuestId, step: number): StoryState {
  let s = initialState();
  for (const q of QUESTS) for (let i = 0; i < q.steps.length; i++) {
    if (q.id === quest && i === step) return s;
    while ((s.step[q.id] ?? 0) === i) s = advance(s, q.steps[i]!.when).state;
  }
  return s;
}
const saved = (story: StoryState, gear?: Partial<WornSave>): ReturnType<ReturnType<typeof memory>['save']> => {
  const save = memory().save();
  save.write('hikaye', { story, taken: [], views: [], seconds: 0, used: {}, line: [], endedAt: null } as unknown as StorySave);
  if (gear) save.write('oyuncu', { x: -12, z: 640, yaw: 0, vitals: { hp: 100, mana: 100, weapon: 'sword', grand: 0, gear } } as unknown as PlayerSave);
  return save;
};
/** Konuşmalar atlanarak oynanır. */
const play = ({ game, flow }: Awaited<ReturnType<typeof open>>, stop: () => boolean): number => {
  let t = 0;
  for (; t < PATIENCE && !stop(); t += STEP) { flow.journey.talks.length = 0; game.advance(STEP); }
  return t;
};

describe('donanım', ROOM, () => {
  it('kademe hasarı katlar, yalnız o silahınkini ve yalnız oyuncununkini', () => {
    const taken: number[] = [], foe = { hit: (d: Damage) => { taken.push(d.amount); } } as unknown as Foe, vitals = new Vitals({ hp: 1, maxHp: 1 });
    const spawner = mighty({ spawn: () => foe }, vitals), got = spawner.spawn(null as never, null as never)!;
    spawner.spawn(null as never, null as never);
    vitals.tiers.sword = 4;
    got.hit({ ...blow(HIT), weapon: 'sword' }); got.hit({ ...blow(HIT), weapon: 'bow' }); got.hit(blow(HIT)); got.hit({ ...blow(HIT), weapon: 'sword', source: 'enemy' });
    expect(MIGHT).toBeCloseTo(1.08);
    expect(taken[0]).toBeCloseTo(HIT * MIGHT ** 3); expect(taken.slice(1)).toEqual([HIT, HIT, HIT]);
  });

  it('eski kayıt açılınca hak edilen her şey törensiz gelir', async () => {
    const s = await open(saved(upTo('tide', 0))), { flow } = s;
    expect(flow.vitals.tiers).toEqual({ sword: 3, staff: 3, bow: 4 });
    expect(flow.view.gear).toMatchObject({ robes: 4, coming: { bow: [] } });
    expect(play(s, () => flow.scene !== null || !!flow.view.award)).toBeGreaterThanOrEqual(PATIENCE);
    s.game.dispose();
  });

  it('ödül kazanılınca tören açılır, biter ve denetim geri gelir', async () => {
    const s = await open(saved(upTo('sentinel', 2))), { flow, game, player } = s;
    expect(flow.vitals.tiers.sword).toBe(1);
    game.ctx.events.emit('combat:death', { target: { kind: 'stone-sentinel', position: player.position } as never });
    expect(play(s, () => flow.scene instanceof Award)).toBeLessThan(PATIENCE);
    expect(flow.vitals.tiers.sword).toBe(2); expect(flow.view.award).toMatchObject({ gift: 'sword', tier: 2, live: true, shown: false });
    const seconds = play(s, () => flow.scene === null);
    expect(seconds).toBeGreaterThan(2.5); expect(seconds).toBeLessThan(3.6);
    expect(flow.view.award).toMatchObject({ live: false, shown: true });
    play(s, () => !flow.view.award); expect(flow.view.award).toBeNull(); expect(player.held).toBe(false);
    s.game.dispose();
  });

  it('tuşla atlanır: silah yine eldedir, ad yine okunur', async () => {
    const s = await open(saved(upTo('wind', 3))), { flow, game } = s;
    expect(flow.vitals.weapon).toBe('sword');
    game.ctx.events.emit('story:talk', { npc: 'bodo' });
    play(s, () => flow.scene instanceof Award);
    game.input.set('script', 'interact', true); game.advance(STEP); game.input.set('script', 'interact', false);
    expect(play(s, () => flow.scene === null)).toBeLessThan(0.2);
    expect(flow.vitals.weapon).toBe('bow'); expect(flow.vitals.tiers.bow).toBe(2);
    expect(flow.view.award).toMatchObject({ gift: 'bow', shown: true, live: false });
    // Hemen ardından konuşma başlarsa yazı sözün üstünde beklemez.
    Object.defineProperty(s.player, 'held', { get: () => true, set: () => undefined });
    expect(play(s, () => !flow.view.award)).toBeLessThan(0.7);
    s.game.dispose();
  });

  it('tören sırasında kapanan oyun ödülü yitirmez', async () => {
    const save = saved(upTo('wind', 6)), s = await open(save), { flow, game, player } = s;
    expect(flow.view.gear!.robes).toBe(2);
    game.ctx.events.emit('combat:death', { target: { kind: 'cliff-crane', position: player.position } as never });
    play(s, () => flow.scene instanceof Award); flow.store(); s.game.dispose();
    const again = await open(save); expect(again.flow.view.gear).toMatchObject({ robes: 3, outfit: 'gokcizer' }); expect(again.flow.scene).toBeNull(); again.game.dispose();
  });
});

describe('seçim', ROOM, () => {
  it('seçilen kademe görünür ve kayda girer, hasar gücü en yüksekte kalır', async () => {
    const save = saved(upTo('tide', 0)), { flow, game, player } = await open(save), might = flow.vitals.might('bow');
    expect(flow.vitals.worn).toEqual({ sword: 3, staff: 3, bow: 4 }); expect(flow.vitals.outfit).toBe('pelerinli');
    expect(flow.wear('bow', 2)).toBe(true); expect(flow.wear('cape', 1)).toBe(true);
    expect(flow.wear('sword', 4)).toBe(false);
    expect(flow.view.weapon).toBe('bow'); expect(flow.view.gear).toMatchObject({ worn: { bow: 2, sword: 3 }, outfit: 'cirak', tiers: { bow: 4 } });
    const host = (flow.fight.combat as unknown as { host: { rank(w: string): number } }).host;
    expect(host.rank('bow')).toBe(2); expect(flow.vitals.might('bow')).toBe(might);
    expect(player.held).toBe(false);
    flow.store(); game.dispose();
    const again = await open(save); expect(again.flow.vitals.worn).toEqual({ sword: 3, staff: 3, bow: 2 });
    expect(again.flow.vitals).toMatchObject({ weapon: 'bow', outfit: 'cirak', robes: 4 }); expect(again.flow.vitals.might('bow')).toBe(might);
    again.game.dispose();
  });
  it('seçimden sonra gelen ödül kendiliğinden kuşanılır, tören sürerken seçim beklenir', async () => {
    const s = await open(saved(upTo('sentinel', 2))), { flow, game, player } = s;
    expect(flow.wear('sword', 1)).toBe(true);
    game.ctx.events.emit('combat:death', { target: { kind: 'stone-sentinel', position: player.position } as never });
    play(s, () => flow.scene instanceof Award);
    expect(flow.vitals.worn.sword).toBe(2); expect(flow.wear('sword', 1)).toBe(false);
    play(s, () => flow.scene === null);
    expect(flow.wear('sword', 1)).toBe(true); expect(flow.view.gear!.worn.sword).toBe(1);
    game.dispose();
  });
  it('uçuş açılmadan asa ve yay kuşanılmaz; nereden geleceği söylenir', async () => {
    const { flow, game } = await open(memory().save());
    expect(flow.wear('staff', 1)).toBe(false); expect(flow.wear('cape', 2)).toBe(false); expect(flow.vitals.weapon).toBe('sword');
    expect(flow.view.gear!.coming).toMatchObject({ sword: { length: 3 }, staff: { length: 3 }, bow: { length: 3 }, cape: { length: 3 } });
    game.dispose();
  });
  it('eski ve bozuk kayıt oyunu bozmaz', () => {
    const v = new Vitals({ hp: 1, maxHp: 1 }), rest = { hp: 1, mana: 1, weapon: 'sword' as const, grand: 0 };
    Object.assign(v.tiers, { sword: 3, staff: 2, bow: 1 }); v.robes = 2;
    v.restore(rest); v.rewear(); expect(v.worn).toEqual({ sword: 3, staff: 2, bow: 1 }); expect(v.outfit).toBe('gezgin');
    v.restore({ ...rest, gear: { worn: { sword: 9, staff: NaN }, top: { sword: 3, staff: 2, bow: 1 } } } as never); v.rewear(); expect(v.worn).toEqual({ sword: 3, staff: 2, bow: 1 });
  });
});

describe('kıyafetler', ROOM, () => {
  const TIERS = { sword: 1, staff: 1, bow: 1 }, kept = (o: Partial<WornSave>): WornSave => ({ worn: TIERS, top: TIERS, outfit: 'cirak', ...o });
  const wears = (robes: number, save: WornSave | null): [Outfit, number] => { const c = chosenOf(TIERS, robes, save); return [c.outfit, c.robes]; };
  it('eski kayıtta ödül giysisi pelerinli takıma dönüşür, hak edilenlerin hepsi gelir', () => {
    expect(wears(3, kept({ outfit: 'gokcizer', cape: true }))).toEqual(['pelerinli', 4]); expect(wears(4, kept({ outfit: 'gokcizer', cape: true }))).toEqual(['pelerinli', 4]);
    expect(wears(3, kept({ outfit: 'cirak', cape: true }))).toEqual(['cirak', 4]);
    expect(wears(2, kept({ cape: false }))).toEqual(['gezgin', 2]); expect(wears(1, kept({ cape: false }))).toEqual(['cirak', 1]); expect(wears(1, null)).toEqual(['cirak', 1]);
    expect(wears(3, kept({ cape: false }))).toEqual(['pelerinli', 4]);
  });
  it('yeni kayıtta seçim korunur, sonradan kazanılan giyilir, bozuk seçim en yeniyi verir', () => {
    expect(wears(3, kept({ outfit: 'gezgin', robes: 3 }))).toEqual(['gezgin', 3]); expect(wears(3, kept({ outfit: 'cirak', robes: 2 }))).toEqual(['gokcizer', 3]);
    expect(wears(2, kept({ outfit: 'pelerinli', robes: 2 }))).toEqual(['gezgin', 2]); expect(wears(2, kept({ outfit: 'yok' as Outfit, robes: NaN }))).toEqual(['gezgin', 2]);
  });
  it('başlıkta oturmuş kumaş yalnız aynı yerde oyuna geçerken korunur', async () => {
    const { flow, game, player } = await open(memory().save());
    const kept: boolean[] = [];
    player.body.settle = (_, keep = false) => { kept.push(keep); };
    flow.rest();
    flow.begin(true);
    flow.store();
    flow.rest();
    flow.begin();
    expect(kept).toEqual([false, true, false, false]);
    game.dispose();
  });
  it('kahraman ilk kareden önce kayıttaki kıyafeti ve silahlarıyla kurulur', async () => {
    const story = upTo('tide', 0), gear = { worn: { sword: 2, staff: 3, bow: 1 }, top: { sword: 3, staff: 3, bow: 4 }, outfit: 'gezgin', robes: 3 } as const;
    expect(lookOf(story, gear)).toEqual({ outfit: 'gezgin', arms: gear.worn }); expect(lookOf(initialState(), null)).toEqual({ outfit: 'cirak', arms: { sword: 1 } });
    const { flow, game, player } = await open(saved(story, gear)), worn: string[] = [], real = player.dress.bind(player);
    player.dress = (o, quiet) => { worn.push(o); return real(o, quiet); };
    expect(flow.look).toEqual({ outfit: 'gezgin', arms: gear.worn });
    flow.rest(); await flow.greeted; flow.begin(); expect(worn).toEqual(['gezgin', 'gezgin']);
    flow.rest(); flow.begin(true); expect(worn.slice(2)).toEqual(['gezgin', 'cirak']);
    game.dispose();
  });
  const EARN: [Outfit, QuestId, number, (g: Awaited<ReturnType<typeof open>>) => void][] = [
    ['gezgin', 'drawing', 1, ({ game }) => game.ctx.events.emit('story:talk', { npc: 'emeris' })],
    ['gokcizer', 'wind', 6, ({ game, player }) => game.ctx.events.emit('combat:death', { target: { kind: 'cliff-crane', position: player.position } as never })],
    ['pelerinli', 'heart', 0, ({ game }) => game.ctx.events.emit('region:enter', { region: 'ashcrown' })],
  ];
  it.each(EARN)('%s kazanılınca törende kendiliğinden giyilir', async (outfit, quest, step, earn) => {
    const tier = OUTFITS.indexOf(outfit) + 1, s = await open(saved(upTo(quest, step), kept({ robes: tier - 1 }))), { flow, game } = s;
    expect(flow.vitals).toMatchObject({ outfit: 'cirak', robes: tier - 1 }); expect(flow.wear('cape', tier as 2)).toBe(false);
    earn(s); expect(play(s, () => flow.scene instanceof Award)).toBeLessThan(PATIENCE);
    expect(flow.view.award).toMatchObject({ gift: 'cape', tier }); expect(flow.vitals).toMatchObject({ outfit, robes: tier });
    play(s, () => flow.scene === null); expect(flow.wear('cape', 1)).toBe(true); expect(flow.vitals.outfit).toBe('cirak');
    game.dispose();
  });
  it('eski kayıtla gelmiş kıyafet için bir daha tören açılmaz', async () => {
    const s = await open(saved(upTo('heart', 0), kept({ outfit: 'gokcizer', cape: true }))), { flow, game } = s;
    expect(flow.vitals).toMatchObject({ outfit: 'pelerinli', robes: 4 }); game.ctx.events.emit('region:enter', { region: 'ashcrown' });
    expect(play(s, () => flow.scene instanceof Award)).toBeGreaterThanOrEqual(PATIENCE); game.dispose();
  });
});
