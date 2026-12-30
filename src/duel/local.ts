/** Aynı sayfada bütün oda: gerçek kapı ve gerçek istemciler, aralarında gecikmeli bellek hattı. Hiçbir sunucuya bağlanmaz. */
import type { Rng } from '../contracts';
import { createRng } from '../core/rng';
import { MemoryWire, type Weather } from '../net/memory';
import { DuelClient } from './client';
import { Hub } from './hub';

/** Saat sıfırdan başlamaz: sunucu saati istemcininkiyle aynı sanılmasın. */
const EPOCH = 100;

export class LocalRoom {
  now = EPOCH;
  readonly rng: Rng;
  readonly hub: Hub;
  readonly wires: MemoryWire[] = [];
  readonly clock = (): number => this.now;

  constructor(seed: number, private readonly weather: Weather) { this.rng = createRng(seed); const { rng } = this; this.hub = new Hub(() => rng.next(), this.clock); }

  /** Odanın kapısına yeni bir hat; oyuncunun ucu `a`dır. */
  dial(): MemoryWire {
    const noise = this.rng.fork(`hat-${this.wires.length}`), wire = new MemoryWire(() => noise.next(), this.weather); wire.now = this.now; this.wires.push(wire);
    wire.b.listen(this.hub.accept((t) => wire.b.send(t), () => wire.b.close())); return wire;
  }
  /** Yeni hatla odaya girer; boş kod yeni oda açar. */
  join(client: DuelClient, code: string, name: string): MemoryWire { const wire = this.dial(); client.join(wire.a, code, name, this.now); return wire; }
  /** Hatları ve odayı yürütür; istemciler kendi oyunlarının içinde yürür. */
  step(dt: number): void { this.now += dt; for (const w of this.wires) w.advance(this.now); this.hub.tick(); }
}
