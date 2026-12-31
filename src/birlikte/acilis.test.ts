import { expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { bare } from '../duel/open';
import { Mates } from './mates';
import { CoopClient } from './client';
import { plain } from './crew.testkit';
import { openBlind, type Table } from './open';
import { CoopSession } from './session';
import { Party, STEP, Stub } from './wire.testkit';

const clean = { delay: 0, jitter: 0, loss: 0 };

it('hazır seçimi ekip haberinde kaybolmaz, sahne ve koruyucu gelmeden odaya gitmez', () => {
  const p = new Party(clean), host = p.clients[0]!;
  p.run(0.1);
  const guest = p.guest('Deniz'); guest.building(true); p.run(0.1);
  host.loaded(host.kind); host.wear(host.gear, true);
  guest.wear(guest.gear, true); guest.loaded(guest.kind); p.run(0.2);
  expect(guest.ready).toBe(true);
  expect(host.crew[1]).toMatchObject({ ready: false, set: false });
  expect(host.phase).toBe('lobby');
  guest.building(false); p.run(0.2);
  expect(host.phase).toBe('count');
});

it('vazgeçme, koruyucu değişimi ve ayrılma bekleyen hazır seçimini siler', () => {
  const p = new Party(clean), c = p.clients[0]!;
  c.building(true); p.run(0.1); c.wear(c.gear, true); c.wear(c.gear, false); p.run(0.1);
  expect(c.ready).toBe(false);
  c.wear(c.gear, true); c.choose('root-mother'); p.run(0.1); expect(c.ready).toBe(false);
  c.wear(c.gear, true); c.leave(); c.building(false); expect(c.ready).toBe(false);
});

it('robot zemini beklerken oda açılır, çıkıştan sonra eski robot geri gelmez', async () => {
  let release!: (table: Table) => void;
  const companion = new Promise<Table>((done) => { release = done; }), dispose = vi.fn();
  const s: CoopSession = new CoopSession({ server: '', rng: createRng(3), clock: () => 0, warden: () => new Stub(s.now), dial: () => { throw Error(); }, companion: () => companion });
  s.client.events = s.heard;
  const work = s.spar('Ada', 'root-mother');
  expect(s.client.code).not.toBe(''); expect(s.waiting).toBe(false);
  for (let i = 0; i < 10; i++) s.step(STEP);
  expect(s.client.crew[1]?.name).toBe('Robot');
  s.leave(); release({ game: { dispose } } as unknown as Table); await work;
  expect(dispose).toHaveBeenCalledOnce(); expect(s.client.code).toBe(''); expect(s.practice).toBe(false);
});

it('sahnesiz çekirdek ilk yerleşimde odanın son seçimine gider', async () => {
  const client = new CoopClient(), { game, bout } = await openBlind({ client, ...plain(), clock: () => 0 });
  client.building(true);
  const go = vi.spyOn(bout.lair, 'go');
  client.code = 'TEST'; client.kind = 'root-mother'; client.events.crew?.();
  await bout.travel('cliff-crane');
  expect(go).not.toHaveBeenCalled(); expect(bout.loading).toBe(true);
  client.kind = 'frost-stag'; client.events.crew?.();
  await bout.arrange('stone-sentinel');
  expect(go).toHaveBeenCalledExactlyOnceWith('frost-stag');
  expect(bout.loading).toBe(true);
  client.building(false); expect(bout.loading).toBe(false);
  game.dispose();
});

it('ısınma sırasında süren dövüşe giren konuk sahne bitince izlemeye başlar', async () => {
  const p = new Party(clean);
  p.open(2);
  const client = p.guest('Ege'); client.building(true);
  const { game, bout } = await openBlind({ client, ...plain(), clock: () => p.now });
  const calls = vi.fn(); bout.hooks.match = calls;
  p.run(0.3); expect(client.phase).toBe('fight'); expect(client.stand).toBe('out');
  expect(bout.meeting).toBe(true); expect(calls).not.toHaveBeenCalled();
  await bout.arrange(client.kind);
  bout.beginScene();
  expect(bout.fighting).toBe(true); expect(calls).toHaveBeenCalledWith('fight', 'lobby');
  game.dispose();
});

it('sahne gelse bile seçilen koruyucu gelmeden hazır sözü verilmez', () => {
  const p = new Party(clean), c = p.clients[0]!;
  c.building(true); p.run(0.1);
  const other = p.guest('Dost');
  p.run(0.1); c.wear(c.gear, true); c.building(false); p.run(0.1);
  expect(other.crew[0]).toMatchObject({ ready: false, set: false });
  expect(c.ready).toBe(true);
  c.loaded(c.kind); p.run(0.1);
  expect(other.crew[0]).toMatchObject({ ready: true, set: true });
});

it('perde inerken gelen önceki koruyucu yolculuğu bitirmez', async () => {
  const client = new CoopClient(), { game, bout } = await openBlind({ client, ...plain(), clock: () => 0 });
  const loaded = vi.spyOn(client, 'loaded');
  const previous = bout.travel('frost-stag');
  await Promise.resolve();
  bout.moving = () => new Promise(() => {});
  void bout.travel('root-mother');
  await previous;
  expect(loaded).not.toHaveBeenCalled(); expect(bout.loading).toBe(true);
  game.dispose();
});

it('kapıda gelen yoldaşın gövdesi ilk çizime bir kez hazırlanır', async () => {
  const client = new CoopClient(), { game, player } = await openBlind({ client, ...plain(), clock: () => 0 });
  client.building(true);
  client.crew[1] = { name: 'Dost', gear: client.gear, here: true, ready: false, set: false };
  const tailor = vi.fn(async () => bare(player));
  const mates = new Mates(game.ctx, client, [], player, tailor);
  const first = mates.prepare();
  mates.muster(); await first;
  expect(tailor).toHaveBeenCalledOnce();
  expect(mates.at(1).puppet.body?.object.visible).toBe(true);
  mates.dispose(); game.dispose();
});
