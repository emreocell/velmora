/** Oda kaydı ve kapıdaki denetim: kod, sürüm, boyut, biçim, hız, sayı ve ömür. Kim olduğunu, nereden geldiğini bilmez ve yazmaz. */
import { CODE_LENGTH, LETTERS, type Stamp } from './check';

export const HUB = {
  rooms: 200, guests: 480,
  /** Saniyede ileti ve bir anda gelebilecek en çok; kayıptan sonra yığılan dürüst paketler sığar. */ perSecond: 90, burst: 160,
  /** Bu kadar bozuk iletiden sonra hat kapanır. */ faults: 4,
  /** Bağlanıp odaya girmeyen, sonra susan hattın ömrü, sn. */ knock: 10, silence: 12,
  /** Boş odanın ve en uzun odanın ömrü, sn. */ empty: 40, life: 2 * 3600,
} as const;

export type Refusal = 'version' | 'full' | 'missing' | 'busy' | 'format' | 'rate' | 'closed';
export const REFUSALS: readonly Refusal[] = ['version', 'full', 'missing', 'busy', 'format', 'rate', 'closed'];
export interface JoinMsg { k: 'join'; v: number; code: string; name: string; key: string }
/** Odanın sözü: damgayı kapı basar. */
export type Post = (m: { k: string }) => void;
export interface HouseRoom<M> {
  readonly epoch: number; readonly empty: boolean; readonly touchedAt: number;
  /** `required`: dışarıdan gelendir, ev sahibinin koltuğuna (0) oturamaz. */ join(name: string, key: string, fresh: string, post: Post, now: number, required?: 1): number | Refusal;
  receive(seat: number, m: M, now: number, wait: number): void;
  leave(seat: number, now: number, post: Post, polite: boolean): void;
  tick(now: number): void;
}
/** Bir oyunun kapıya söylediği: sürümü, iletilerinin denetimi ve yeni odası. */
export interface House<M extends { k: string }> { version: number; parse(text: string): (M & Partial<Stamp>) | null; open(code: string, seed: number, now: number, m: M): HouseRoom<M> }

export interface Door { message(text: string): void; close(): void }
interface Guest<M> { only?: string; line: number; seq: number; wait(): number; post: Post; shut(): void; room: HouseRoom<M> | null; seat: number; tokens: number; at: number; faults: number; heard: number; gone: boolean }

export class Gate<M extends { k: string }> {
  private lines = 0;
  private readonly rooms = new Map<string, { room: HouseRoom<M>; born: number }>();
  private readonly guests = new Set<Guest<M>>();
  private readonly random: () => number;
  private readonly clock: () => number;
  private readonly house: House<M>;
  /** `random` 0..1, `clock` saniye. */
  constructor(random: () => number, clock: () => number, house: House<M>) { this.random = random; this.clock = clock; this.house = house; }

  get size(): { rooms: number; guests: number } { return { rooms: this.rooms.size, guests: this.guests.size }; }

  accept(send: (text: string) => void, shut: () => void, wait = () => 0, only?: string): Door {
    const now = this.clock();
    const line = ++this.lines;
    let seq = 0;
    const guest: Guest<M> = { only, line, seq: 0, wait, post: (m) => {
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

  private hear(g: Guest<M>, text: string): void {
    const now = this.clock(); g.heard = now;
    g.tokens = Math.min(HUB.burst, g.tokens + (now - g.at) * HUB.perSecond); g.at = now;
    if (--g.tokens < 0) { this.refuse(g, 'rate'); return; }
    const m = this.house.parse(text); if (!m) { if (++g.faults >= HUB.faults) this.refuse(g, 'format'); return; }
    if (m.k === 'join') { this.seat(g, m, now); return; }
    if (!g.room || g.line !== m.line || m.seq === undefined || m.seq <= g.seq) return;
    if (m.k !== 'bye' && m.epoch !== g.room.epoch) return;
    g.seq = m.seq;
    if (m.k === 'bye') this.drop(g, true);
    else g.room.receive(g.seat, m, now, g.wait());
  }
  private seat(g: Guest<M>, m: M, now: number): void {
    if (g.room) return;
    const { v, code: asked, name, key } = m as unknown as JoinMsg;
    if (v !== this.house.version) { this.refuse(g, 'version'); return; }
    if (g.only && asked !== g.only) { this.refuse(g, 'missing'); return; }
    let room = this.rooms.get(asked)?.room;
    if (asked && !room) { this.refuse(g, 'missing'); return; }
    if (!room) {
      if (this.rooms.size >= HUB.rooms) { this.refuse(g, 'busy'); return; }
      const code = this.code(); room = this.house.open(code, Math.floor(this.random() * 1e9), now, m); this.rooms.set(code, { room, born: now });
    }
    g.room = room;
    const seat = room.join(name, key, this.word(16), g.post, now, g.only ? 1 : undefined);
    if (typeof seat === 'string') { g.room = null; this.refuse(g, seat); return; }
    // Aynı koltuğun eski hattı artık söz söyleyemez.
    for (const old of this.guests) if (old !== g && old.room === room && old.seat === seat) this.cut(old);
    g.seat = seat;
  }
  private refuse(g: Guest<M>, why: Refusal): void { g.post({ k: 'no', why } as { k: string }); this.drop(g); g.shut(); }
  private cut(g: Guest<M>): void { g.gone = true; g.room = null; this.guests.delete(g); g.shut(); }
  private drop(g: Guest<M>, polite = false): void {
    if (g.gone) return; g.gone = true; this.guests.delete(g);
    g.room?.leave(g.seat, this.clock(), g.post, polite); g.room = null; if (polite) g.shut();
  }
  private code(): string { let c: string; do c = this.word(CODE_LENGTH); while (this.rooms.has(c)); return c; }
  private word(length: number): string { return Array.from({ length }, () => LETTERS[Math.floor(this.random() * LETTERS.length)]!).join(''); }
}
