/** Atın ve uçuşun gelişmesi oyunun içinde: basamak kuralı, kayıt, çağırma, biniş, dağılma ve uçuşun yeni hünerleri. */
import { Group, Object3D, Vector3 } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Action } from '../core/actions';
import type { Body } from '../core/combat';
import { STEP } from '../core/loop';
import { CALL, STAGGER, SWOOP, WHISTLE } from '../player/steed/tuning';
import { PATHS, STRIDE_STEPS, strideRank, strideShare, stridden } from './strides';
import { hurt, memory, open } from './testing';

/** Ekransız at: kemikleri yerinde, görüntüsü yok. */
vi.mock('../creatures/at', () => ({
  createSteed: async () => {
    const bones = Array.from({ length: 5 }, () => new Object3D()), object = new Group(), skin = new Object3D(); skin.name = 'beden';
    object.add(new Group().add(skin, ...bones)); bones[0]!.position.y = 1.4;
    return { object, seat: bones[0], stirrups: [bones[1], bones[2]], reins: [bones[3], bones[4]], coat: { knobs: { whole: { value: 1 } } }, current: 'dinlenme', phase: 0, duration: () => 1, play() {}, update() {}, setStage() {}, setQuality() {}, dispose() {} };
  },
}));
vi.mock('../fx/steed', () => ({ SteedFx: class { object = new Object3D(); gather() {} scatter() {} rise() {} flower() {} ring() {} burst() {} update() {} clear() {} dispose() {} } }));

/** Ata yürüyüp oturmaya ya da inmeye yeten süre, sn. */
const MOUNTING = 2.6;
const PATIENCE = 120_000, FIELD = { x: 24, z: 640 };
beforeAll(() => { for (const channel of ['warn', 'error'] as const) vi.spyOn(console, channel).mockImplementation(() => undefined); });

const stand = async (save = memory().save()) => {
  const s = await open(save), { game, player, flow } = s, run = (seconds: number, ...keys: Action[]): void => {
    for (const k of keys) game.input.set('script', k, true);
    for (let t = 0; t < seconds; t += STEP) { flow.journey.talks.length = 0; player.immune = 0; game.advance(STEP); }
    game.input.releaseAll('script');
  };
  player.spawn(FIELD.x, FIELD.z, 3.1); run(0.4);
  const summon = async (): Promise<void> => { player.call(); await vi.waitFor(() => { run(STEP * 6); expect(player.mount.here).toBe(true); }, { timeout: PATIENCE }); run(5); };
  return { ...s, run, summon };
};

describe('yolun basamakları', () => {
  it('basamak puanla açılır, pay basamağın içinde 0 ile 1 arasındadır', () => {
    for (const path of PATHS) STRIDE_STEPS[path].forEach((least, i) => {
      expect(strideRank(path, least)).toBe(i + 1); if (i) expect(strideRank(path, least - 0.01)).toBe(i);
      expect(strideShare(path, least)).toBe(i + 1 === STRIDE_STEPS[path].length ? 1 : 0);
    });
  });
  it('koruyucular tek başına atı dördüncü basamağa yakın getirir; beşinci yol ister', () => {
    expect(strideRank('steed', stridden(['a', 'b', 'c', 'd', 'e', 'f']).steed)).toBeLessThan(5);
  });
  it('koruyucu ata bir kez öğretir; basamak sessiz kayıtla döner, yeni oyun sıfırlar', async () => {
    const disk = memory(), { flow, game, player } = await open(disk.save()), win = (kind: string): void => game.ctx.events.emit('guardian:end', { kind, won: true } as never);
    win('stone-sentinel'); win('stone-sentinel'); expect(flow.strides.points.steed).toBe(10); expect(flow.strides.rank('steed')).toBe(2);
    flow.strides.learn('flight', 95); flow.store();
    const next = await open(disk.save());
    expect(next.flow.strides.save()).toEqual(flow.strides.save()); expect(next.flow.view.strides).toMatchObject({ ranks: [2, 3], rise: null });
    expect(next.player.mount.stage).toBe(2); expect(next.player.motion.wing).toBe(3); expect(player.mount.stage).toBe(1);
    next.flow.begin(true); expect(next.flow.view.strides!.ranks).toEqual([1, 1]); expect(next.player.motion.wing).toBe(1);
  }, PATIENCE);
  it('gelişmeden önceki kayıt açılır', async () => {
    const disk = memory(), { flow } = await open(disk.save()); flow.store();
    for (const [key, text] of disk.storage) disk.storage.set(key, JSON.stringify(JSON.parse(text), (k, v: unknown) => (k === 'strides' ? undefined : v)));
    expect((await open(disk.save())).flow.view.strides!.ranks).toEqual([1, 1]);
  }, PATIENCE);
});

