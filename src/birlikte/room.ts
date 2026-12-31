/** Birlikte odası: dört koltuk, sayım, düşüp kalkma ve hesap. Koruyucunun canını bekçi tutar; oda bildirilen vuruşu sınırlayıp ona verir. */
import type { Element } from '../contracts';
import type { Cast } from '../duel/protocol';
import { reactionOf } from '../combat/reactions';
import type { House, HouseRoom, Post, Refusal } from '../net/hub';
import { GUARD_EVERY, PARTY, PURSE, TOGETHER } from './balance';
import { DEFAULT_GEAR, KINDS, OWNER, SEATS, VERSION, parseClient, type Act, type Bearing, type Blow, type ClientMsg, type Erupt, type Gear, type Guard, type Kind, type Phase, type Seat, type ServerMsg, type Stand, type Standing } from './protocol';

/** Koruyucunun yaşadığı oyun: ev sahibinin sekmesi ya da sunucudaki in. */
export interface Warden {
  /** Sayım başladı: koruyucu yerine gelir, canı tam. */ summon(kind: Kind): void;
  /** Ayakta dövüşenlerin sayısı; can payı ve tempo buna uyar. */ rally(n: number): void;
  /** Vuruşu uygular; götürdüğü canı, koruyucunun canı cinsinden döner. */ take(seat: Seat, b: Blow): number;
  state(): Guard;
  /** Son sorudan beri başlayan hamleler ve yarılan yerler, sırasıyla. */ deeds(): readonly Deed[];
  readonly maxHp: number;
  /** Yatıştı. */ readonly beaten: boolean;
}
/** Sunucudaki in: oyunu odanın saatiyle yürür, kahramanları oda anlatır. */
export interface Den extends Warden {
  /** Koruyucu yerinde; hâli sorulabilir. */ readonly ready: boolean; /** Dövüş çoktan bitti, artık kıpırdamıyor. */ readonly still: boolean; /** Hata verdi; oda kapanır. */ readonly broken: boolean;
  /** Duruşu işler; inanılmazsa `false`. */ hear(seat: Seat, p: Bearing, now: number): boolean;
  field(seat: Seat, here: boolean, up: boolean): void;
  step(now: number, phase: Phase): void;
  dispose(): void;
}
export type Deed = ({ k: 'act' } & Act) | ({ k: 'erupt' } & Erupt);

interface Chair {
  name: string; key: string; gear: Gear; ready: boolean; set: string; post: Post | null;
  /** Hattı koptuysa koltuğun boşalacağı an. */ gone: number;
  stand: Standing; /** Düşenin son anı. */ until: number; lifted: number; by: Seat | -1; /** Kaldırdığı. */ lifting: Seat | -1;
  pose: Bearing | null; purse: number; purseAt: number; casts: number; castAt: number;
  touch: { element: Element; at: number } | null;
  /** Bu dövüşe başladı; sonuçta yeri var. */ fought: boolean; dealt: number; lifts: number; reacts: number;
}
type Say = (m: ServerMsg) => void;
/** Durum değişmese de bu aralıkla yeniden duyurulur, sn. */
const REPEAT = 1;
/** Her atış öteki ekranlarda bir büyü sahnesi kurar: saniyede ve bir anda en çok bu kadarı iletilir. */
export const CASTS = { perSecond: 8, most: 16 } as const;

export class Room implements HouseRoom<ClientMsg> {
  epoch = 0;
  touchedAt: number;
  phase: Phase = 'lobby';
  kind: Kind;
  private readonly chairs: (Chair | null)[] = SEATS.map(() => null);
  private readonly code: string;
  private readonly seed: number;
  private readonly warden: Warden;
  private closed = false;
  private now: number;
  private ticked: number;
  private until = Infinity;
  private began = 0;
  private guardAt = -Infinity;
  private saidAt = -Infinity;
  private met = -Infinity;
  private party = 0;
  /** Koruyucuyu seçen koltuk. */ private lead: Seat = OWNER;
  private readonly den: Den | null;
  /** Koruyucusu kendi oyununda olan; ona anlatılmaz. */ private readonly keeping: Seat | undefined;

