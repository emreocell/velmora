/** Tek oda: iki koltuk, maç, hakemler ve maça karışamayan izleyenler. Yetki buradadır; istemciler yalnız bildirir. Ad dışında kişisel bilgi tutmaz. */
import { mightIn } from './arena/fields';
import { BLOWS, ROWS, groundMight } from './balance';
import { Judge } from './judge';
import { DEFAULT_GEAR, MOST_WATCHERS, type ClientMsg, type Gear, type Refusal, type ServerMsg } from './protocol';
import { USUAL, sameTerms, type Terms } from './terms';
import { Match, SEATS, other, type Phase, type Seat } from './rules';

type Post = (m: ServerMsg) => void;
interface Chair { name: string; key: string; gear: Gear; ready: boolean; post: Post | null; judge: Judge }
/** Vurulanın ekranındaki an gelene dek bekleyen vuruş. */
interface Blowing { earliest: number; from: Seat; n: number; id: string; share: number; screen: number; by: number; dir: [number, number] }

/** Vurulandan haber en çok bu kadar beklenir, sn: hattı susturmak vuruştan kurtarmaz. */
const PATIENCE = 0.6;
/** Vurulanın ekranı atandan en çok bu kadar geri sayılır, sn. */
const MOST_LATE = 0.4;
/** Durum değişmese de bu aralıkla yeniden duyurulur, sn. */
const REPEAT = 1;
const isSeat = (seat: number): seat is Seat => seat < 2;

export class Room {
  /** Geri dönüşte ve rövanşta da ilerler. */
  epoch = 0;
  readonly match = new Match();
  readonly code: string;
  readonly seed: number;
  /** Son iletinin anı; hub boş odayı buna göre siler. */ touchedAt: number;
  private readonly chairs: [Chair | null, Chair | null] = [null, null];
  /** İzleyenler, 2'den başlayan koltuklarıyla: her şeyi görürler, söyledikleri işlenmez. */ private readonly watchers = new Map<number, Post>();
  /** Kurallar, sayısı ve onları değiştirebilen koltuk. */ private terms: Terms;
  private rev = 1;
  private owner: Seat = 0;
  private readonly blows: Blowing[] = [];
  private shown = '';
  private shownAt = -Infinity;
  private phase: Phase = 'lobby';
  private round = 0;
  private now: number;

  constructor(code: string, seed: number, now: number, terms: Terms = USUAL) { this.terms = terms; this.code = code; this.seed = seed; this.now = this.touchedAt = now; }

  get empty(): boolean { return this.chairs.every((c) => !c?.post); }

  /** Boş koltuğa oturtur; `key` ile dönen kendi koltuğuna geçer. */
  join(name: string, key: string, fresh: string, post: Post, now: number, required?: Seat): Seat | Refusal {
    this.now = this.touchedAt = now;
    const mine = key ? SEATS.find((s) => this.chairs[s]?.key === key) : undefined;
    const free = SEATS.find((s) => !this.chairs[s] || (this.match.phase === 'lobby' && !this.chairs[s]!.post)), seat = mine ?? free;
    if (seat === undefined || (required !== undefined && seat !== required)) return 'full';
    if (mine === undefined) this.chairs[seat] = { name, key: fresh, gear: { ...DEFAULT_GEAR }, ready: false, post: null, judge: new Judge({ ...DEFAULT_GEAR }, this.terms) };
    const chair = this.chairs[seat]!; chair.post?.({ k: 'no', why: 'closed' }); chair.post = post; if (!this.chairs[other(seat)]) this.owner = seat;
    post({ k: 'room', code: this.code, seat, seed: this.seed, key: chair.key, now }); post(this.agreed(false));
    this.match.back(seat, now); this.introduce(seat); this.introduce(other(seat)); this.announce(true); if (this.match.phase !== 'lobby') this.show(post);
    return seat;
  }
  watch(post: Post, now: number): number | Refusal {
    this.now = now; let seat = 2; while (this.watchers.has(seat)) seat++; if (seat > 1 + MOST_WATCHERS) return 'full';
    post({ k: 'room', code: this.code, seat, seed: this.seed, key: 'izleyen', now }); post(this.agreed(false));
    for (const s of SEATS) { const peer = this.peer(s); if (peer) post({ ...peer, seat: s }); }
    post(this.state()); if (this.match.phase !== 'lobby') this.show(post); this.watchers.set(seat, post); return seat;
  }
  /** Hat koptu ya da oyuncu çıktı. Lobide koltuk boşalır, maçta beklenir; vedalaşan beklenmez. */
  leave(seat: number, now: number, post?: Post, goodbye = false): void {
    if (!isSeat(seat)) { if (this.watchers.get(seat) === post) this.watchers.delete(seat); return; }
    const chair = this.chairs[seat]; if (!chair || (post && chair.post !== post)) return;
    this.now = this.touchedAt = now; chair.post = null; chair.ready = false;
    if (goodbye) this.match.yield(seat, now); else this.match.leave(seat, now); this.introduce(seat);
    if (this.match.phase === 'lobby') { this.chairs[seat] = null; this.match.back(seat, now); if (this.owner === seat) { this.owner = other(seat); this.chairs[this.owner]?.post?.(this.agreed(false)); } }
    this.announce();
  }

