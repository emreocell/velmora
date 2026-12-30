/** Sınama: ev sahibi, konuklar ve sahte bekçi tek saatte, bellek hatlarında yürür. */
import type { Rng } from '../contracts';
import { createRng } from '../core/rng';
import { Host } from '../net/host';
import { Gate } from '../net/hub';
import { MemoryWire, type Weather } from '../net/memory';
import type { PeerLink } from '../net/queue';
import { heftOf } from './balance';
import { CoopClient, type CoopEvents } from './client';
import type { Act, Blow, ClientMsg, Guard, Kind, Seat } from './protocol';
import { house, type Deed, type Warden } from './room';

export const STEP = 1 / 60;
/** Emrin hattı: 80 ms, 20 ms oynama, %2 kayıp. */
export const ROUGH: Weather = { delay: 0.08, jitter: 0.02, loss: 0.02 };

/** Canı ve sırayla başlattığı hamleleri olan bekçi. */
export class Stub implements Warden {
  readonly maxHp = 1000;
  hp = 1000;
  party = 0;
  kind: Kind | null = null;
  readonly acts: Act[] = [];
  private readonly fresh: Deed[] = [];
  constructor(private readonly clock: () => number) {}
  get beaten(): boolean { return this.hp === 0; }
  summon(kind: Kind): void { this.kind = kind; this.hp = this.maxHp; }
  rally(n: number): void { this.party = n; }
  take(_: Seat, b: Blow): number { const was = this.hp; this.hp = Math.max(0, was - b.a / heftOf(this.party)); return was - this.hp; }
  state(): Guard { return { t: this.clock(), p: [1, 2, 3], yaw: 0.5, v: [0, 0], g: [4, 5, 6], clip: 'idle', e: 0, hp: this.hp, poise: 0, phase: 0, crown: false, parts: [], who: 0, mate: -1 }; }
  strike(clip: string): void { const act: Act = { ...this.state(), clip, clock: this.acts.length, turns: 0 }; this.acts.push(act); this.fresh.push({ k: 'act', ...act }); }
  deeds(): readonly Deed[] { return this.fresh.splice(0); }
}

export class Party {
  now = 100;
  readonly random: Rng = createRng(11);
  readonly warden = new Stub(() => this.now);
  readonly host: Host<ClientMsg>;
  readonly clients: CoopClient[] = [];
  readonly at: [number, number, number][] = [[0, 0, 0], [2, 0, 0], [0, 0, 2], [2, 0, 2]];
  readonly hp = [1, 1, 1, 1];
  readonly heard: { acts: Act[]; guards: Guard[] }[] = [];
  readonly wires: (MemoryWire | null)[] = [];

  constructor(readonly weather: Weather = ROUGH) {
    this.host = new Host(new Gate(() => this.random.next(), () => this.now, house(this.warden)), () => this.now, 3);
    this.host.local.now = this.now; this.sit('Ada', {}, this.host.local);
  }
  private sit(name: string, events: CoopEvents, own?: MemoryWire): CoopClient {
    const c = new CoopClient(), heard = { acts: [] as Act[], guards: [] as Guard[] }; this.clients.push(c); this.heard.push(heard);
    c.events = { ...events, act: (a) => heard.acts.push(a), guard: (g) => heard.guards.push(g) };
    this.wires.push(null); if (own) c.join(own.a, '', name, this.now); else this.dial(this.clients.length - 1, name); return c;
  }
  /** Konuğu yeni hatla bağlar; eskisi kopmuş olabilir. */
  dial(i: number, name = this.clients[i]!.name): void {
    const w = new MemoryWire(() => this.random.next(), this.weather); w.now = this.now; this.wires[i] = w;
    this.host.accept(w.b as unknown as PeerLink, this.clients[0]!.code); this.clients[i]!.join(w.a, this.clients[0]!.code, name, this.now);
  }
  guest(name: string, events: CoopEvents = {}): CoopClient { return this.sit(name, events); }
  run(seconds: number, each?: () => void): void {
    for (let k = 0; k < Math.round(seconds / STEP); k++) {
      this.now += STEP; this.host.step(); for (const w of this.wires) w?.advance(this.now);
      this.clients.forEach((c, i) => { c.update(this.now, STEP); if (c.due) c.pose({ p: this.at[i]!, v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0, hp: this.hp[i]!, w: 1 }); });
      each?.();
    }
  }
  /** `n` kişiyle sayımın sonuna. */
  open(n: number, events: CoopEvents[] = []): CoopClient[] {
    this.run(0.3); for (let i = 1; i < n; i++) this.guest(`Dost${i}`, events[i]); if (events[0]) Object.assign(this.clients[0]!.events, events[0]); this.run(1);
    for (const c of this.clients) { c.loaded(c.kind); c.wear(c.gear, true); } this.run(6.2); return this.clients;
  }
}
export const blow = (a: number, e: Blow['e'] = null, w: Blow['w'] = 'staff'): Blow => ({ a, e, w, s: 0.2, p: [0, 1, 0], d: [0, 0, 1] });
