import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { seaLevel } from '../world/ebb';
import { LETTER } from './cove';
import { anchorsOf, flatDistance, standOn } from './places';
import { memory, open, skipTo } from './testing';

const FRAME = 1 / 20, /** Şişe, çapasından en çok bu kadar ayrılır; kahraman yanında durur, m. */ OFF = 1.6, /** Gövdenin yarı eni ve payı, m. */ SIDE = 6;
type Opened = Awaited<ReturnType<typeof open>>;
const wait = ({ game }: Opened, seconds: number): void => { for (let t = 0; t < seconds; t += FRAME) game.advance(FRAME); };
const dry = ({ game: { ctx: { terrain } } }: Opened, p: { x: number; z: number }): boolean => terrain.waterAt(p.x, p.z) <= terrain.heightAt(p.x, p.z);

describe('Ayna Koyu', () => {
  it('gök yırtılınca deniz çekilir, Camsırt kumda kalır; ışıkla döner, o da gider', async () => {
    const s = await open(memory().save()), { game: { ctx }, flow, player } = s, { cove } = flow, { whale } = cove, flag = (f: 'sky.torn' | 'tide.returned'): void => ctx.events.emit('story:flag', { flag: f });
    player.spawn(whale.x - 60, whale.z, 0); wait(s, FRAME);
    expect([seaLevel(whale.x, whale.z), dry(s, whale), cove.body]).toEqual([0, false, null]);
    flag('sky.torn'); wait(s, 1);
    // Su birden yok olmaz; balina çekilen suyun altından çıkar.
    expect(seaLevel(whale.x, whale.z)).toBeGreaterThan(-2);
    wait(s, 25);
    expect([dry(s, whale), cove.body?.state]).toEqual([true, 'beached']);
    for (const { id, place } of ['sea-bed', 'whale', 'hush'].flatMap((id) => anchorsOf(flow.places, 'mirrorcove', id))) {
      expect(dry(s, place), id).toBe(true); expect(flatDistance(place, whale), id).toBeGreaterThan(SIDE);
    }
    flag('tide.returned'); wait(s, 25);
    expect([dry(s, whale), seaLevel(whale.x, whale.z), cove.body?.state]).toEqual([false, 0, 'rising']);
    wait(s, 90);
    expect(cove.body).toBeNull();
  });
  it('deniz dönerken yatakta kalan suya batmaz, kalkan balinanın içinde kalmaz', async () => {
    const s = await open(memory().save()), { game: { ctx }, flow, player } = s, { cove } = flow, { whale } = cove, { pos } = player.motion;
    ctx.events.emit('story:flag', { flag: 'sky.torn' }); wait(s, FRAME); cove.settle();
    player.spawn(whale.x, whale.z, 0); wait(s, 1);
    player.spawn(whale.x, whale.z, 0, whale.y + 10); wait(s, 3);
    expect(pos.y, 'sırtta durulur').toBeGreaterThan(whale.y + 4);
    ctx.events.emit('story:flag', { flag: 'tide.returned' });
    for (let t = 0; t < 30; t++) { wait(s, 1); expect(pos.y, `${t}. sn`).toBeGreaterThan(seaLevel(pos.x, pos.z) - 1.2); }
    expect(cove.body!.state).toBe('rising'); expect(flatDistance(pos, cove.body!.object.position)).toBeGreaterThan(SIDE);
    expect(player.hp).toBe(player.maxHp);
  });
  it('fener sahnesi oyuncu yere basınca başlar', async () => {
    const s = await open(memory().save()); skipTo(s, 'tide.7');
    const { flow, player } = s, { motion } = player, at = flow.whereIs(flow.journey.needs[0]!)!;
    player.spawn(at.x + 40, at.z, 0); wait(s, 1);
    motion.pos.set(at.x, at.y! + 2.5, at.z); motion.mount();
    for (let t = 0; t < 1; t += FRAME) { s.game.advance(FRAME); if (motion.mode !== 'ride') break; expect(flow.scene).toBeNull(); }
    player.spawn(at.x, at.z, 0, at.y! + 0.5); wait(s, 1);
    expect([motion.grounded, flow.scene?.kind]).toEqual([true, 'lamp']);
  });
  it('kayıt açılınca deniz hikâyenin yerindedir', async () => {
    const { save, storage } = memory(), s = await open(save()); storage.clear();
    s.game.ctx.events.emit('story:flag', { flag: 'sky.torn' }); wait(s, FRAME); s.flow.store();
    const torn = await open(save()); wait(torn, FRAME);
    expect(dry(torn, torn.flow.cove.whale)).toBe(true);
    torn.game.ctx.events.emit('story:flag', { flag: 'tide.returned' }); wait(torn, FRAME); torn.flow.store();
    const back = await open(save()); wait(back, FRAME);
    expect(seaLevel(back.flow.cove.whale.x, back.flow.cove.whale.z)).toBe(0);
  });
  it('dört mektup Camsırt\'ın kendi şişeleridir: yanında durulur, alınan sırttan kalkar', async () => {
    const s = await open(memory().save()); skipTo(s, 'tide.5');
    s.player.spawn(s.flow.cove.whale.x - 30, s.flow.cove.whale.z, 0); wait(s, 1);
    const { flow, game: { ctx }, player } = s, body = flow.cove.body!, spots = flow.things.left, at = new Vector3();
    expect(spots.map((p) => p.key)).toEqual([1, 2, 3, 4].map((n) => `${LETTER}-${n}`));
    wait(s, FRAME);
    for (const [i, { place }] of anchorsOf(flow.places, 'mirrorcove', LETTER).entries()) {
      const bottle = body.lettersAt[i]!;
      expect(spots[i]!.position.distanceTo(bottle)).toBe(0);
      expect(standOn(ctx, place, at).distanceTo(bottle), place.x.toString()).toBeLessThan(OFF);
      player.spawn(bottle.x, bottle.z, 0, bottle.y + 0.5); wait(s, 1.5);
      expect(player.position.distanceTo(bottle), `${i} yanında durulmuyor`).toBeLessThan(OFF);
    }
    flow.journey.talks.length = 0; player.rig.yaw = Math.atan2(player.position.x - body.lettersAt[3]!.x, player.position.z - body.lettersAt[3]!.z); wait(s, FRAME);
    const { key } = flow.things.focus!, i = Number(key.at(-1)) - 1;
    flow.things.use(); wait(s, 2 * FRAME);
    expect([0, 1, 2, 3].map((n) => body.has(n))).toEqual([0, 1, 2, 3].map((n) => n !== i));
  });
});
