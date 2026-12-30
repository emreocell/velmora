/** Oda kaydı ve kapıdaki denetim: kod, sürüm, boyut, biçim, hız, sayı ve ömür. Kim olduğunu, nereden geldiğini bilmez ve yazmaz. */
import { CODE_LENGTH, LETTERS, VERSION, parseClient, type ClientMsg, type Refusal, type ServerMsg } from './protocol';
import { Room } from './room';
import type { Seat } from './rules';

export const HUB = {
  rooms: 200, guests: 480,
  /** Saniyede ileti ve bir anda gelebilecek en çok; kayıptan sonra yığılan dürüst paketler sığar. */ perSecond: 90, burst: 160,
  /** Bu kadar bozuk iletiden sonra hat kapanır. */ faults: 4,
  /** Bağlanıp odaya girmeyen, sonra susan hattın ömrü, sn. */ knock: 10, silence: 12,
  /** Boş odanın ve en uzun odanın ömrü, sn. */ empty: 40, life: 2 * 3600,
} as const;

export interface Door { message(text: string): void; close(): void }
interface Guest { only?: string; line: number; seq: number; wait(): number; post(m: ServerMsg): void; shut(): void; room: Room | null; seat: Seat; tokens: number; at: number; faults: number; heard: number; gone: boolean }

export class Hub {
  private lines = 0;
  private readonly rooms = new Map<string, { room: Room; born: number }>();
  private readonly guests = new Set<Guest>();
  private readonly random: () => number;
  private readonly clock: () => number;
  /** `random` 0..1, `clock` saniye. */
  constructor(random: () => number, clock: () => number) { this.random = random; this.clock = clock; }

  get size(): { rooms: number; guests: number } { return { rooms: this.rooms.size, guests: this.guests.size }; }

  accept(send: (text: string) => void, shut: () => void, wait = () => 0, only?: string): Door {
    const now = this.clock();
    const line = ++this.lines;
    let seq = 0;
    const guest: Guest = { only, line, seq: 0, wait, post: (m) => {
      if (!guest.gone) send(JSON.stringify(guest.room && m.k !== 'no' ? { ...m, line, seq: ++seq, epoch: guest.room.epoch } : m));
    }, shut, room: null, seat: 0, tokens: HUB.burst, at: now, faults: 0, heard: now, gone: false };
    if (this.guests.size >= HUB.guests) this.refuse(guest, 'busy'); else this.guests.add(guest);
    return { message: (text) => { if (!guest.gone) this.hear(guest, text); }, close: () => this.drop(guest) };
  }

  tick(): void {
    const now = this.clock();
    for (const g of this.guests) if (now - g.heard > (g.room ? HUB.silence : HUB.knock)) this.refuse(g, 'closed');
    for (const [code, { room, born }] of this.rooms) {
      room.tick(now);
      const old = now - born > HUB.life; if (!old && !(room.empty && now - room.touchedAt > HUB.empty)) continue;
      for (const g of this.guests) if (g.room === room) this.refuse(g, 'closed');
      this.rooms.delete(code);
    }
  }

  private hear(g: Guest, text: string): void {
    const now = this.clock(); g.heard = now;
    g.tokens = Math.min(HUB.burst, g.tokens + (now - g.at) * HUB.perSecond); g.at = now;
    if (--g.tokens < 0) { this.refuse(g, 'rate'); return; }
    const m = parseClient(text); if (!m) { if (++g.faults >= HUB.faults) this.refuse(g, 'format'); return; }
    if (m.k === 'join') { this.seat(g, m, now); return; }
    if (!g.room || g.line !== m.line || m.seq === undefined || m.seq <= g.seq) return;
    if (m.k !== 'bye' && m.epoch !== g.room.epoch) return;
    g.seq = m.seq;
    if (m.k === 'bye') this.drop(g, true);
    else g.room.receive(g.seat, m, now, g.wait());
  }
  private seat(g: Guest, m: Extract<ClientMsg, { k: 'join' }>, now: number): void {
    if (g.room) return;
    if (m.v !== VERSION) { this.refuse(g, 'version'); return; }
    if (g.only && m.code !== g.only) { this.refuse(g, 'missing'); return; }
    let room = this.rooms.get(m.code)?.room;
    if (m.code && !room) { this.refuse(g, 'missing'); return; }
    if (!room) {
      if (this.rooms.size >= HUB.rooms) { this.refuse(g, 'busy'); return; }
      const code = this.code(); room = new Room(code, Math.floor(this.random() * 1e9), now, m.terms); this.rooms.set(code, { room, born: now });
    }
    g.room = room;
    const seat = room.join(m.name, m.key, this.word(16), g.post, now, g.only ? 1 : undefined);
    if (typeof seat === 'string') { g.room = null; this.refuse(g, seat); return; }
    // Aynı koltuğun eski hattı artık söz söyleyemez.
    for (const old of this.guests) if (old !== g && old.room === room && old.seat === seat) this.cut(old);
    g.seat = seat;
  }
  private refuse(g: Guest, why: Refusal): void { g.post({ k: 'no', why }); this.drop(g); g.shut(); }
  private cut(g: Guest): void { g.gone = true; g.room = null; this.guests.delete(g); g.shut(); }
  private drop(g: Guest, polite = false): void {
    if (g.gone) return; g.gone = true; this.guests.delete(g);
    g.room?.leave(g.seat, this.clock(), g.post, polite); g.room = null; if (polite) g.shut();
  }
  private code(): string { let c: string; do c = this.word(CODE_LENGTH); while (this.rooms.has(c)); return c; }
  private word(length: number): string { return Array.from({ length }, () => LETTERS[Math.floor(this.random() * LETTERS.length)]!).join(''); }
}
