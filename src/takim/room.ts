/** Takım odası: kişiler, koltuklar, robotlar ve vuruşların hesabı. Yetki buradadır; istemciler yalnız bildirir. Ad dışında kişisel bilgi tutmaz. */
import { createRng } from '../core/rng';
import { FIELDS, mightIn, type Spot } from '../duel/arena/fields';
import { BLOWS } from '../duel/balance';
import { Judge } from '../duel/judge';
import { USUAL, type Terms } from '../duel/terms';
import type { Weapon } from '../contracts';
import type { HouseRoom, Post, Refusal } from '../net/hub';
import { KEEP_SEAT, RETURN, SEND, TEAM } from './balance';
import { Bot, type Eyes } from './bot';
import { Tab, preyOf } from './judge';
import { USUAL_PLAN, pack, plainGear, type ClientMsg, type Gear, type Packed, type Plan, type Pose, type ServerMsg } from './protocol';
import { Clash, sideOf, type Phase, type Side } from './rules';
import { homeOf, onSeal } from './spots';

type Say = (m: ServerMsg) => void;
/** Odaya giren kişi. `seat` oturduğu ya da kopunca saklanan koltuktur. */
interface Person { readonly ticket: number; readonly key: string; name: string; gear: Gear; ready: boolean; post: Say | null; seat: number; goneAt: number; /** Her koltuktan yollanan son duruşun anı. */ sent: number[]; packets: number }
interface Chair { who: Person | null; bot: Bot | null; /** Robotun gördükleri; ilk adımında kurulur. */ eyes: Eyes | null; judge: Judge; gear: Gear; /** Doğduğu yer: ilk duruş buraya yakın değilse alınmaz. */ anchor: Spot | null; readonly tabs: Map<number, Tab>; packed: Packed | null; packedAt: number }
/** Vurulanın ekranındaki an gelene dek bekleyen vuruş. */
interface Blowing { earliest: number; from: number; seat: number; tab: Tab; n: number; id: string; share: number; screen: number; by: number; dir: [number, number] }

/** Vurulandan haber en çok bu kadar beklenir; ekranı atandan en çok bu kadar geri sayılır, sn. Düellonunkilerle aynıdır. */
const PATIENCE = 0.6, MOST_LATE = 0.4;
/** Sersem kişinin yoldaki atışı için pay, sn; bir koltuğun hesabı tutulan atış sayısı. */
const GRACE = 0.15, TABS = 48;

export class Room implements HouseRoom<ClientMsg> {
  /** Her yeni dövüşte ilerler. */ epoch = 0;
  touchedAt: number;
  readonly clash = new Clash();
  plan: Plan;
  private readonly people: Person[] = [];
  private chairs: Chair[] = [];
  private readonly blows: Blowing[] = [];
  private readonly code: string;
  private readonly seed: number;
  private terms: Terms;
  private tickets = 0;
  private robots = 0;
  private now: number;
  private began = 0;
  private phase: Phase = 'lobby';
  private shown = '';
  private shownAt = -Infinity;
  private sentAt = -Infinity;
  private readonly inside: boolean[] = [];

  constructor(code: string, seed: number, now: number, plan: Plan = USUAL_PLAN) { this.code = code; this.seed = seed; this.now = this.touchedAt = now; this.plan = plan; this.terms = termsOf(plan); this.furnish(); }

  get empty(): boolean { return this.people.every((p) => !p.post); }
  get playing(): boolean { return this.clash.phase === 'count' || this.clash.phase === 'fight'; }
  /** Odayı kuran; o giderse sıradaki. */ private get owner(): Person | undefined { return this.people.find((p) => p.post); }

