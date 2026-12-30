import { createRng } from '../core/rng';
import { CALM, MemoryWire, type Weather } from '../net/memory';
import { DuelClient } from './client';
import { Hub } from './hub';
import type { Triple } from './protocol';
import { MATCH, SEATS, other, type Seat } from './rules';

const AT: [Triple, Triple] = [[0, 0, 4], [0, 0, -4]];
const STILL: Triple = [0, 0, 0];

/** İki gerçek istemci ve tek hakem. Grafik ve duvar saati yok. */
export class Trial {
  now = 100;
  readonly clients = [new DuelClient(), new DuelClient()] as const;
  readonly wires: MemoryWire[] = [];
  readonly hub: Hub;
  private readonly rng;
  beforeJoin?: (seat: Seat, wire: MemoryWire) => void;
  constructor(seed: number, private readonly wait = 0, private readonly at = AT) {
    this.rng = createRng(seed);
    this.hub = new Hub(this.rng.next, () => this.now);
  }
  seat(i: Seat, weather: Weather = CALM): MemoryWire {
    const wire = this.wires[i] = new MemoryWire(this.rng.next, weather);
    wire.now = this.now;
    wire.b.listen(this.hub.accept(t => wire.b.send(t), () => wire.b.close(), () => i ? 0 : this.wait));
    this.beforeJoin?.(i, wire);
    this.clients[i].join(wire.a, this.clients[0].code, String(i), this.now);
    return wire;
  }
  step(dt: number): void {
    this.now += dt;
    for (const c of this.clients) c.update(this.now, dt);
    for (const w of this.wires) w.advance(this.now);
    this.hub.tick();
    for (const w of this.wires) w.advance(this.now);
  }
  start(away: Weather = CALM): void {
    this.seat(0); this.step(.1); this.seat(1, away);
    for (let i = 0; i < 10; i++) this.step(.1);
    for (const c of this.clients) c.wear(c.gear, true);
    for (let i = 0; i < 5; i++) this.step(.1);
    this.step(MATCH.count);
    for (let i = 0; i < 4; i++) this.step(.1);
  }
  place(): void {
    for (const i of SEATS) this.clients[i].pose({ p: this.at[i], v: STILL, r: STILL, mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 });
  }
  cast(i: Seat, id: string): number {
    return this.clients[i].cast({ id, seed: 1, o: this.at[i], a: this.at[other(i)], d: [0, 0, i ? 1 : -1], pw: 1 });
  }
}
