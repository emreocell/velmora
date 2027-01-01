import { describe, expect, it } from 'vitest';
import { createRng } from '../core/rng';
import { Host } from './host';
import { MemoryWire } from '../net/memory';
import { PeerLink } from '../net/queue';
import { DuelClient } from './client';
import { MOST_WATCHERS, type Cast, type ClientMsg } from './protocol';
import type { Seat } from './rules';
import { Trial } from './wire.testkit';

/** Odaya yalnız izlemeye giren bir istemci. */
function watcher(t: Trial, name = 'izleyen'): DuelClient {
  const c = new DuelClient(), wire = new MemoryWire(() => 0); wire.now = t.now; while (t.wires.length < 2) t.wires.push(new MemoryWire(() => 0)); t.wires.push(wire);
  wire.b.listen(t.hub.accept((s) => wire.b.send(s), () => undefined));
  c.watching = true; c.join(wire.a, t.clients[0].code, name, t.now); return c;
}
const run = (t: Trial, seconds: number, more: readonly DuelClient[] = [], each?: () => void): void => { for (let k = 0; k < Math.round(seconds / 0.05); k++) { t.step(0.05); for (const c of more) c.update(t.now, 0.05); each?.(); } };

describe('maç izleme', () => {
  it('iki oyuncuyu da görür: ad, silah, yol, büyü ve can', () => {
    const t = new Trial(3); t.start(); const seen: [Cast, Seat | undefined][] = [], w = watcher(t); w.events = { cast: (c, seat) => seen.push([c, seat]) };
    run(t, 0.5, [w], () => t.place());
    expect(w.inRoom).toBe(true); expect(w.view.phase).toBe('fight'); expect(w.first?.name).toBe('0'); expect(w.rival?.name).toBe('1');
    expect(w.own.latest?.p).toEqual([0, 0, 4]); expect(w.track.latest?.p).toEqual([0, 0, -4]); expect([...w.arms]).toEqual([...t.clients[0].arms]);
    const a = t.cast(0, 'staff-fire'); run(t, 0.2, [w], () => t.place()); const b = t.cast(1, 'staff-frost'); run(t, 0.2, [w], () => t.place());
    expect(seen.map(([c, seat]) => [c.n, c.id, seat])).toEqual([[a, 'staff-fire', 0], [b, 'staff-frost', 1]]);
    run(t, 1, [w], () => t.place()); t.clients[0].claim(a, 1); run(t, 1, [w], () => t.place());
    expect(w.view.hp[1]).toBeLessThan(w.view.hp[0]); expect(w.view.hp).toEqual(t.clients[0].view.hp);
    t.clients[1].swap('bow'); run(t, 0.3, [w]); expect(w.arms[1]).toBe(t.clients[0].arms[1]);
  });
  it('hiçbir şeyi değiştiremez: istemci yollamaz, yollayan olursa hakem işlemez', () => {
    const t = new Trial(4); t.start(); const w = watcher(t); run(t, 0.3, [w]); const before = JSON.stringify(t.clients.map((c) => c.view));
    w.wear({ ...w.gear, weapon: 'bow' }, true); w.again(); w.propose({ ...w.terms, rounds: 1 } as typeof w.terms); w.swap('sword'); w.claim(1, 1); w.pose({ p: [1, 1, 1], v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 });
    // Değiştirilmiş bir istemci: süzgeci atlar.
    w.watching = false; const raw = (m: ClientMsg): void => (w as unknown as { send(m: ClientMsg): void }).send(m);
    raw({ k: 'claim', n: 1, share: 1, t: w.server }); raw({ k: 'pose', t: w.server, p: [1, 1, 1], v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 }); raw({ k: 'gear', gear: w.gear, ready: true, rev: 1 }); raw({ k: 'again', rev: 1 }); raw({ k: 'terms', terms: w.terms });
    run(t, 0.3, [w]); expect(JSON.stringify(t.clients.map((c) => c.view))).toBe(before); expect(t.clients[0].track.latest?.p).not.toEqual([1, 1, 1]);
  });
  it('koltuk tutmaz: rakip izleyenlerden sonra da oturur; izleyen çıkınca maç sürer', () => {
    const t = new Trial(5); t.seat(0); t.step(0.1); const crowd = Array.from({ length: MOST_WATCHERS }, (_, i) => watcher(t, `w${i}`)); run(t, 0.3, crowd);
    expect(crowd.every((c) => c.inRoom && c.rival === null && c.first?.name === '0')).toBe(true); expect(t.clients[0].rival).toBeNull();
    let why = ''; const late = watcher(t, 'fazla'); late.events = { no: (x) => { why = x; } }; run(t, 0.3, [late]); expect(why).toBe('full');
    t.seat(1); run(t, 0.5, crowd); expect(t.clients[1].seat).toBe(1); expect(crowd[0]!.rival?.name).toBe('1');
    for (const c of t.clients) c.wear(c.gear, true); run(t, 0.5, crowd); expect(crowd[0]!.view.phase).toBe('count');
    for (const c of crowd) c.leave(); run(t, 0.5); expect(t.clients[0].view.phase).not.toBe('pause'); expect(t.clients[0].rival?.present).toBe(true);
    const back = watcher(t); run(t, 0.3, [back]); expect(back.inRoom).toBe(true);
  });
  it('olmayan oda izlenmez, izlemek oda açmaz', () => {
    const t = new Trial(6); let why = ''; const w = watcher(t); w.events = { no: (x) => { why = x; } }; run(t, 0.3, [w]); expect(why).toBe('missing'); expect(t.hub.size.rooms).toBe(0);
  });
  it('söz odadaki herkese gider, izleyenin sözü de', () => {
    const t = new Trial(7); t.start(); const w = watcher(t); run(t, 0.3, [w]); expect(w.say('bravo')).toBe(true); run(t, 0.3, [w]);
    expect(t.clients[0].talk.lines.at(-1)).toMatchObject({ name: 'izleyen', text: 'bravo' });
  });
  it('izleyenin yavaş hattı ev sahibinin vuruşunu bekletmez, rakibinki bekletir', () => {
    let now = 10; const host = new Host(createRng(1), () => now, MOST_WATCHERS), me = new DuelClient(), step = (): void => { for (let k = 0; k < 6; k++) { now += 0.05; host.step(); me.update(now, 0.05); } };
    me.join(host.local.a, '', 'ev', now); step();
    const guest = (watching: boolean, wait: number): void => {
      const c = new DuelClient(); c.watching = watching; let end: (text: string) => void = () => {};
      const link = new PeerLink(watching ? 'w' : 'r', { send: async (text) => end(text), ping: () => new Promise(() => {}) }); link.wait = wait; host.accept(link, me.code);
      c.join({ open: true, send: (text) => link.receive(text), close() {}, listen: (on) => { end = on.message; } }, me.code, 'x', now); step();
    };
    const wait = (): number => (host as unknown as { wait: number }).wait;
    guest(true, 0.06); expect(wait()).toBe(0); guest(false, 0.03); expect(wait()).toBe(0.03); expect(me.rival?.present).toBe(true);
  });
});
