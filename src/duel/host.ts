import type { Rng } from '../contracts';
import { MemoryWire } from '../net/memory';
import type { PeerLink } from '../net/peer';
import { Hub } from './hub';

/** Hakem, ev sahibinin sekmesinde gerçek saatle çalışır. */
export class Host {
  readonly local: MemoryWire;
  private readonly hub: Hub;
  private remote?: PeerLink;

  constructor(rng: Rng, private readonly clock: () => number) {
    this.local = new MemoryWire(() => 0);
    this.hub = new Hub(() => rng.next(), clock);
    const { b } = this.local;
    b.listen(this.hub.accept(text => b.send(text), () => b.close(), () => this.remote?.wait ?? 0));
  }
  accept(link: PeerLink, code: string): void {
    this.remote?.close();
    this.remote = link;
    link.listen(this.hub.accept(text => link.send(text), () => link.close(), undefined, code));
  }
  step(): void {
    const now = this.clock();
    this.local.advance(now);
    this.hub.tick();
    this.local.advance(now);
  }
}