  /** `den` doluysa oda sunucudadır: kuran gidince sürer, koruyucuyu sıradaki seçer. */
  constructor(code: string, seed: number, now: number, warden: Warden, kind: Kind = KINDS[0], den: Den | null = null) { this.den = den; this.keeping = den ? undefined : OWNER; this.kind = kind; this.code = code; this.seed = seed; this.now = this.ticked = this.touchedAt = now; this.warden = warden; }

  get empty(): boolean { return this.closed || this.chairs.every((c) => !c?.post); }
  private get playing(): boolean { return this.phase === 'count' || this.phase === 'fight'; }

  /** `key` ile dönen kendi koltuğuna geçer; süren dövüşe yeni gelen izleyerek girer. */
  join(name: string, key: string, fresh: string, post: Post, now: number, required?: 1): Seat | Refusal {
    if (this.closed) return 'missing';
    this.now = this.touchedAt = now;
    const mine = key ? SEATS.find((s) => this.chairs[s]?.key === key) : undefined, seat = mine ?? SEATS.find((s) => !this.chairs[s] && !(required && s === OWNER));
    if (seat === undefined || (required && seat === OWNER)) return 'full';
    if (mine === undefined) this.chairs[seat] = { name, key: fresh, gear: { ...DEFAULT_GEAR }, ready: false, set: '', post: null, gone: Infinity, stand: this.playing ? 'out' : 'up', until: 0, lifted: 0, by: -1, lifting: -1, pose: null, purse: PURSE.most, purseAt: now, casts: CASTS.most, castAt: now, touch: null, fought: false, dealt: 0, lifts: 0, reacts: 0 };
    const chair = this.chairs[seat]!, say = post as Say; chair.post?.({ k: 'no', why: 'closed' } as { k: string }); chair.post = post; chair.gone = Infinity; this.pass();
    say({ k: 'room', code: this.code, seat, seed: this.seed, key: chair.key, now }); this.introduce(); say(this.matter()); this.band();
    if (this.phase === 'won' || this.phase === 'lost') say(this.tally());
    return seat;
  }
  /** Dövüşte kopan beklenir, vedalaşan beklenmez. Koruyucu ev sahibinin oyunundaysa o gidince oda kapanır. */
  leave(seat: number, now: number, post: Post, polite: boolean): void {
    const chair = this.chairs[seat]; if (!chair || chair.post !== post) return;
    this.now = this.touchedAt = now; chair.post = null; chair.ready = false; this.release(seat as Seat);
    if (seat === this.keeping) { this.close(); return; }
    if (polite || !this.playing) this.chairs[seat] = null; else chair.gone = now + PARTY.hold; this.pass();
    this.introduce(); this.band(); this.start();
  }

  dispose(): void { this.den?.dispose(); }
  private close(): void { this.closed = true; this.tell({ k: 'no', why: 'closed' }); for (const s of SEATS) this.chairs[s] = null; }
  /** Seçen gittiyse söz sıradaki koltuğa geçer. */
  private pass(): void { if (this.den && !this.chairs[this.lead]?.post) this.lead = SEATS.find((s) => this.chairs[s]?.post) ?? this.lead; }

  receive(at: number, m: ClientMsg, now: number): void {
    const seat = at as Seat, chair = this.chairs[seat]; if (!chair) return;
    this.now = this.touchedAt = now;
    switch (m.k) {
      case 'ping': (chair.post as Say)({ k: 'pong', t: m.t, now }); return;
      case 'gear': chair.set = m.set; if (!this.playing) { chair.gear = m.gear; chair.ready = m.ready; } this.introduce(); this.start(); return;
      case 'kind': if (seat === this.lead && !this.playing) this.choose(m.kind); return;
      case 'again': if (this.phase === 'won' || this.phase === 'lost') { chair.ready = true; this.until = Math.min(this.until, now + PARTY.nudge); this.introduce(); this.start(); } return;
      case 'pose': if ((!chair.pose || m.t > chair.pose.t) && this.den?.hear(seat, m, now) !== false) { chair.pose = m; this.tell({ k: 'pose', seat, ...(m as Bearing) }, seat); } return;
      case 'cast': if (chair.stand === 'up' && this.affords(chair)) this.tell({ k: 'cast', seat, ...(m as Cast) }, seat); return;
      case 'drop': this.tell({ k: 'drop', seat, n: m.n }, seat); return;
      case 'hurt': if (this.phase === 'fight' && chair.stand === 'up') this.wound(seat, chair, m); return;
      case 'fell': if (this.phase === 'fight' && chair.stand === 'up') { chair.stand = 'down'; chair.until = now + PARTY.down; chair.lifted = 0; chair.by = -1; this.release(seat); this.band(); } return;
      case 'lift': this.release(seat); if (m.seat !== -1 && m.seat !== seat) chair.lifting = m.seat; return;
    }
  }

