/** Odanın istemci ucu: sahne ve DOM bilmez. Saati eşler, bildirimleri yollar; can, tur ve sonucu yalnız sunucudan alır. */
import type { Weapon } from '../contracts';
import type { Link } from '../net/link';
import { DEFAULT_GEAR, VERSION, parseServer, readGear, type Cast, type ClientMsg, type Gear, type MatchView, type Pose, type Refusal, type ServerMsg } from './protocol';
import { other, type Seat } from './rules';
import { USUAL, fullHealth, sameTerms, type Terms } from './terms';
import { Track } from './track';

/** Durum aralığı ve saat ölçüm aralığı, sn; ilk ölçümler sık yapılır. */
const POSE_EVERY = 1 / 30, PING_EVERY = 1, PING_FIRST = 0.12, FIRST = 6;
/** Saat, yakındaki en hızlı ölçüme göre kurulur. */
const SAMPLES = 10, SLEW = 0.05;

export interface Rival { name: string; gear: Gear; ready: boolean; present: boolean }
type Of<K extends ServerMsg['k']> = Extract<ServerMsg, { k: K }>;
export interface DuelEvents {
  room?(): void; peer?(r: Rival): void; match?(view: MatchView, was: MatchView): void;
  cast?(c: Cast): void; drop?(n: number): void; struck?(m: Of<'struck'>): void; dodged?(m: Of<'dodged'>): void; deny?(n: number, mana: number): void;
  /** Koltuğun elindeki silahı sunucu söyledi. */ swap?(seat: Seat, weapon: Weapon): void; terms?(terms: Terms): void;
  no?(why: Refusal): void; /** Hat koptu; aynı anahtarla dönülebilir. */ lost?(): void;
}
const lobby = (hp: number): MatchView => ({ phase: 'lobby', left: -1, round: 0, wins: [0, 0], hp: [hp, hp], last: null, winner: null, end: null });

export class DuelClient {
  readonly track = new Track();
  readonly own = new Track();
  code = ''; seat: Seat = 0; seed = 0; key = ''; name = '';
  gear: Gear = { ...DEFAULT_GEAR };
  ready = false;
  rival: Rival | null = null;
  /** Odanın kuralları; oda yokken açılacak odanınkiler. */ terms: Terms = { ...USUAL };
  /** Kuralları değiştirebilen benim. */ owner = true;
  /** Kurallar değişti ve daha yeniden hazır olunmadı. */ amended = false;
  /** İki koltuğun elindeki silah. */ readonly arms: [Weapon, Weapon] = ['staff', 'staff'];
  view: MatchView = lobby(fullHealth(USUAL));
  /** Görülen evrenin bitiş anı (sunucu saati); sınırsızsa Infinity. */ until = Infinity;
  /** Gidiş dönüş, sn. */ trip = 0;
  inRoom = false;
  events: DuelEvents = {};
  private link: Link | null = null;
  private now = 0;
  private offset = 0;
  private aim = 0;
  private readonly samples: { trip: number; offset: number }[] = [];
  private pinged = -Infinity;
  private pings = 0;
  private posed = -Infinity;
  private shots = 0;
  private line = 0;
  private sent = 0;
  private received = 0;
  private epoch = 0;
  private rev = 0;
  private greeted = false;

  get server(): number { return this.now + this.offset; }
  get hp(): number { return this.view.hp[this.seat]; }
  get armed(): Weapon { return this.arms[this.seat]; }
  get foeArmed(): Weapon { return this.arms[other(this.seat)]; }
  /** Donanım seçilebilir: maç yok ya da bitti. */ private get idle(): boolean { return this.view.phase === 'lobby' || this.view.phase === 'done'; }
  get foeHp(): number { return this.view.hp[other(this.seat)]; }
  /** Evrenin bitişine kalan, sn. */
  get left(): number { return this.until === Infinity ? -1 : Math.max(0, this.until - this.server); }

  /** Yeni hatla odaya girer; `key` doluysa kendi koltuğuna döner. Boş kod yeni oda açar. */
  join(link: Link, code: string, name: string, now: number): void {
    const old = this.link; this.link = link; old?.close(); this.inRoom = false;
    this.line = this.sent = this.received = this.epoch = 0; this.greeted = false; if (!code || code !== this.code) this.rev = 0; this.name = name; this.now = now; this.samples.length = 0; this.pings = 0; this.pinged = this.posed = -Infinity;
    link.listen({ message: (text) => { if (this.link === link) this.hear(text); }, close: () => { if (this.link !== link) return; this.link = null; this.inRoom = false; this.events.lost?.(); } });
    this.send({ k: 'join', v: VERSION, code, name, key: code === this.code ? this.key : '', ...(!code && { terms: this.terms }) });
  }
  /** Vedalaşır ve odayı unutur; donanım kalır. */
  leave(): void {
    const { link } = this; if (link) { this.send({ k: 'bye' }); this.link = null; link.close(); }
    this.inRoom = this.ready = this.amended = false; this.owner = true; this.code = this.key = ''; this.rival = null; this.view = lobby(fullHealth(this.terms)); this.until = Infinity; this.shots = 0; this.track.clear();
  }

  update(now: number, dt: number): void {
    this.now = now; if (!this.link || !this.inRoom) return;
    const gap = this.aim - this.offset; this.offset += Math.abs(gap) > 0.25 ? gap : Math.max(-SLEW * dt, Math.min(SLEW * dt, gap));
    if (now - this.pinged >= (this.pings < FIRST ? PING_FIRST : PING_EVERY)) { this.pinged = now; this.pings++; this.send({ k: 'ping', t: now }); }
  }

