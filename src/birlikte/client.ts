/** Odanın istemci ucu: sahne ve DOM bilmez. Kendi kahramanının canı burada değil oyundadır; koruyucunun hâlini odadan dinler. */
import { Track } from '../duel/track';
import type { Cast } from '../duel/protocol';
import { Speaker, type RoomMsg } from '../net/speaker';
import { DEFAULT_GEAR, KINDS, OWNER, SEATS, VERSION, parseServer, readGear, type Act, type Bearing, type Blow, type ClientMsg, type Erupt, type Gear, type Guard, type Kind, type Member, type Phase, type Row, type Seat, type ServerMsg, type Stand } from './protocol';
import type { Refusal } from '../net/hub';
import { PARTY } from './balance';

type Of<K extends ServerMsg['k']> = Extract<ServerMsg, { k: K }>;
export interface CoopEvents {
  room?(): void; crew?(): void; match?(phase: Phase, was: Phase): void; tally?(): void;
  cast?(seat: Seat, c: Cast): void; drop?(seat: Seat, n: number): void; react?(m: Of<'react'>): void;
  guard?(g: Guard): void; act?(a: Act): void; erupt?(e: Erupt): void;
  fell?(seat: Seat): void; /** `by` kaldırdı. */ rose?(seat: Seat, by: Seat | -1): void; /** Süresi doldu, bu dövüşü izliyor. */ out?(seat: Seat): void;
  no?(why: Refusal): void; lost?(): void;
}
/** Uzaktaki kahraman: yolu, canı ve elindeki. */
export class Comrade { readonly track = new Track(); hp = 1; w = 0; }

export class CoopClient extends Speaker<ClientMsg, ServerMsg> {
  seat: Seat = OWNER;
  gear: Gear = { ...DEFAULT_GEAR };
  ready = false;
  kind: Kind = KINDS[0];
  /** Açılacak odanın koruyucusu. */ wish: Kind | null = null;
  /** Koruyucuyu seçen koltuk. */ private lead: Seat = OWNER;
  crew: (Member | null)[] = SEATS.map(() => null);
  stands: (Stand | null)[] = SEATS.map(() => null);
  /** Son duyurunun oda saati; düşenin süresi ondan akar. */ private bandAt = 0;
  phase: Phase = 'lobby';
  /** Evrenin bitiş anı, oda saati; sınırsızsa Infinity. */ until = Infinity;
  readonly mates = SEATS.map(() => new Comrade());
  result: { seconds: number; rows: Row[] } | null = null;
  events: CoopEvents = {};
  private set = '';
  private buildingScene = false;
  get busy(): boolean { return this.buildingScene; }
  private get pending(): boolean { return this.busy || this.set !== this.kind; }
  private fallen = false;

  /** Koruyucuyu o seçer: odayı kuran; sunucudaki odada o giderse sıradaki. */ get owner(): boolean { return this.seat === this.lead; }
  get stand(): Stand['s'] { return this.stands[this.seat]?.s ?? 'up'; }
  get left(): number { return this.until === Infinity ? -1 : Math.max(0, this.until - this.server); }
  /** Düşenin kalan süresi, sn; kaldırılırken durur. */ remain(seat: number): number { const s = this.stands[seat]; return s?.s !== 'down' ? 0 : s.by === -1 ? Math.max(0, s.left - (this.server - this.bandAt)) : s.left; }
  /** Kaldırılmanın payı, 0..1. */ raised(seat: number): number { const s = this.stands[seat]; return s?.s !== 'down' || s.by === -1 ? 0 : Math.min(1, s.lift + Math.max(0, this.server - this.bandAt) / PARTY.lift); }
  /** Dövüş sürüyor ya da sayılıyor. */ get playing(): boolean { return this.phase === 'count' || this.phase === 'fight'; }
  /** Odadaki başkaları. */ get company(): number { return this.crew.filter((m, s) => m && s !== this.seat).length; }