  tick(now: number): void {
    if (this.closed) return;
    const dt = now - this.ticked; this.now = this.ticked = now;
    for (const s of SEATS) if (this.chairs[s] && now > this.chairs[s]!.gone) { this.chairs[s] = null; this.introduce(); this.band(); }
    if (this.phase === 'count' && now >= this.until) { this.phase = 'fight'; this.until = Infinity; this.began = now; this.announce(); this.muster(); }
    else if (this.phase === 'fight') this.fight(dt);
    else if (now >= this.until) this.start(true);
    if (this.den && !this.host(this.den, now)) return;
    if (this.phase !== 'lobby') this.relay();
    if (now - this.saidAt >= REPEAT) { this.announce(); if (this.phase === 'fight') this.band(); }
  }

  /** İni saate yetiştirir; koruyucu hata verdiyse oda kapanır. */
  private host(den: Den, now: number): boolean {
    for (const s of SEATS) { const c = this.chairs[s]; den.field(s, !!c?.post, c?.stand === 'up'); }
    den.step(now, this.phase); if (den.broken) this.close(); return !den.broken;
  }

  // --- dövüş ---

  private fight(dt: number): void {
    let changed = false;
    for (const s of SEATS) {
      const c = this.chairs[s]; if (c?.stand !== 'down') continue;
      const by = SEATS.find((o) => this.helps(o, s)) ?? -1; changed ||= by !== c.by; c.by = by;
      if (by === -1) { c.lifted = 0; if (this.now >= c.until) { c.stand = 'out'; changed = true; } continue; }
      c.until += dt; c.lifted += dt / PARTY.lift; if (c.lifted < 1) continue;
      c.stand = 'up'; c.lifted = 0; this.chairs[by]!.lifts++; this.chairs[by]!.lifting = -1; changed = true;
    }
    this.muster(); if (changed) this.band();
    if (this.warden.beaten) this.finish('won'); else if (!this.chairs.some((c) => c?.stand === 'up')) this.finish('lost');
  }
  private helps(by: Seat, seat: Seat): boolean {
    const a = this.chairs[by], b = this.chairs[seat]; if (a?.lifting !== seat || a.stand !== 'up' || !a.post || !a.pose || !b?.pose) return false;
    const [ax, ay, az] = a.pose.p, [bx, by2, bz] = b.pose.p; return Math.hypot(ax - bx, ay - by2, az - bz) <= PARTY.reach + PARTY.slack;
  }
  private release(seat: Seat): void { const c = this.chairs[seat]; if (c) c.lifting = -1; }
  /** Ayakta ve hatta olanların sayısı bekçiye gider. */
  private muster(): void { const n = Math.max(1, this.chairs.filter((c) => c?.stand === 'up' && c.post).length); if (n !== this.party) this.warden.rally(this.party = n); }
  private affords(c: Chair): boolean {
    c.casts = Math.min(CASTS.most, c.casts + (this.now - c.castAt) * CASTS.perSecond); c.castAt = this.now;
    if (c.casts < 1) return false; c.casts--; return true;
  }
  /** Kese boşsa vuruşun fazlası sayılmaz. */
  private wound(seat: Seat, c: Chair, m: Blow): void {
    c.purse = Math.min(PURSE.most, c.purse + (this.now - c.purseAt) * PURSE.perSecond); c.purseAt = this.now;
    const amount = Math.min(m.a, c.purse); c.purse -= amount; if (amount <= 0) return;
    c.dealt += this.warden.take(seat, { ...m, a: amount }); if (m.w && m.e) this.blend(seat, c, m.e, m);
  }
  /** Bir başkasının taze elementiyle buluşan element tepkimeyi doğurur; tamamlayan atar. */
  private blend(seat: Seat, c: Chair, element: Element, m: Blow): void {
    const { now } = this; let mate: Seat | -1 = -1, at = now - TOGETHER.window;
    for (const s of SEATS) { const t = this.chairs[s]?.touch; if (s !== seat && t && t.element !== element && t.at >= at) { mate = s; at = t.at; } }
    c.touch = { element, at: now }; if (mate === -1 || now - this.met < TOGETHER.rest) return;
    const other = this.chairs[mate]!, id = reactionOf(other.touch!.element, element)!; this.met = now; other.touch = c.touch = null; c.reacts++; other.reacts++;
    this.tell({ k: 'react', seat, mate, id, p: m.p, d: m.d });
  }

