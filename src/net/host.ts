import { MemoryWire } from './memory';
import type { Door, Gate } from './hub';
import type { PeerLink } from './queue';

/** Hakem, ev sahibinin sekmesinde gerçek saatle çalışır; ev sahibi ona bellekten, konuklar kendi hatlarından konuşur. */
export class Host<M extends { k: string }> {
  readonly local = new MemoryWire(() => 0);
  private readonly links: { link: PeerLink; door: Door }[] = [];

  /** `guests`: aynı anda en çok konuk; fazlası gelince en eski hat kapanır. */
  constructor(private readonly hub: Gate<M>, private readonly clock: () => number, private readonly guests = 1) {
    const { b } = this.local;
    b.listen(this.hub.accept(text => b.send(text), () => b.close(), () => this.wait));
  }
  /** Ev sahibinin vuruşu en yavaş oyuncuyu bekler; izleyenin hattı dövüşü geciktirmez. */
  private get wait(): number { let most = 0; for (const { link, door } of this.links) if (link.open && !door.watching) most = Math.max(most, link.wait); return most; }
  accept(link: PeerLink, code: string): void {
    for (let i = this.links.length; i--;) if (!this.links[i]!.link.open) this.links.splice(i, 1);
    while (this.links.length >= this.guests) this.links.shift()!.link.close();
    const door = this.hub.accept(text => link.send(text), () => link.close(), undefined, code);
    this.links.push({ link, door }); link.listen(door);
  }
  step(): void {
    const now = this.clock();
    this.local.advance(now);
    this.hub.tick();
    this.local.advance(now);
  }
}
