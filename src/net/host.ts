import { MemoryWire } from './memory';
import type { Gate } from './hub';
import type { PeerLink } from './queue';

/** Hakem, ev sahibinin sekmesinde gerçek saatle çalışır; ev sahibi ona bellekten, konuklar kendi hatlarından konuşur. */
export class Host<M extends { k: string }> {
  readonly local = new MemoryWire(() => 0);
  private readonly links: PeerLink[] = [];

  /** `guests`: aynı anda en çok konuk; fazlası gelince en eski hat kapanır. */
  constructor(private readonly hub: Gate<M>, private readonly clock: () => number, private readonly guests = 1) {
    const { b } = this.local;
    b.listen(this.hub.accept(text => b.send(text), () => b.close(), () => this.links.reduce((most, l) => Math.max(most, l.wait), 0)));
  }
  accept(link: PeerLink, code: string): void {
    for (let i = this.links.length; i--;) if (!this.links[i]!.open) this.links.splice(i, 1);
    while (this.links.length >= this.guests) this.links.shift()!.close();
    this.links.push(link);
    link.listen(this.hub.accept(text => link.send(text), () => link.close(), undefined, code));
  }
  step(): void {
    const now = this.clock();
    this.local.advance(now);
    this.hub.tick();
    this.local.advance(now);
  }
}