describe('çantadaki at', () => {
  it('açılmış görünüş seçilir, gücü değişmez; seçim kayıtla döner', async () => {
    const disk = memory(), { flow, player: { mount } } = await open(disk.save()), wear = (look: number): boolean => flow.view.steed!.dress(look);
    flow.strides.learn('steed', STRIDE_STEPS.steed[2]!); mount.grow(3, true);
    expect(wear(4)).toBe(false); expect(mount.look).toBe(3); expect(flow.strides.save()).not.toHaveProperty('look');
    expect(wear(2)).toBe(true); expect([mount.look, mount.stage]).toEqual([2, 3]); flow.store();
    const next = await open(disk.save());
    expect([next.player.mount.look, next.player.mount.stage, next.flow.view.steed!.look]).toEqual([2, 3, 2]);
    expect(next.flow.view.steed!.dress(3)).toBe(true); expect(next.flow.strides.save()).not.toHaveProperty('look');
  }, PATIENCE);
  it('görünüşsüz ya da bozuk kayıt en yeni hâliyle açılır', async () => {
    const disk = memory(), { flow } = await open(disk.save()); flow.strides.learn('steed', STRIDE_STEPS.steed[1]!); flow.store();
    for (const look of [undefined, 9, 'üç']) {
      for (const [key, text] of disk.storage) disk.storage.set(key, JSON.stringify(JSON.parse(text), (k, v: unknown) => (k === 'strides' ? { ...(v as object), look } : v)));
      const { player: { mount } } = await open(disk.save()); expect([mount.look, mount.stage]).toEqual([2, 2]);
    }
  }, PATIENCE);
});

