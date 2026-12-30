import { expect, it, vi } from 'vitest';
import { createRng } from '../core/rng';
import { Session } from '../duel/session';
import * as peers from './peer';

const join = vi.hoisted(() => vi.fn());
vi.mock('trystero', () => ({ joinRoom: join }));

type Peer = { peerId: string };
class FakeRoom {
  ready = Promise.resolve();
  ping = vi.fn(async () => 160);
  leave = vi.fn(async () => {});
  send = vi.fn(async (text: string, _to: { target: string }) => { this.other?.message(text, { peerId: this.id }); });
  makeAction = () => ({ send: this.send, onMessage: (f: FakeRoom['message']) => { this.message = f; } });
  other?: FakeRoom;
  message!: (text: string, p: Peer) => void;
  enter!: (p: Peer) => void;
  exit!: (p: Peer) => void;
  error!: (e: { code: string }) => void;
  onPeerJoin(f: FakeRoom['enter']) { this.enter = f; }
  onPeerLeave(f: FakeRoom['exit']) { this.exit = f; }
  onError(f: FakeRoom['error']) { this.error = f; }
  constructor(readonly id: string) {}
  pair(guest: FakeRoom) {
    this.other = guest; guest.other = this;
    this.enter({ peerId: guest.id }); guest.enter({ peerId: this.id });
  }
}

const TURN = { urls: ['turn:a:1?transport=udp'], username: 'u', credential: 'c' };
vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ turn: [TURN, { urls: ['https://kotu'], username: 'u', credential: 'c' }] }))));
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

it('tek eş, parola, hatanın aktarımı ve tıkanan sırada yalnız son konum', async () => {
  const room = new FakeRoom('a'), accept = vi.fn(), failed = vi.fn(), message = vi.fn();
  join.mockReturnValueOnce(room);
  const leave = peers.connect('ABCDE', accept, failed);
  await flush();
  expect(join).toHaveBeenCalledWith(expect.objectContaining({ password: 'ABCDE', maxUsers: 2, turnConfig: [TURN] }), 'ABCDE');
  for (const code of ['peer-connect-failed', 'handshake-failed', 'identity-failed']) room.error({ code });
  expect(failed).not.toHaveBeenCalled(); expect(room.leave).not.toHaveBeenCalled(); // takılan tanışma odayı kapatmaz
  room.error({ code: 'room-full' }); expect(failed).toHaveBeenCalledWith('full');
  room.enter({ peerId: 'b' }); room.enter({ peerId: 'c' }); expect(accept).toHaveBeenCalledTimes(1);
  const link = accept.mock.calls[0]![0] as peers.PeerLink;
  link.listen({ message, close() {} }); room.message('x', { peerId: 'c' }); expect(message).not.toHaveBeenCalled();
  let resume!: () => void;
  room.send.mockImplementationOnce(() => new Promise<void>(resolve => { resume = resolve; }));
  link.send('start');
  const pose = (t: number) => JSON.stringify({ k: 'pose', t });
  for (let t = 0; t < 200; t++) { link.send(pose(t)); if (t === 20) link.send('struck'); if (t === 100) link.send('match'); }
  resume(); await flush();
  expect(room.send.mock.calls.map(([t]) => t)).toEqual(['start', 'struck', 'match', pose(199)]);
  expect(link.wait).toBe(.06); leave(); expect(room.leave).toHaveBeenCalledTimes(1);
});

it('iki oturum, yerel hakem, kopma ve anahtarla aynı koltuğa dönüş', async () => {
  const host = new FakeRoom('host'), guest = new FakeRoom('guest'), back = new FakeRoom('back');
  join.mockReturnValueOnce(host).mockReturnValueOnce(guest).mockReturnValueOnce(back);
  let now = 100;
  const make = () => {
    const s = new Session({ server: '', peers: async () => peers, clock: () => now, rng: createRng(8),
      dial() { throw Error('socket'); }, async rival() { throw Error('robot'); } });
    s.client.events = s.heard; return s;
  };
  const a = make(), b = make();
  const step = async (seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) {
      now += .05;
      for (const s of [a, b]) { s.step(.05); s.client.update(now, .05); }
      await flush();
    }
  };
  a.open('Ada'); await flush(); b.enter(a.client.code, 'Deniz'); await flush();
  host.pair(guest); await step(.5);
  expect(a.client.rival?.name).toBe('Deniz'); expect(b.client.seat).toBe(1);
  const key = b.client.key;
  for (const s of [a, b]) s.wear(s.client.gear, true);
  await step(4); expect(b.client.view.phase).toBe('fight');
  host.exit({ peerId: guest.id }); guest.exit({ peerId: host.id });
  await step(1.5); expect(b.broken).toBe(true); expect(a.client.view.phase).toBe('pause');
  host.pair(back); await step(.5);
  expect(a.restored && b.restored).toBe(true); expect(b.client.key).toBe(key);
  expect([a.client.view.phase, b.client.view.phase]).toEqual(['count', 'count']);
  b.leave(); a.leave();
});

it('yıldız: ev sahibi üç konuk alır, konuk yalnız onu dinler; her koltuğun son konumu ayrı birikir', async () => {
  const home = new FakeRoom('ev'), seat = new FakeRoom('b'), table = { app: 'x', channel: 'y', most: 4 };
  join.mockReturnValueOnce(home).mockReturnValueOnce(seat);
  const guests = vi.fn(), hosts = vi.fn(), failed = vi.fn();
  const leave = peers.connect('ABCDE', guests, failed, { ...table, star: 'host' }); const out = peers.connect('ABCDE', hosts, failed, { ...table, star: 'guest' }); await flush();
  for (const id of ['b', 'c', 'd', 'e']) home.enter({ peerId: id }); expect(guests).toHaveBeenCalledTimes(3);
  seat.enter({ peerId: 'c' }); seat.message('{"k":"pose"}', { peerId: 'c' }); expect(hosts).not.toHaveBeenCalled();
  seat.message('ev', { peerId: 'ev' }); expect(hosts).toHaveBeenCalledTimes(1);
  await flush(); home.send.mockClear();
  const link = guests.mock.calls[0]![0] as peers.PeerLink, pose = (s: number, t: number) => `{"k":"pose","seat":${s},"t":${t}}`;
  let resume!: () => void; home.send.mockImplementationOnce(() => new Promise<void>(r => { resume = r; }));
  link.send('start'); for (let t = 0; t < 9; t++) for (const s of [1, 2]) link.send(pose(s, t)); link.send('{"k":"guard","t":1}'); link.send('{"k":"guard","t":2}');
  vi.useFakeTimers(); link.send('veda'); leave(); expect(home.leave).not.toHaveBeenCalled(); resume(); await flush();
  expect(home.send.mock.calls.map(([t]) => t)).toEqual(['start', pose(1, 8), pose(2, 8), '{"k":"guard","t":2}', 'veda']);
  vi.runAllTimers(); expect(home.leave).toHaveBeenCalledTimes(1); out(); expect(seat.leave).toHaveBeenCalledTimes(1); vi.useRealTimers();
});