  /** Dönen sayı kişinin biletidir. `key` ile gelen saklanan koltuğuna döner. */
  join(name: string, key: string, fresh: string, post: Post, now: number): number | Refusal {
    this.now = this.touchedAt = now; const say = post as Say, mine = key ? this.people.find((p) => p.key === key) : undefined;
    if (!mine) for (const p of [...this.people]) if (!p.post && !this.playing) this.forget(p);
    const seat = mine ? mine.seat : this.vacancy(); if (seat < 0) return 'full';
    const who: Person = mine ?? { ticket: this.tickets++, key: fresh, name, gear: plainGear(), ready: false, post: null, seat, goneAt: 0, sent: [], packets: 0 };
    if (!mine) this.people.push(who); who.post?.({ k: 'no', why: 'closed' }); who.post = say; who.sent = [];
    const chair = this.chairs[seat]!; if (chair.who !== who) { chair.who = who; chair.bot = null; } if (this.playing) this.bench(seat);
    say({ k: 'room', code: this.code, seat: who.ticket, seed: this.seed, key: who.key, now }); this.introduce(); say(this.view()); if (this.playing) this.chairs.forEach((c, s) => say({ k: 'swap', seat: s, weapon: c.judge.weapon })); if (this.clash.phase === 'done') say(this.tally());
    return who.ticket;
  }
  /** Dövüşte gidenin bedenini robot sürdürür; kopanın koltuğu saklanır, vedalaşanınki saklanmaz. */
  leave(ticket: number, now: number, post: Post, polite: boolean): void {
    const who = this.people.find((p) => p.ticket === ticket); if (!who || who.post !== post) return;
    this.now = this.touchedAt = now; who.post = null; who.ready = false; who.goneAt = now; const chair = this.chairs[who.seat]!;
    if (this.playing && chair.who === who) { chair.who = null; this.enlist(who.seat); } if (polite || !this.playing) this.forget(who);
    this.introduce(); this.start();
  }

  receive(ticket: number, m: ClientMsg, now: number, wait = 0): void {
    const who = this.people.find((p) => p.ticket === ticket); if (!who?.post) return; this.now = this.touchedAt = now;
    switch (m.k) {
      case 'ping': who.post({ k: 'pong', t: m.t, now }); return;
      case 'gear': who.gear = m.gear; who.ready = m.ready && !this.playing; this.introduce(); this.start(); return;
      case 'again': if (this.clash.phase === 'done') { who.ready = true; this.introduce(); this.start(); } return;
      case 'side': if (!this.playing) this.cross(who, m.side); return;
      case 'plan': if (!this.playing && who === this.owner) this.arrange(m.plan); return;
      default: this.act(who.seat, m, wait);
    }
  }

  tick(now: number): void {
    this.now = now; const { clash } = this; if (this.empty) { clash.freeze(now); return; }
    if (this.people.some((p) => !p.post && now - p.goneAt > KEEP_SEAT)) for (const p of [...this.people]) if (!p.post && now - p.goneAt > KEEP_SEAT) this.forget(p);
    if (clash.phase === 'fight') { this.settle(now); this.chairs.forEach((c, s) => { if (c.bot && clash.up(s)) c.bot.step(now, c.eyes ??= this.eyes(s)); }); this.survey(); } else this.blows.length = 0;
    clash.tick(now, this.inside); if (clash.phase !== this.phase) this.turn();
    for (const s of clash.risen) { this.seat(s); this.tell({ k: 'rise', seat: s, safe: RETURN.safe }); }
    if (this.playing && now - this.sentAt >= SEND.every) { this.sentAt = now; for (const p of this.people) if (p.post) this.relay(p); }
    this.announce();
  }

  // --- dövüş ---

