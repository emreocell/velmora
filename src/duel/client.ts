/** Odanın istemci ucu: sahne ve DOM bilmez. Saati eşler, bildirimleri yollar; can, tur ve sonucu yalnız sunucudan alır. */
import type { Weapon } from '../contracts';
import { Speaker, type RoomMsg } from '../net/speaker';
import { DEFAULT_GEAR, VERSION, parseServer, readGear, type Cast, type ClientMsg, type Gear, type MatchView, type Pose, type Refusal, type ServerMsg } from './protocol';
import { other, type Seat } from './rules';
import { USUAL, fullHealth, readTerms, sameTerms, type Terms } from './terms';
import { Track } from './track';

export interface Rival { name: string; gear: Gear; ready: boolean; present: boolean }
type Of<K extends ServerMsg['k']> = Extract<ServerMsg, { k: K }>;
export interface DuelEvents {
  room?(): void; /** `seat` yalnız izlerken dolu: hangi oyuncu. */ peer?(r: Rival, seat?: Seat): void; match?(view: MatchView, was: MatchView): void;
  cast?(c: Cast, seat?: Seat): void; drop?(n: number, seat?: Seat): void; struck?(m: Of<'struck'>): void; dodged?(m: Of<'dodged'>): void; fell?(m: Of<'fell'>): void; deny?(n: number, mana: number): void;
  /** Koltuğun elindeki silahı sunucu söyledi. */ swap?(seat: Seat, weapon: Weapon): void; terms?(terms: Terms): void;
  no?(why: Refusal): void; /** Hat koptu; aynı anahtarla dönülebilir. */ lost?(): void;
}
const lobby = (hp: number): MatchView => ({ phase: 'lobby', left: -1, round: 0, wins: [0, 0], hp: [hp, hp], last: null, winner: null, end: null });

export class DuelClient extends Speaker<ClientMsg, ServerMsg> {
  readonly track = new Track();
  readonly own = new Track();
  seat: Seat = 0;
  gear: Gear = { ...DEFAULT_GEAR };
  ready = false;
  /** İzlerken sağdaki oyuncu. */ rival: Rival | null = null;
  /** İzlerken odayı kuran, soldaki oyuncu; oynarken boş. */ first: Rival | null = null;
  /** Yalnız izliyorum: hakeme saat yoklamasından ve sözden başka bir şey gitmez. `seat` 0 kalır, `own` ve `track` iki oyuncunun yoludur. */ watching = false;
  /** Odanın kuralları; oda yokken açılacak odanınkiler. */ terms: Terms = { ...USUAL };
  /** Kuralları değiştirebilen benim. */ owner = true;
  /** Kurallar değişti ve daha yeniden hazır olunmadı. */ amended = false;
  /** İki koltuğun elindeki silah. */ readonly arms: [Weapon, Weapon] = ['staff', 'staff'];
  view: MatchView = lobby(fullHealth(USUAL));
  /** Görülen evrenin bitiş anı (sunucu saati); sınırsızsa Infinity. */ until = Infinity;
  events: DuelEvents = {};
  private rev = 0;
  private greeted = false;
  /** Arena daha kurulmadı: hazırım sözü kurulunca gider. */ private busy = false;

  get hp(): number { return this.view.hp[this.seat]; }
  get armed(): Weapon { return this.arms[this.seat]; }
  get foeArmed(): Weapon { return this.arms[other(this.seat)]; }
  /** Donanım seçilebilir: maç yok ya da bitti. */ private get idle(): boolean { return this.view.phase === 'lobby' || this.view.phase === 'done'; }
  get foeHp(): number { return this.view.hp[other(this.seat)]; }
  /** Evrenin bitişine kalan, sn. */
  get left(): number { return this.until === Infinity ? -1 : Math.max(0, this.until - this.server); }

  protected readonly parse = parseServer;
  protected knock(code: string, name: string, key: string): ClientMsg { return { k: 'join', v: VERSION, code, name, key, ...(!code && { terms: this.terms }), ...(this.watching && { watch: true as const }) }; }
  protected override send(m: ClientMsg): void { if (!this.watching || m.k === 'join' || m.k === 'ping' || m.k === 'say' || m.k === 'bye') super.send(m); }
  protected entering(back: boolean): void { this.greeted = false; if (!back) this.rev = 0; }
  protected seated(m: RoomMsg): void { this.seat = this.watching ? 0 : m.seat as Seat; this.events.room?.(); }
  protected renewed(): void { this.track.clear(); this.own.clear(); }
  protected refused(why: Refusal): void { this.events.no?.(why); }
  protected dropped(): void { this.events.lost?.(); }
  protected forget(): void { this.ready = this.amended = this.watching = false; this.owner = true; this.rival = this.first = null; this.view = lobby(fullHealth(this.terms)); this.until = Infinity; this.track.clear(); }

