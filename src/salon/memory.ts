/** Aynı sayfada bütün salon: gerçek kurallar, bellekten hatlar, elle yürüyen saat. Deney sahnesi ve sınamalar kullanır. */
import { Hall } from './hall';
import { PING, PONG } from './protocol';
import type { Socket } from './client';

export class MemoryHall {
  /** Kapalıyken yeni hat açılmaz. */ up = true;
  readonly hall: Hall;
  private lines = 0;
  private readonly sockets = new Map<string, Socket>();
  private later: (() => void)[] = [];

  /** `clock` saniye, `random` 0..1. */
  constructor(clock: () => number, random: () => number) { this.hall = new Hall(() => clock() * 1000, random); }

  readonly dial = (): Socket => {
    const id = `l${++this.lines}`;
    const socket: Socket = {
      onopen: null, onclose: null, onerror: null, onmessage: null,
      send: (text) => { this.later.push(() => { if (!this.sockets.has(id)) return; if (text === PING) socket.onmessage?.({ data: PONG }); else this.hall.message(id, text); }); },
      close: () => { if (this.sockets.delete(id)) this.later.push(() => this.hall.close(id)); },
    };
    this.later.push(() => { if (!this.up) { socket.onclose?.(); return; } this.sockets.set(id, socket); this.hall.open(id, id); socket.onopen?.(); });
    return socket;
  };
  /** Bekleyen sözleri iletir; söz sözü doğurabilir. */
  step(): void {
    for (let work = this.later; work.length; work = this.later) { this.later = []; for (const act of work) { act(); this.deliver(); } }
    this.hall.tick(); this.deliver();
  }
  cut(): void { for (const [id, socket] of [...this.sockets]) { this.sockets.delete(id); this.hall.close(id); socket.onclose?.(); } }
  private deliver(): void { for (const o of this.hall.drain()) if ('msg' in o) this.sockets.get(o.to)?.onmessage?.({ data: JSON.stringify(o.msg) }); }
}