  receive(seat: number, m: ClientMsg, now: number, wait = 0): void {
    if (!isSeat(seat)) { if (m.k === 'ping') this.watchers.get(seat)?.({ k: 'pong', t: m.t, now }); return; }
    const chair = this.chairs[seat]; if (!chair) return;
    this.now = this.touchedAt = now;
    const { judge } = chair, foe = this.chairs[other(seat)], live = this.match.phase === 'fight';
    switch (m.k) {
      case 'ping': chair.post?.({ k: 'pong', t: m.t, now }); return;
      case 'gear': this.dress(seat, m.gear, m.ready && m.rev === this.rev); return;
      case 'again': if (this.match.phase === 'done') this.dress(seat, chair.gear, m.rev === this.rev); return;
      case 'terms': if (seat === this.owner) this.amend(m.terms); return;
      case 'swap': if (judge.swap(m.weapon, m.t, now)) { const said = { k: 'swap', seat, weapon: m.weapon } as const; foe?.post?.(said); this.display(said); } else chair.post?.({ k: 'swap', seat, weapon: judge.weapon }); return;
      case 'pose': {
        if (!judge.place(m, now)) return; { const { k, ...pose } = m; pose.t = judge.pose!.t; foe?.post?.({ k, ...pose }); this.display({ k, seat, ...pose }); }
        const fall = live && judge.fell() ? this.match.tumble(seat) : null; if (fall) this.tell({ k: 'fell', seat, ...fall }); return;
      }
      case 'dodge': judge.dodge(m.t, m.roll, now); return;
      case 'drop': if (judge.drop(m.n, m.t, now)) { foe?.post?.({ k: 'drop', n: m.n }); this.display({ k: 'drop', seat, n: m.n }); } return;
      case 'seen': { const shot = foe?.judge.shots.get(m.n); if (shot) shot.late = Math.min(MOST_LATE, m.late); return; }
      case 'cast': {
        const shot = live && !this.match.stunned(seat, judge.when(m.t, now) - 0.15) ? judge.cast(m, now, foe?.judge) : null;
        if (shot) { foe?.post?.({ k: 'cast', ...shot.cast }); this.display({ k: 'cast', seat, ...shot.cast }); } else chair.post?.({ k: 'deny', n: m.n, mana: Math.round(judge.mana) });
        return;
      }
      case 'claim': {
        if (!live || !foe) return;
        const share = judge.claim(m.n, m.share, m.t, foe.judge, now); if (!share) return;
        const { cast, late } = judge.shots.get(m.n)!, a = judge.pose!.p, b = foe.judge.pose!.p, far = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
        this.blows.push({ earliest: now + wait, from: seat, n: m.n, id: cast.id, share, screen: judge.when(m.t, now) + late, by: now + PATIENCE, dir: [(b[0] - a[0]) / far, (b[2] - a[2]) / far] });
        return;
      }
    }
  }

  tick(now: number): void {
    this.now = now;
    if (this.match.phase === 'fight') this.settle(now); else this.blows.length = 0;
    this.match.tick(now);
    this.announce();
  }

