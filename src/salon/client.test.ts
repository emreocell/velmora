import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SalonClient, type Socket } from './client';
import { Hall } from './hall';
import { seeded, TERMS } from './hall.testkit';
import { PING, PONG } from './protocol';

/** Bellekte salon: gerçek `Hall`, sahte soket. */
class Net {
  up = true;
  /** Hat açık görünür ama hiçbir şey geçmez. */ mute = false;
  sent: string[] = [];
  private lines = 0;
  private readonly sockets = new Map<string, Socket>();
  readonly hall = new Hall(Date.now, seeded(3));
  readonly dial = (): Socket => {
    const id = `l${++this.lines}`;
    const socket: Socket = {
      onopen: null, onclose: null, onerror: null, onmessage: null,
      send: (text) => queueMicrotask(() => {
        if (this.mute || !this.sockets.has(id)) return;
        this.sent.push(text);
        if (text === PING) socket.onmessage?.({ data: PONG }); else { this.hall.message(id, text); this.flush(); }
      }),
      close: () => { if (this.sockets.delete(id)) { this.hall.close(id); this.flush(); } },
    };
    queueMicrotask(() => {
      if (!this.up) { socket.onclose?.(); return; }
      this.sockets.set(id, socket); this.hall.open(id, id); socket.onopen?.();
    });
    return socket;
  };
  cut(): void { for (const [id, socket] of [...this.sockets]) { this.sockets.delete(id); this.hall.close(id); socket.onclose?.(); } this.flush(); }
  flush(): void {
    for (const o of this.hall.drain()) if ('msg' in o) this.sockets.get(o.to)?.onmessage?.({ data: JSON.stringify(o.msg) });
  }
  async pass(ms: number): Promise<void> {
    for (let t = 0; t <= ms; t += 500) { await vi.advanceTimersByTimeAsync(t ? 500 : 0); this.hall.tick(); this.flush(); await vi.advanceTimersByTimeAsync(0); }
  }
}
const make = (net: Net, name: string): SalonClient => { const c = new SalonClient({ name, url: 'ws://x', dial: net.dial }); c.connect(); return c; };

beforeEach(() => { vi.useFakeTimers({ now: 1_000_000 }); });
afterEach(() => { vi.useRealTimers(); });

it('servis yoksa kapalı kalır, artan aralıkla dener, gelince bağlanır', async () => {
  const net = new Net(); net.up = false; const dial = vi.fn(net.dial);
  const c = new SalonClient({ name: 'a', url: 'ws://x', dial }); c.connect();
  await net.pass(20_000);
  expect(c.view.status).toBe('off'); expect(dial.mock.calls.length).toBe(5);
  await expect(c.join('r1')).rejects.toBe('off');
  net.up = true; await net.pass(30_000); expect(c.view.status).toBe('on');
  c.close(); await net.pass(60_000); expect(c.view.status).toBe('off'); expect(vi.getTimerCount()).toBe(0);
});

it('yoklama sürer; susan hat bırakılıp yeniden aranır', async () => {
  const net = new Net(), c = make(net, 'a');
  await net.pass(100_000); expect(net.sent.filter((t) => t === PING).length).toBe(2);
  net.mute = true; await net.pass(100_000); net.mute = false; await net.pass(60_000);
  expect(c.view.status).toBe('on'); expect(Object.keys(net.hall.state.guests)).toHaveLength(1);
});

it('ilan, liste, şifreyle katılma; kopunca ilan yeniden söylenir', async () => {
  const net = new Net(), a = make(net, 'a'), b = make(net, 'b'); await net.pass(1000);
  a.announce('ABCDE', TERMS, 'abc'); await net.pass(1000);
  expect(b.view.rooms).toMatchObject([{ name: 'a', locked: true }]); expect(a.view.listed).toBe(b.view.rooms[0]!.id);
  const wrong = expect(b.join(b.view.rooms[0]!.id, 'x')).rejects.toBe('password'); await net.pass(0); await wrong; expect(b.view.error).toEqual({ why: 'password' });
  const right = expect(b.join(b.view.rooms[0]!.id, 'abc')).resolves.toBe('ABCDE'); await net.pass(0); await right;
  net.cut(); expect(a.view.status).toBe('off'); await net.pass(3000);
  expect(b.view.rooms).toMatchObject([{ name: 'a' }]);
  a.retract(); await net.pass(1000); expect(b.view.rooms).toEqual([]);
});

it('rakip bul: sırada kopan sıraya döner, eşleşince kod konuğa gider', async () => {
  const net = new Net(), a = make(net, 'a'); await net.pass(1000);
  a.find(); await net.pass(0); net.cut(); expect(a.view.find).toBe('waiting'); await net.pass(3000);
  expect(net.hall.state.queue).toHaveLength(1);
  const b = make(net, 'b'); await net.pass(0); b.find(); await net.pass(0);
  expect(a.view.find).toEqual({ side: 'host', foe: 'b' }); a.hosted('FGHJK'); await net.pass(0);
  expect(b.view.find).toEqual({ side: 'guest', foe: 'a', code: 'FGHJK' }); b.arrived(); await net.pass(0);
  expect(net.hall.state.pairs).toEqual([]);
});

it('turnuva baştan sona; maç ortasında kopan yerine döner', async () => {
  const net = new Net(), all = ['ali', 'can', 'ece', 'efe'].map((n) => make(net, n)); await net.pass(1000);
  all[0]!.createCup(TERMS, 'open'); await net.pass(1000);
  const { id } = all[1]!.view.cups[0]!;
  for (const c of all.slice(1)) c.enterCup({ id }); await net.pass(0);
  for (const c of all) c.ready(true); await net.pass(0);
  const round = async (cut: boolean): Promise<void> => {
    for (const c of all) if (c.view.match!.side === 0) c.hosted('ABCDE');
    await net.pass(0);
    for (const c of all) expect(c.view.match!.code).toBe('ABCDE');
    if (cut) { net.cut(); await net.pass(3000); for (const c of all) expect(c.view.match!.code).toBe('ABCDE'); }
    const playing = all.map((c) => ({ c, host: c.view.match!.side === 0, game: c.view.match!.game }));
    for (const p of playing) if (p.host) p.c.score([1, 0], [90, 40]);
    await net.pass(0);
    expect(Object.keys(all[0]!.view.scores).length).toBeGreaterThan(0);
    for (const p of playing) p.c.result(p.host);
    await net.pass(0);
  };
  await round(true); expect(all[0]!.view.cup!.phase).toBe('final'); await round(false);
  for (const c of all) { expect(c.view.cup!.phase).toBe('done'); expect(c.view.cup!.ranking).toHaveLength(4); expect(c.view.match).toBeNull(); }
  expect(net.hall.state.cups).toEqual({});
  all[0]!.quitCup(); expect(all[0]!.view.cup).toBeNull();
});