  /** Oyuncunun da robotun da sözü buradan geçer. Kabul edilen atışta ve değişimde doğru döner. */
  private act(seat: number, m: ClientMsg, wait = 0): boolean {
    const { clash, now } = this, chair = this.chairs[seat]!, { judge } = chair, live = clash.phase === 'fight';
    switch (m.k) {
      case 'swap': { const done = judge.swap(m.weapon, m.t, now); if (done) this.tell({ k: 'swap', seat, weapon: m.weapon }, seat); else chair.who?.post?.({ k: 'swap', seat, weapon: judge.weapon }); return done; }
      case 'pose': return this.playing && this.home(chair, m) && judge.place(m, now);
      case 'dodge': judge.dodge(m.t, m.roll, now); return true;
      case 'drop': if (judge.drop(m.n, m.t, now)) this.tell({ k: 'drop', n: m.n, seat }, seat); return true;
      case 'seen': { const tab = this.chairs[m.seat]?.tabs.get(m.n); if (tab) tab.late[seat] = Math.min(MOST_LATE, m.late); return true; }
      case 'cast': {
        const shot = live && clash.up(seat) && !clash.stunned(seat, judge.when(m.t, now) - GRACE) ? judge.cast(m, now, ...this.chairs.map((c) => (c === chair ? undefined : c.judge))) : null;
        if (!shot) { chair.who?.post?.({ k: 'deny', n: m.n, mana: Math.round(judge.mana) }); return false; }
        const to = preyOf(shot.cast, this.chairs.map((c, s) => (sideOf(s) !== sideOf(seat) && clash.up(s) ? c.judge : null))); clash.expose(seat);
        chair.tabs.set(m.n, new Tab(to)); if (chair.tabs.size > TABS) chair.tabs.delete(chair.tabs.keys().next().value!);
        this.tell({ k: 'cast', seat, to, ...shot.cast }, seat); this.chairs.forEach((c, s) => { if (c.bot && sideOf(s) !== sideOf(seat) && (to < 0 || to === s)) c.bot.warned(m.id, now); }); return true;
      }
      case 'claim': return live && this.claim(seat, m, wait);
      default: return false;
    }
  }
  /** Vuruş yalnız ayaktaki rakibe yazılır; çemberin gerçekten kovaladığı bedene göre bakılır. */
  private claim(seat: number, m: Extract<ClientMsg, { k: 'claim' }>, wait: number): boolean {
    const { chairs, clash, now } = this, { judge, tabs } = chairs[seat]!, victim = chairs[m.seat], tab = tabs.get(m.n); if (!victim || !tab || sideOf(m.seat) === sideOf(seat) || !clash.up(m.seat)) return false;
    const share = judge.claim(m.n, m.share, m.t, victim.judge, now, { purse: tab.purse(m.seat), prey: tab.to < 0 ? null : chairs[tab.to]!.judge }); if (!share) return false;
    const a = judge.pose!.p, b = victim.judge.pose!.p, far = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    this.blows.push({ earliest: now + wait, from: seat, seat: m.seat, tab, n: m.n, id: judge.shots.get(m.n)!.cast.id, share, screen: judge.when(m.t, now) + (tab.late[m.seat] ?? 0), by: now + PATIENCE, dir: [(b[0] - a[0]) / far, (b[2] - a[2]) / far] }); return true;
  }
  /** Hat sıralıdır: vurulandan `screen` anından yeni bir durum geldiyse ondan önceki kaçınma da gelmiştir. */
  private settle(now: number): void {
    const { clash, chairs, terms } = this;
    for (let i = 0; i < this.blows.length; i++) {
      const b = this.blows[i]!, { judge } = chairs[b.seat]!; if (now < b.earliest || ((judge.pose?.t ?? -Infinity) < b.screen && now < b.by)) continue;
      this.blows.splice(i--, 1); if (!clash.up(b.seat)) continue;
      if (judge.dodged(b.screen)) { this.tell({ k: 'dodged', n: b.n, seat: b.seat, from: b.from }); continue; }
      const blow = BLOWS[b.id]!, s = clash.strike(b.seat, b.from, blow, b.share, now, mightIn(terms, blow.weapon) * b.tab.part(b.seat)); if (!s) continue;
      this.tell({ k: 'struck', seat: b.seat, from: b.from, n: b.n, id: b.id, ...s, dir: b.dir, now }); if (s.hp <= 0) this.tell({ k: 'down', seat: b.seat, by: b.from, back: clash.wait(b.seat, now) });
    }
  }
  private home(chair: Chair, { p }: Pose): boolean { const { anchor } = chair; if (!anchor) return true; if (Math.hypot(p[0] - anchor.x, p[2] - anchor.z) > RETURN.near) return false; chair.anchor = null; return true; }
  private survey(): void {
    const { heightAt } = FIELDS[this.plan.arena];
    this.chairs.forEach((c, s) => { const { pose } = c.judge; this.inside[s] = !!pose && onSeal(pose.p, heightAt(pose.p[0], pose.p[2])); });
  }
  private eyes(seat: number): Eyes {
    const { chairs, clash } = this, chair = chairs[seat]!;
    return { people: chairs.length, mana: () => chair.judge.mana, pose: (s) => (clash.up(s) ? chairs[s]?.judge.pose ?? null : null), say: (m) => this.act(seat, m) };
  }

