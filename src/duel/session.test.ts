import { describe, expect, it } from 'vitest';
import { stubCanvas } from '../combat/testkit';
import { STEP } from '../core/loop';
import { createRng } from '../core/rng';
import type { Link } from '../net/link';
import { MemoryWire } from '../net/memory';
import { HUB, Hub } from './hub';
import { openBlind } from './open';
import { DEFAULT_GEAR } from './protocol';
import { Session } from './session';

/** Gerçek kapı, bellekten hatlar; `down` iken sunucu yoktur. */
class World {
  now = 50; down = false;
  readonly rng = createRng(4);
  readonly hub = new Hub(() => this.rng.next(), () => this.now);
  readonly wires: MemoryWire[] = [];
  readonly sessions: Session[] = [];
  dial = (): Link => {
    if (this.down) throw new Error('sunucu yok');
    const w = new MemoryWire(() => this.rng.next(), { delay: 0.03, jitter: 0, loss: 0 }); w.now = this.now; this.wires.push(w); w.b.listen(this.hub.accept((t) => w.b.send(t), () => undefined)); return w.a;
  };
  session(server = 'bellek'): Session {
    const s = new Session({ server, dial: this.dial, clock: () => this.now, rng: this.rng, rival: (client, clock) => openBlind({ client, clock }) }); s.client.events = s.heard; this.sessions.push(s); return s;
  }
  run(seconds: number): void { for (let k = 0; k < Math.round(seconds / STEP); k++) { this.now += STEP; for (const w of this.wires) w.advance(this.now); this.hub.tick(); for (const s of this.sessions) { s.step(STEP); s.client.update(s.now(), STEP); } } }
}

describe('düello oturumu', () => {
  it('ilk kurulumda davete girer, hazır sözünü iki saha da bitince iletir', () => {
    const w = new World(), a = w.session(), b = w.session();
    a.client.building(true); b.client.building(true);
    a.open('Ada'); w.run(0.3); b.enter(a.client.code, 'Deniz'); w.run(0.3);
    a.wear(DEFAULT_GEAR, true); b.wear(DEFAULT_GEAR, true); w.run(0.3);
    expect(a.client.rival?.ready).toBe(false);
    a.client.building(false); w.run(0.3);
    expect(b.client.rival?.ready).toBe(true);
    expect(b.client.view.phase).toBe('lobby');
    b.client.building(false); w.run(0.3);
    expect(a.client.view.phase).toBe('count');
  });
  it('oda açar, arkadaşı koda girer, ayrılan odayı unutur', () => {
    const w = new World(), a = w.session(), b = w.session(); a.open('Ada'); expect(a.waiting).toBe(true); w.run(0.3); expect([a.waiting, a.client.inRoom]).toEqual([false, true]);
    b.enter(a.client.code, 'Deniz'); w.run(0.3); expect([a.client.rival?.name, b.client.rival?.name]).toEqual(['Deniz', 'Ada']);
    b.wear({ ...DEFAULT_GEAR, weapon: 'bow' }, true); w.run(0.2); expect(a.client.rival).toMatchObject({ ready: true, gear: { weapon: 'bow' } });
    b.leave(); expect([b.client.code, b.client.rival, b.client.view.phase]).toEqual(['', null, 'lobby']); w.run(0.3); expect(a.client.rival?.present).toBe(false);
  });
  it('olmayan kodu ve susan sunucuyu söyler; adres yoksa hiç bağlanmaz', () => {
    const w = new World(), a = w.session(), off = w.session(''); a.enter('ABCDE', 'Ada'); w.run(0.3); expect([a.trouble, a.waiting]).toEqual(['missing', false]);
    w.down = true; a.open('Ada'); expect(a.trouble).toBe('silent'); const wires = w.wires.length; off.open('Ada'); w.run(0.2); expect([off.online, off.waiting, w.wires.length]).toEqual([false, false, wires]);
  });
  it('kopan hat kendi koltuğuna döner; dönemezse söyler', () => {
    const w = new World(), a = w.session(); a.open('Ada'); w.run(0.3); const { code, key } = a.client;
    w.wires[0]!.a.close(); w.run(0.2); expect(a.broken).toBe(true); w.run(2); expect([a.broken, a.client.inRoom, a.client.code]).toEqual([false, true, code]); expect(key).not.toBe('');
    w.down = true; w.wires.at(-1)!.a.close(); w.run(HUB.empty / 2); expect([a.broken, a.trouble, a.client.code]).toEqual([false, 'silent', '']);
  });
  it('robot odaya oturur, hazır olur ve maç başlar', async () => {
    stubCanvas(); const w = new World(), a = w.session(''); await a.spar('Ada'); w.run(3); expect(a.client.rival).toMatchObject({ ready: true, present: true });
    a.wear(DEFAULT_GEAR, true); w.run(1); expect(a.client.view.phase).toBe('count'); a.leave(); expect(a.practice).toBe(false);
  }, 30_000);
});