  wear(gear: Gear, ready: boolean): void { gear = this.gear = readGear(gear); this.ready = ready; if (ready) this.amended = false; if (this.idle) this.arms[this.seat] = gear.weapon; this.send({ k: 'gear', gear, ready, rev: this.rev }); }
  again(): void { this.ready = true; this.amended = false; this.send({ k: 'again', rev: this.rev }); }
  /** Odadayken sunucudan geçer, oda yokken açılacak odaya saklanır. */
  propose(terms: Terms): void { if (this.inRoom) this.send({ k: 'terms', terms }); else this.terms = terms; }
  swap(weapon: Weapon): void { this.arms[this.seat] = weapon; this.send({ k: 'swap', weapon, t: this.server }); }

  /** Durum 30 Hz'i aşmadan yollanır; `true` dönerse çağıran doldurduğu durumu verir. */
  get due(): boolean { return this.inRoom && this.now - this.posed >= POSE_EVERY * 0.95; }
  pose(p: Omit<Pose, 't'>): void {
    this.posed = this.now;
    const pose = { k: 'pose' as const, t: this.server, ...p };
    this.own.push(pose, pose.t); this.send(pose);
  }
  /** Atışı bildirir, sırasını döner; o sıra sonra `claim`de geçer. */
  cast(c: Omit<Cast, 'n' | 't'>): number { const n = ++this.shots; this.send({ k: 'cast', n, t: this.server, ...c }); return n; }
  claim(n: number, share: number): void { this.send({ k: 'claim', n, share, t: this.server }); }
  seen(n: number, late: number): void { this.send({ k: 'seen', n, late }); }
  dodge(roll: boolean): void { this.send({ k: 'dodge', t: this.server, roll }); }
  drop(n: number): void { this.send({ k: 'drop', n, t: this.server }); }

  private send(m: ClientMsg): void {
    if (!this.inRoom && m.k !== 'join') return;
    this.link?.send(JSON.stringify({ ...m, line: this.line, seq: ++this.sent, epoch: this.epoch }, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
  }
  private hear(text: string): void {
    const m = parseServer(text); if (!m) return;
    if (m.k === 'no') { this.events.no?.(m.why); return; }
    if (m.k === 'room') {
      if (this.inRoom || !m.line) return;
      this.line = m.line; this.epoch = m.epoch;
    }
    if (!this.line || this.line !== m.line || m.seq <= this.received || m.epoch < this.epoch) return;
    if (m.epoch > this.epoch) {
      if (m.k !== 'match') return;
      this.epoch = m.epoch; this.track.clear(); this.own.clear();
    }
    this.received = m.seq;
    switch (m.k) {
      case 'room': {
        if (m.key !== this.key) this.shots = 0;
        this.code = m.code; this.seat = m.seat; this.seed = m.seed; this.key = m.key; this.inRoom = true; this.offset = this.aim = m.now - this.now;
        this.events.room?.(); return;
      }
      case 'pong': this.sync(m.t, m.now); return;
      case 'peer': this.rival = { name: m.name, gear: m.gear, ready: m.ready, present: m.present }; if (this.idle) this.arms[other(this.seat)] = m.gear.weapon; this.events.peer?.(this.rival); return;
      case 'terms': {
        const changed = !sameTerms(m.terms, this.terms); this.terms = m.terms; this.owner = m.owner === this.seat; if (m.rev !== this.rev && this.rev > 0) { this.ready = false; this.amended = changed && (m.reset || !this.owner); } this.rev = m.rev; if (!this.greeted) { this.greeted = true; this.wear(this.gear, this.ready); }
        if (this.view.phase === 'lobby') this.view = lobby(fullHealth(m.terms)); this.events.terms?.(m.terms); return;
      }
      case 'swap': this.arms[m.seat] = m.weapon; this.events.swap?.(m.seat, m.weapon); return;
      case 'pose': this.track.push(m, this.server); return;
      case 'cast': this.events.cast?.(m); return;
      case 'match': {
        const was = this.view; this.view = { phase: m.phase, left: m.left, round: m.round, wins: m.wins, hp: m.hp, last: m.last, winner: m.winner, end: m.end };
        this.until = m.left < 0 ? Infinity : m.now + m.left; if (m.phase === 'count' && was.phase !== 'count') { this.track.clear(); this.ready = this.amended = false; if (m.round !== was.round) { this.arms[this.seat] = this.gear.weapon; if (this.rival) this.arms[other(this.seat)] = this.rival.gear.weapon; } }
        this.events.match?.(this.view, was); return;
      }
      case 'struck': this.view.hp[m.seat] = m.hp; this.events.struck?.(m); return;
      case 'dodged': this.events.dodged?.(m); return;
      case 'drop': this.events.drop?.(m.n); return;
      case 'deny': this.events.deny?.(m.n, m.mana); return;
    }
  }
  private sync(sent: number, server: number): void {
    const trip = this.now - sent; this.samples.push({ trip, offset: server - sent - trip / 2 }); if (this.samples.length > SAMPLES) this.samples.shift();
    let best = this.samples[0]!; for (const s of this.samples) if (s.trip < best.trip) best = s;
    this.trip = best.trip; this.aim = best.offset; if (this.samples.length === 1) this.offset = this.aim;
  }
}