  // --- evre ---

  private choose(kind: Kind): void { this.kind = kind; for (const c of this.chairs) if (c) c.ready = false; if (this.phase !== 'lobby') { this.phase = 'lobby'; this.until = Infinity; this.announce(); } this.introduce(); }
  /** Herkes hazırsa sayım; `late` beklenen süre doldu, hazır olmayan izler. */
  private start(late = false): void {
    if (this.playing || this.closed) return; const here = this.chairs.filter((c) => c?.post), set = here.filter((c) => c!.ready && c!.set === this.kind);
    if (here.length < PARTY.least || (late ? set.length < PARTY.least : set.length < here.length)) { if (late) this.until = Infinity; return; }
    for (const c of this.chairs) if (c) Object.assign(c, { stand: set.includes(c) ? 'up' : 'out', ready: false, until: 0, lifted: 0, by: -1, lifting: -1, pose: null, purse: PURSE.most, purseAt: this.now, touch: null, fought: set.includes(c), dealt: 0, lifts: 0, reacts: 0 } satisfies Partial<Chair>);
    this.epoch++; this.phase = 'count'; this.until = this.now + PARTY.count; this.met = this.guardAt = -Infinity; this.party = 0; this.warden.summon(this.kind); this.warden.deeds(); this.muster();
    this.announce(); this.introduce(); this.band();
  }
  private finish(phase: 'won' | 'lost'): void { this.phase = phase; this.until = Infinity; for (const c of this.chairs) if (c) c.ready = false; this.announce(); this.tell(this.tally()); this.introduce(); }

  // --- söz ---

  /** Koruyucunun hâli ve hamleleri; onu kendi oyununda yürütene gitmez. */
  private relay(): void {
    if (this.den && (!this.den.ready || this.den.still)) return;
    for (const d of this.warden.deeds()) this.tell(d, this.keeping);
    if (this.now - this.guardAt < GUARD_EVERY) return;
    this.guardAt = this.now; this.tell({ k: 'guard', ...this.warden.state() }, this.keeping);
  }
  private matter(): ServerMsg { return { k: 'match', now: this.now, phase: this.phase, left: this.until === Infinity ? -1 : Math.max(0, this.until - this.now) }; }
  private announce(): void { this.saidAt = this.now; this.tell(this.matter()); }
  private introduce(): void { this.tell({ k: 'crew', kind: this.kind, lead: this.lead, seats: this.chairs.map((c) => c && { name: c.name, gear: c.gear, ready: c.ready, set: c.set === this.kind, here: !!c.post }) }); }
  private band(): void { this.tell({ k: 'band', now: this.now, stands: this.chairs.map((c): Stand | null => c && { s: c.stand, left: c.stand === 'down' ? Math.min(PARTY.down, Math.max(0, c.until - this.now)) : 0, lift: Math.min(1, c.lifted), by: c.by }) }); }
  private tally(): ServerMsg {
    const { maxHp } = this.warden, share = (x: number): number => Math.min(1, Math.max(0, x / maxHp));
    return { k: 'tally', seconds: this.now - this.began, rows: SEATS.flatMap((seat) => { const c = this.chairs[seat]; return c?.fought ? [{ seat, name: c.name, dealt: share(c.dealt), lifts: c.lifts, reacts: c.reacts }] : []; }) };
  }
  private tell(m: ServerMsg, but?: Seat): void { for (const s of SEATS) if (s !== but) this.chairs[s]?.post?.(m); }
}

/** Odayı kuranın sekmesindeki oda; `kind`: oda bu koruyucuyla açılır. */
export const house = (warden: Warden, kind?: Kind): House<ClientMsg> => ({ version: VERSION, parse: parseClient, open: (code, seed, now) => new Room(code, seed, now, warden, kind) });
