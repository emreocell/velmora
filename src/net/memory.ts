/**
 * Sınama ve tek kişilik deneme için bellek içi hat. Kendi saatiyle yürür: `advance` çağrılmadıkça hiçbir ileti varmaz.
 * WebSocket gibi davranır: kaybolan paket yeniden yollanır, arkasındakiler onu bekler; sıra hiç bozulmaz.
 */
import type { Link } from './link';

export interface Weather {
  /** Tek yön gecikme ve oynama, sn. */ delay: number; jitter: number;
  /** Paketin yolda düşme payı, 0..1. */ loss: number;
}
export const CALM: Weather = { delay: 0, jitter: 0, loss: 0 };
/** Kayıp paketin yeniden yollanma beklemesi: en az bu kadar, yoksa gidiş dönüşün katı (sn). */
const RESEND = { least: 0.2, trips: 1.5 };

type Listener = Parameters<Link['listen']>[0];
interface Parcel { text: string; at: number }

class End implements Link {
  open = true;
  peer!: End;
  readonly inbox: Parcel[] = [];
  private last = 0;
  private listener: Listener | null = null;
  readonly wire: MemoryWire;
  constructor(wire: MemoryWire) { this.wire = wire; }

  listen(on: Listener): void { this.listener = on; }
  send(text: string): void {
    if (!this.open) return;
    const { peer, wire } = this; peer.last = Math.max(peer.last, wire.arrival()); peer.inbox.push({ text, at: peer.last });
  }
  close(): void { for (const end of [this, this.peer]) if (end.open) { end.open = false; end.inbox.length = 0; end.listener?.close(); } }
  deliver(now: number): void { while (this.open && this.inbox.length && this.inbox[0]!.at <= now) this.listener?.message(this.inbox.shift()!.text); }
}

export class MemoryWire {
  readonly a: End;
  readonly b: End;
  /** Yolda düşüp yeniden yollanan paket sayısı. */ lost = 0;
  sent = 0;
  now = 0;
  weather: Weather;
  private readonly random: () => number;

  constructor(random: () => number, weather: Weather = CALM) {
    this.random = random; this.weather = weather;
    this.a = new End(this); this.b = new End(this); this.a.peer = this.b; this.b.peer = this.a;
  }
  arrival(): number {
    const { delay, jitter, loss } = this.weather; let at = this.now + delay + jitter * this.random(); this.sent++;
    while (this.random() < loss) { this.lost++; at += Math.max(RESEND.least, delay * 2 * RESEND.trips); }
    return at;
  }
  advance(now: number): void { this.now = now; this.a.deliver(now); this.b.deliver(now); }
}