describe('at', () => {
  it('çağrılınca gelir, taşır, inip uzaklaşınca dağılır; gidilen yol sayılır', async () => {
    const { player, flow, run, summon } = await stand(), { mount, motion } = player;
    await summon(); expect(mount.state).toBe('waiting'); expect(mount.near).toBe(true);
    player.call(); run(MOUNTING); expect(mount.state).toBe('riding');
    const from = motion.pos.clone(); run(4, 'forward', 'dash');
    expect(motion.pos.distanceTo(from)).toBeGreaterThan(25); expect(flow.strides.points.steed).toBeCloseTo(mount.ridden / 100, 1);
    run(4); player.call(); run(MOUNTING); expect(mount.state).toBe('waiting'); expect(motion.grounded).toBe(true);
    motion.pos.x += CALL.farewell + 5; run(0.1); expect(mount.here).toBe(false);
  }, PATIENCE);
  it('ıslık önce, at sonra gelir; çağrılamıyorsa ıslık sönük kalır', async () => {
    const { player, game, run, summon } = await stand(), { mount } = player, heard: string[] = [], real = game.ctx.audio.play.bind(game.ctx.audio);
    game.ctx.audio.play = (id, o) => { heard.push(id); real(id, o); };
    await summon(); expect(heard.indexOf('whistle_call')).toBe(0); expect(heard).toContain('neigh_far');
    mount.lose(true); run(1); player.call(); run(WHISTLE.answer * 0.6); expect(mount.here).toBe(false); run(0.6); expect(mount.here).toBe(true);
    mount.lose(true); run(1); heard.length = 0; mount.barred = () => true; player.call(); run(2); expect(heard).toContain('whistle_short'); expect(mount.here).toBe(false);
  }, PATIENCE);
  it('açılış kamerası sürerken basılan H unutulmaz: serbest kalınca at gelir; menüde basılan ve eskiyen unutulur', async () => {
    const { player, flow, run, summon } = await stand(), { mount } = player, wait = (seconds: number): void => { flow.idle = true; run(STEP); player.call(); run(seconds); };
    await summon(); mount.lose(true); run(1);
    wait(CALL.keep - 1); expect(mount.here).toBe(false); flow.idle = false; run(WHISTLE.answer + 0.2); expect(mount.here).toBe(true);
    mount.lose(true); run(1); wait(CALL.keep + 0.5); flow.idle = false; run(3); expect(mount.here).toBe(false);
    player.hears = () => false; wait(1); flow.idle = false; run(3); expect(mount.here).toBe(false);
  }, PATIENCE);
  it('ilk ağır darbeyi üstlenir, canın azı gider; ikincisinde dağılır, binici düşer ama yaşar', async () => {
    const { player, run, summon } = await stand(), { mount } = player, heavy = { ...hurt(30), stagger: 3 };
    await summon(); player.call(); run(MOUNTING);
    player.hit(hurt(4)); expect(mount.riding).toBe(true);
    player.immune = 0; const full = player.hp; player.hit(heavy); expect(mount.riding).toBe(true); expect(full - player.hp).toBeLessThan(heavy.amount * STAGGER.lighter + 1);
    player.immune = 0; player.hit(heavy); expect(mount.here).toBe(false); expect(player.motion.saddle).toBeNull();
    run(2); expect(player.alive).toBe(true); expect(player.motion.grounded).toBe(true);
  }, PATIENCE);
  it('dörtnalda küçüğü çiğner, köklüye dokunmaz; yüklü vuruş silahın atlı hamlesidir', async () => {
    const { player, game, flow, run, summon } = await stand(), { motion } = player, hits: Record<string, number> = { cuce: 0, dev: 0 }, out: string[] = [];
    await summon(); player.call(); run(MOUNTING); run(3, 'forward', 'dash');
    const { x, z } = motion.vel, pace = Math.hypot(x, z), stop = game.ctx.events.on('spell:cast', ({ id }) => out.push(id));
    for (const [id, away] of [['cuce', 12], ['dev', 16]] as const) {
      const at = motion.pos.clone().add(new Vector3((x / pace) * away, 0, (z / pace) * away));
      const body: Body = { id, team: 'enemy', radius: 0.5, height: 1.4, position: at, hp: 999, maxHp: 999, alive: true, rooted: id === 'dev', hit: () => { hits[id]!++; } };
      game.ctx.combat.register(body);
    }
    run(1.4, 'forward', 'dash'); expect(hits.cuce).toBeGreaterThan(0); expect(hits.dev).toBe(0);
    for (const [weapon, id] of [['sword', 'sword-reap'], ['staff', 'staff-crest'], ['bow', 'bow-fan']] as const) {
      flow.vitals.weapon = weapon; run(1.5); out.length = 0; run(0.9, 'attack'); run(0.2); expect(out.at(-1)).toBe(id);
    }
    stop();
  }, PATIENCE);
  it('biniş ve iniş yarıda kesilir; beden yerde kalır, at bekler', async () => {
    const { player, run, summon } = await stand(), { mount, motion } = player;
    await summon(); player.call(); run(0.2); expect(mount.state).toBe('mounting');
    run(0.1, 'forward'); expect([mount.state, motion.saddle]).toEqual(['waiting', null]);
    run(1); expect(motion.grounded).toBe(true); expect(motion.pos.distanceTo(mount.gallop.pos)).toBeLessThan(CALL.farewell);
    player.call(); run(MOUNTING); expect(mount.state).toBe('riding');
    player.call(); run(0.55); run(0.05, 'forward'); expect([mount.state, motion.saddle]).toEqual(['waiting', null]);
    run(1); expect(motion.grounded).toBe(true); expect(mount.view.share).toBe(0);
  }, PATIENCE);
  it('üçüncü basamaktan sonra düşenin altına koşar, eyere indirir; çok yüksekten gelmez', async () => {
    const { player, run, summon } = await stand(), { mount, motion } = player, fall = (high: number): void => { player.spawn(FIELD.x, FIELD.z, 3.1); motion.pos.y += high; motion.mode = 'air'; };
    await summon(); mount.lose(true); mount.grow(3, true);
    fall(SWOOP.high + 20); player.call(); expect(mount.here).toBe(false);
    fall(18); player.call(); run(WHISTLE.answerAir + STEP * 2); expect(mount.here).toBe(true); run(3.5);
    expect(mount.state).toBe('riding'); expect(motion.pos.distanceTo(mount.gallop.pos)).toBeLessThan(0.5);
  }, PATIENCE);
  it('genç at havadakine, hiçbiri koruyucu önünde gelmez; nedenini kahraman söyler', async () => {
    const { player, flow, run } = await stand(), said = (): number => flow.journey.talks.length;
    player.motion.pos.y += 12; player.motion.mode = 'air'; const quiet = said(); player.call(); expect(player.mount.here).toBe(false); expect(said()).toBeGreaterThan(quiet);
    run(3); player.mount.barred = () => true; flow.journey.talks.length = 0; player.call(); expect(player.mount.here).toBe(false); expect(said()).toBeGreaterThan(0);
  }, PATIENCE);
});

describe('uçuşun basamakları', () => {
  it('soluk uzar; ikinci hamle üçte, dalışın verdiği büyük soluk dörtte açılır', async () => {
    const { player, run } = await stand(), { motion } = player, fly = (wing: number): { spent: number; pushes: number } => {
      player.soar(wing, true); motion.canFly = true; player.spawn(FIELD.x, FIELD.z, 3.1, 160); motion.mode = 'air'; motion.mount(); motion.lungs.value = 1; run(0.5, 'forward');
      const was = motion.breath; run(0.1, 'forward', 'dash'); run(0.1, 'forward'); const once = was - motion.breath; run(0.1, 'forward', 'dash');
      return { spent: once, pushes: motion.breath < was - once * 1.5 ? 2 : 1 };
    };
    const [first, second, third] = [fly(1), fly(2), fly(3)] as const;
    expect(second.spent).toBeLessThan(first.spent); expect([first.pushes, second.pushes, third.pushes]).toEqual([1, 1, 2]);
    expect(motion.lungs.deep).toBe(false); player.soar(4, true); expect(motion.lungs.deep).toBe(true);
  }, PATIENCE);
});