  wear(gear: Gear, ready: boolean): void { gear = this.gear = readGear(gear); if (this.watching) return; this.ready = ready; if (ready) this.amended = false; if (this.idle) this.arms[this.seat] = gear.weapon; this.send({ k: 'gear', gear, ready: ready && !this.busy, rev: this.rev }); }
  again(): void { if (this.watching) return; this.ready = true; this.amended = false; if (!this.busy) this.send({ k: 'again', rev: this.rev }); }
  /** Sahne kurulurken karşıya hazır denmez; dövüş iki uç da kurmadan başlamaz. */
  building(on: boolean): void { if (on === this.busy) return; this.busy = on; if (this.inRoom && this.idle && this.ready) this.wear(this.gear, true); }
  /** Odadayken sunucudan geçer, oda yokken açılacak odaya saklanır. */
  propose(terms: Terms): void { if (this.inRoom) this.send({ k: 'terms', terms }); else this.terms = terms; }
  swap(weapon: Weapon): void { this.arms[this.seat] = weapon; this.send({ k: 'swap', weapon, t: this.server }); }

  pose(p: Omit<Pose, 't'>): void {
    const pose = { k: 'pose' as const, t: this.stamp(), ...p };
    this.own.push(pose, pose.t); this.send(pose);
  }
  /** Atışı bildirir, sırasını döner; o sıra sonra `claim`de geçer. */
  cast(c: Omit<Cast, 'n' | 't'>): number { const n = ++this.shots; this.send({ k: 'cast', n, t: this.server, ...c }); return n; }
  claim(n: number, share: number): void { this.send({ k: 'claim', n, share, t: this.server }); }
  seen(n: number, late: number): void { this.send({ k: 'seen', n, late }); }
  dodge(roll: boolean): void { this.send({ k: 'dodge', t: this.server, roll }); }
  drop(n: number): void { this.send({ k: 'drop', n, t: this.server }); }

  protected take(m: ServerMsg): void {
    switch (m.k) {
      case 'peer': {
        const seat = m.seat ?? other(this.seat), peer: Rival = { name: m.name, gear: m.gear, ready: m.ready, present: m.present }; if (seat === this.seat) this.first = peer; else this.rival = peer;
        if (this.idle) this.arms[seat] = m.gear.weapon; this.events.peer?.(peer, m.seat); return;
      }
      case 'terms': {
        const terms = readTerms(m.terms), changed = !sameTerms(terms, this.terms); this.terms = terms; this.owner = !this.watching && m.owner === this.seat; if (m.rev !== this.rev && this.rev > 0) { this.ready = false; this.amended = changed && (m.reset || !this.owner); } this.rev = m.rev; if (!this.greeted) { this.greeted = true; this.wear(this.gear, this.ready); }
        if (this.view.phase === 'lobby') this.view = lobby(fullHealth(terms)); this.events.terms?.(terms); return;
      }
      case 'swap': this.arms[m.seat] = m.weapon; this.events.swap?.(m.seat, m.weapon); return;
      case 'pose': (m.seat === 0 ? this.own : this.track).push(m, this.server); return;
      case 'cast': this.events.cast?.(m, m.seat); return;
      case 'match': {
        const was = this.view; this.view = { phase: m.phase, left: m.left, round: m.round, wins: m.wins, hp: m.hp, last: m.last, winner: m.winner, end: m.end };
        this.until = m.left < 0 ? Infinity : m.now + m.left; if (m.phase === 'count' && was.phase !== 'count') { this.track.clear(); if (this.watching) this.own.clear(); this.ready = this.amended = false; if (m.round !== was.round) { this.arms[this.seat] = (this.first ?? this).gear.weapon; if (this.rival) this.arms[other(this.seat)] = this.rival.gear.weapon; } }
        this.events.match?.(this.view, was); return;
      }
      case 'struck': this.view.hp[m.seat] = m.hp; this.events.struck?.(m); return;
      case 'fell': this.view.hp[m.seat] = m.hp; this.events.fell?.(m); return;
      case 'dodged': this.events.dodged?.(m); return;
      case 'drop': this.events.drop?.(m.n, m.seat); return;
      case 'deny': this.events.deny?.(m.n, m.mana); return;
    }
  }
}