  // --- koltuk ---

  private furnish(): void { this.chairs = Array.from({ length: this.plan.people }, () => ({ who: null, bot: null, eyes: null, judge: new Judge(plainGear(), this.terms), gear: plainGear(), anchor: null, tabs: new Map<number, Tab>(), packed: null, packedAt: -1 })); }
  /** Boş ya da saklanmayan robotlu koltuk; insanı az olan takım önde. */
  private vacancy(): number {
    const kept = new Set(this.people.map((p) => p.seat)), count = [0, 0]; for (const p of this.people) count[sideOf(p.seat)]!++;
    let best = -1; this.chairs.forEach((c, s) => { if (!c.who && !kept.has(s) && (best < 0 || count[sideOf(s)]! < count[sideOf(best)]!)) best = s; }); return best;
  }
  private forget(who: Person): void { const at = this.people.indexOf(who); if (at >= 0) this.people.splice(at, 1); const chair = this.chairs[who.seat]; if (chair?.who === who) chair.who = null; }
  /** Koltuğu robot sürdürür; `now` ortasında devralıyorsa beden durduğu yerden yürür. */
  private enlist(seat: number): void {
    const chair = this.chairs[seat]!, { plan } = this, bot = chair.bot = new Bot(seat, plan.arena, plan.kind, createRng(this.seed).fork(`robot ${this.robots++}`)), pose = chair.judge.pose;
    if (this.clash.phase === 'fight' && this.clash.up(seat)) { bot.rise(pose ? { x: pose.p[0], z: pose.p[2], yaw: pose.r[0] } : homeOf(plan.arena, seat, plan.people), this.now, chair.judge.weapon); chair.anchor = null; }
  }
  private bench(seat: number): void { this.clash.bench(seat, RETURN.late); this.tell({ k: 'down', seat, by: -1, back: RETURN.late }); }
  /** Koltuk kendi yerinde, dolu mana ve temiz hesapla başlar. */
  private seat(seat: number): void {
    const { plan, now } = this, chair = this.chairs[seat]!, spot = homeOf(plan.arena, seat, plan.people); chair.gear = chair.bot?.gear ?? chair.who?.gear ?? chair.gear;
    chair.judge = new Judge(chair.gear, this.terms); chair.judge.begin(now, true); chair.tabs.clear(); chair.anchor = spot; chair.bot?.rise(spot, now);
  }
  private cross(who: Person, side: Side): void {
    if (sideOf(who.seat) === side) return; const to = this.chairs.findIndex((c, s) => sideOf(s) === side && !c.who); if (to < 0) { this.introduce(); return; }
    this.chairs[who.seat]!.who = null; this.chairs[to]!.who = who; who.seat = to; who.ready = false; this.introduce();
  }
  /** Düzen değişince herkes yeniden hazır olmalı; sığmayan düzen kabul edilmez. */
  private arrange(plan: Plan): void {
    if (this.people.length > plan.people) { this.introduce(); return; } this.plan = plan; this.terms = termsOf(plan); this.furnish(); if (this.clash.phase === 'done') { this.clash.reset(); this.phase = 'lobby'; }
    for (const p of this.people) if (p.seat < plan.people) this.chairs[p.seat]!.who = p;
    for (const p of this.people) if (p.seat >= plan.people) { const same = this.chairs.findIndex((c, s) => !c.who && sideOf(s) === sideOf(p.seat)); p.seat = same >= 0 ? same : this.chairs.findIndex((c) => !c.who); this.chairs[p.seat]!.who = p; }
    for (const p of this.people) p.ready = false; this.introduce(); this.announce(true);
  }
  private start(): void {
    const here = this.people.filter((p) => p.post); if (this.playing || !here.length || here.some((p) => !p.ready)) return;
    for (const p of [...this.people]) if (!p.post) this.forget(p); if (!this.plan.robots && this.chairs.some((c) => !c.who)) return;
    this.epoch++; this.blows.length = 0; this.inside.length = 0; this.phase = 'count'; this.clash.start(this.now, this.plan.kind, this.plan.people);
    this.chairs.forEach((c, s) => { c.bot = null; if (!c.who) this.enlist(s); this.seat(s); }); for (const p of this.people) { p.ready = false; p.sent = []; } this.announce(true); this.introduce();
  }
  /** Evre değişti: dövüş temiz hesapla başlar, bitince sonuç duyurulur. */
  private turn(): void {
    this.phase = this.clash.phase;
    if (this.phase === 'fight') { this.began = this.now; this.chairs.forEach((_, s) => this.seat(s)); }
    if (this.phase === 'done') { this.blows.length = 0; for (const p of [...this.people]) { p.ready = false; if (!p.post) this.forget(p); } this.chairs.forEach((c) => { c.bot = null; }); this.announce(true); this.introduce(); this.tell(this.tally()); }
  }