  /** Hat sıralıdır: vurulandan `screen` anından yeni bir durum geldiyse ondan önceki kaçınma da gelmiştir. */
  private settle(now: number): void {
    const { terms } = this;
    for (let i = 0; i < this.blows.length; i++) {
      const b = this.blows[i]!, seat = other(b.from), victim = this.chairs[seat]!;
      if (now < b.earliest || ((victim.judge.pose?.t ?? -Infinity) < b.screen && now < b.by)) continue;
      this.blows.splice(i--, 1);
      if (victim.judge.dodged(b.screen)) { this.tell({ k: 'dodged', n: b.n, seat }); continue; }
      const blow = BLOWS[b.id]!, might = (terms.fly || terms.arms === 1 ? 1 : groundMight(b.id)) * mightIn(terms, blow.weapon);
      const s = this.match.strike(seat, blow, b.share, now, might);
      if (s) this.tell({ k: 'struck', seat, n: b.n, id: b.id, damage: s.damage, hp: s.hp, control: s.control, seconds: s.seconds, dir: b.dir, now });
    }
  }
  private dress(seat: Seat, gear: Gear, ready: boolean): void {
    const { phase } = this.match, chair = this.chairs[seat]!; if (phase !== 'lobby' && phase !== 'done') return;
    chair.gear = gear; chair.ready = ready; this.introduce(seat);
    if (!this.chairs.every((c) => c?.ready && c.post)) return;
    for (const c of this.chairs) { c!.judge = new Judge(c!.gear, this.terms); c!.ready = false; }
    this.round = 0; this.match.start(this.now, this.terms); this.announce();
  }
  /** Kural değişince ikisi de yeniden hazır olmalı. */
  private amend(terms: Terms): void {
    const { phase } = this.match; if ((phase !== 'lobby' && phase !== 'done') || sameTerms(terms, this.terms)) return;
    const reset = this.chairs.some((c) => c?.ready); this.terms = terms; this.rev++; for (const c of this.chairs) if (c) c.ready = false;
    this.tell(this.agreed(reset)); for (const s of SEATS) this.introduce(s);
  }
  private agreed(reset: boolean): ServerMsg { return { k: 'terms', terms: this.terms, owner: this.owner, rev: this.rev, reset }; }
  /** Süren maça dönen, iki elde de ne olduğunu öğrenir. */
  private show(post: Post): void { for (const seat of SEATS) { const c = this.chairs[seat]; if (c) post({ k: 'swap', seat, weapon: c.judge.weapon }); } }
  private peer(seat: Seat): Extract<ServerMsg, { k: 'peer' }> | null { const c = this.chairs[seat]; return c && { k: 'peer', name: c.name, gear: c.gear, ready: c.ready, present: !!c.post }; }
  private introduce(seat: Seat): void { const peer = this.peer(seat); if (peer) { this.chairs[other(seat)]?.post?.(peer); this.display({ ...peer, seat }); } }
  /** Yalnız izleyenlere. */ private display(m: ServerMsg): void { for (const post of this.watchers.values()) post(m); }
  private tell(m: ServerMsg): void { for (const c of this.chairs) c?.post?.(m); this.display(m); }
  private state(): ServerMsg {
    const { now, match: { phase, until, round, wins, last, winner, end, fighters } } = this;
    return { k: 'match', now, phase, left: until === Infinity ? -1 : Math.max(0, until - now), round, wins: [...wins], hp: [fighters[0].hp, fighters[1].hp], last, winner, end };
  }

  private announce(force = false): void {
    const { match, now } = this, { phase, until, round, wins } = match;
    let resumed = false;
    if (phase !== this.phase) {
      resumed = phase === 'count' && round === this.round;
      if (phase === 'count') { this.epoch++; this.blows.length = 0; }
      if (phase === 'fight') { for (const c of this.chairs) c?.judge.begin(now, round !== this.round); this.round = round; }
      this.phase = phase;
    }
    const key = `${phase} ${round} ${wins} ${until}`;
    if (!force && key === this.shown && now - this.shownAt < REPEAT) return;
    this.shown = key; this.shownAt = now;
    this.tell(this.state());
    // Kopmada yolda kalan değişim iki ekranda da düzelir.
    if (resumed) this.show((m) => this.tell(m));
  }
}

/** Büyünün etkisinin indiği an; oynatım buna göre hızlanır. */
export const impactOf = (id: string): number => ROWS[id]!.impactAt;