  protected readonly parse = parseServer;
  protected knock(code: string, name: string, key: string): ClientMsg { return { k: 'join', v: VERSION, code, name, key, ...(!code && this.wish && { kind: this.wish }) }; }
  protected entering(): void {}
  protected seated(m: RoomMsg): void { this.seat = m.seat as Seat; this.wear(this.gear, this.ready); if (this.fallen) this.send({ k: 'fell' }); this.events.room?.(); }
  protected renewed(): void { for (const m of this.mates) { m.track.clear(); m.hp = 1; } this.fallen = false; }
  protected refused(why: Refusal): void { this.events.no?.(why); }
  protected dropped(): void { this.events.lost?.(); }
  protected forget(): void { this.ready = this.fallen = false; this.seat = this.lead = OWNER; this.crew.fill(null); this.stands.fill(null); this.phase = 'lobby'; this.until = Infinity; this.result = null; for (const m of this.mates) m.track.clear(); }

  /** Seçim yerelde kalır. Sahne ve seçilen koruyucu gelince aynı iletiyle duyurulur. */
  building(on: boolean): void {
    if (on === this.busy) return;
    this.buildingScene = on;
    if (this.inRoom) this.wear(this.gear, this.ready);
  }
  wear(gear: Gear, ready: boolean): void {
    this.gear = readGear(gear); this.ready = ready;
    this.send({ k: 'gear', gear: this.gear, ready: ready && !this.pending, set: this.busy ? '' : this.set });
  }
  departing(): void { this.set = ''; }
  /** Koruyucunun modeli bu ekranda hazır. */
  loaded(kind: Kind): void { if (this.set === kind) return; this.set = kind; if (this.inRoom && !this.busy) this.wear(this.gear, this.ready); }
  choose(kind: Kind): void { if (this.inRoom) this.send({ k: 'kind', kind }); }
  again(): void { this.ready = true; if (!this.pending) this.send({ k: 'again' }); }
  pose(p: Omit<Bearing, 't'>): void { this.send({ k: 'pose', t: this.stamp(), ...p }); }
  cast(c: Omit<Cast, 'n' | 't'>): number { const n = ++this.shots; this.send({ k: 'cast', n, t: this.server, ...c }); return n; }
  drop(n: number): void { this.send({ k: 'drop', n }); }
  hurt(b: Blow): void { this.send({ k: 'hurt', ...b }); }
  fell(): void { if (this.fallen) return; this.fallen = true; this.send({ k: 'fell' }); }
  lift(seat: Seat | -1): void { this.send({ k: 'lift', seat }); }

  protected take(m: ServerMsg): void {
    const { events } = this;
    switch (m.k) {
      case 'crew':
        if (this.kind !== m.kind || !this.pending) this.ready = m.seats[this.seat]?.ready ?? false;
        this.crew = m.seats; this.kind = m.kind; this.lead = m.lead; events.crew?.(); return;
      case 'match': { const was = this.phase; this.phase = m.phase; this.until = m.left < 0 ? Infinity : m.now + m.left; if (was !== m.phase) { if (m.phase === 'count') this.result = null; events.match?.(m.phase, was); } return; }
      case 'band': this.bandAt = m.now; this.muster(m.stands); return;
      case 'tally': this.result = { seconds: m.seconds, rows: m.rows }; events.tally?.(); return;
      case 'pose': { const mate = this.mates[m.seat]!; mate.track.push(m, this.server); mate.hp = m.hp; mate.w = m.w; return; }
      case 'cast': events.cast?.(m.seat, m); return;
      case 'drop': events.drop?.(m.seat, m.n); return;
      case 'react': events.react?.(m); return;
      case 'guard': events.guard?.(m); return;
      case 'act': events.act?.(m); return;
      case 'erupt': events.erupt?.(m); return;
    }
  }
  /** Düşme ve kalkma, iki duyuru arasındaki farktan okunur. */
  private muster(next: (Stand | null)[]): void {
    const old = this.stands; this.stands = next;
    for (const s of SEATS) {
      const a = old[s], b = next[s]; if (!a || !b || a.s === b.s) continue;
      if (b.s === 'down') this.events.fell?.(s); else if (b.s === 'out') this.events.out?.(s);
      else if (this.phase === 'fight') { if (s === this.seat) this.fallen = false; this.events.rose?.(s, a.by); }
    }
  }
}