  // --- söz ---

  private introduce(): void {
    const { plan, owner } = this, seats = this.chairs.map(({ who, bot }) => (who ? { name: who.name, gear: who.gear, ready: who.ready, bot: false } : bot ? { name: '', gear: bot.gear, ready: true, bot: true } : null));
    for (const p of this.people) p.post?.({ k: 'crew', plan, owner: owner?.seat ?? -1, you: p.seat, seats });
  }
  /** Uzak beden seyrek gider; yeni duruşu olmayan hiç gitmez. */
  private relay(who: Person): void {
    const { chairs, now } = this, mine = chairs[who.seat]!.judge.pose?.p, b: Packed[] = [], turn = who.packets++;
    chairs.forEach((c, s) => {
      const { pose } = c.judge; if (s === who.seat || !pose || pose.t === who.sent[s]) return;
      const far = mine ? Math.hypot(pose.p[0] - mine[0], pose.p[2] - mine[2]) : 0, every = far > SEND.farther ? SEND.fartherIn : far > SEND.far ? SEND.farIn : 1; if ((turn + s) % every) return;
      if (c.packedAt !== now || !c.packed) { c.packed = pack(s, pose, now); c.packedAt = now; } who.sent[s] = pose.t; b.push(c.packed);
    });
    if (b.length) who.post!({ k: 'bodies', now, b });
  }
  private view(): ServerMsg {
    const { clash, now } = this, { phase, until, score, hold, winner, end } = clash;
    return { k: 'match', now, phase, left: until === Infinity ? -1 : Math.max(0, until - now), score: [round(score[0]), round(score[1])], hold, winner, end, hp: clash.fighters.map((f) => f.hp), back: clash.fighters.map((_, s) => round(clash.wait(s))) };
  }
  private announce(force = false): void {
    const { clash, now } = this, key = `${clash.phase} ${Math.floor(clash.score[0])} ${Math.floor(clash.score[1])} ${clash.hold}`; if (!force && key === this.shown && now - this.shownAt < TEAM.repeat) return;
    this.shown = key; this.shownAt = now; this.tell(this.view());
  }
  private tally(): ServerMsg { return { k: 'tally', seconds: round(this.now - this.began), rows: this.clash.deeds.map((d, seat) => ({ seat, name: this.chairs[seat]!.who?.name ?? '', dealt: d.dealt, downs: d.downs, falls: d.falls, held: round(d.held) })) }; }
  private tell(m: ServerMsg, but = -1): void { for (const p of this.people) if (p.seat !== but) p.post?.(m); }

  /** Sınama ve yük ölçümü için: koltuktaki hakem, elindeki ve robot olup olmadığı. */
  peek(seat: number): { judge: Judge; weapon: Weapon; bot: boolean } { const c = this.chairs[seat]!; return { judge: c.judge, weapon: c.judge.weapon, bot: c.bot !== null }; }
}

const round = (x: number): number => Math.round(x * 10) / 10;
/** Takım oyununda kurallar sabittir; yalnız arena değişir. */
export const termsOf = ({ arena }: Plan): Terms => ({ ...USUAL, arena, wins: 1 });
