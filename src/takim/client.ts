/** Takım odasının istemci ucu: sahne ve DOM bilmez. Koltuk, can, skor ve hedef yalnız odadan gelir. */
import type { Weapon } from '../contracts';
import { HEALTH } from '../duel/balance';
import { Track } from '../duel/track';
import type { Refusal } from '../net/hub';
import { Speaker, type RoomMsg } from '../net/speaker';
import { SEND } from './balance';
import { DEFAULT_GEAR, MOST, USUAL_PLAN, VERSION, parseServer, readGear, unpack, type Cast, type ClientMsg, type Gear, type MatchView, type Member, type Plan, type Pose, type Row, type ServerMsg, type Struck } from './protocol';
import { sideOf, type Phase, type Side } from './rules';

export interface TeamEvents {
  room?(): void; /** Koltuklar, düzen ya da kendi yerim değişti. */ crew?(): void; match?(view: MatchView, was: MatchView): void; tally?(): void;
  cast?(seat: number, to: number, c: Cast): void; drop?(seat: number, n: number): void; struck?(m: Struck): void; dodged?(seat: number, from: number, n: number): void; deny?(n: number, mana: number): void;
  swap?(seat: number, weapon: Weapon): void; down?(seat: number, by: number, back: number): void; rise?(seat: number, safe: number): void;
  no?(why: Refusal): void; /** Hat koptu; aynı anahtarla dönülebilir. */ lost?(): void;
}
const lobby = (): MatchView => ({ phase: 'lobby', left: -1, score: [0, 0], hold: -1, winner: null, end: null, hp: [], back: [] });
/** Duruşlar toplu gelir: iki paketin arası öngörüyle değil bilinen yolla geçilsin diye bu kadar daha geriden izlenir, sn. */
const BATCH = SEND.every - 1 / 60;

export class TeamClient extends Speaker<ClientMsg, ServerMsg> {
  /** Oturduğum koltuk. */ seat = 0;
  plan: Plan = { ...USUAL_PLAN };
  gear: Gear = { ...DEFAULT_GEAR };
  ready = false;
  owner = true;
  crew: (Member | null)[] = [];
  view: MatchView = lobby();
  /** Evrenin bitiş anı (oda saati); sınırsızsa Infinity. */ until = Infinity;
  /** Düşenlerin kalkacağı an, oda saati. */ private readonly backAt: number[] = Array.from({ length: MOST }, () => 0);
  /** Kendi koltuğumunki de buradadır: rakiplerin çemberi benim yolumu izler. */ readonly tracks = Array.from({ length: MOST }, () => new Track());
  readonly arms: Weapon[] = Array.from({ length: MOST }, () => 'staff');
  result: { seconds: number; rows: Row[] } | null = null;
  events: TeamEvents = {};
  private busy = false;

  get side(): Side { return sideOf(this.seat); }
  get armed(): Weapon { return this.arms[this.seat]!; }
  get playing(): boolean { return this.view.phase === 'count' || this.view.phase === 'fight'; }
  get left(): number { return this.until === Infinity ? -1 : Math.max(0, this.until - this.server); }
  hp(seat: number): number { return this.view.hp[seat] ?? HEALTH; }
  up(seat: number): boolean { return this.hp(seat) > 0; }
  /** Düşenin dönüşüne kalan, sn. */ wait(seat: number): number { return this.up(seat) ? 0 : Math.max(0, this.backAt[seat]! - this.server); }

  protected readonly parse = parseServer;
  protected knock(code: string, name: string, key: string): ClientMsg { return { k: 'join', v: VERSION, code, name, key, ...(!code && { plan: this.plan }) }; }
  protected entering(): void {}
  protected seated(_: RoomMsg): void { this.wear(this.gear, this.ready); this.events.room?.(); }
  protected renewed(): void { for (const t of this.tracks) t.clear(); }
  protected refused(why: Refusal): void { this.events.no?.(why); }
  protected dropped(): void { this.events.lost?.(); }
  protected forget(): void { this.ready = false; this.owner = true; this.seat = 0; this.crew = []; this.view = lobby(); this.until = Infinity; this.result = null; this.renewed(); }

  /** Dövüşte giyilen bir sonraki doğuşta kuşanılır. */
  wear(gear: Gear, ready: boolean): void { this.gear = readGear(gear); this.ready = ready; this.send({ k: 'gear', gear: this.gear, ready: ready && !this.busy }); }
  again(): void { this.ready = true; if (!this.busy) this.send({ k: 'again' }); }
  /** Sahne kurulurken odaya hazır denmez. */
  building(on: boolean): void { if (on === this.busy) return; this.busy = on; if (this.inRoom && this.ready && !this.playing) this.wear(this.gear, true); }
  cross(side: Side): void { this.send({ k: 'side', side }); }
  /** Odadayken odaya sorulur, oda yokken açılacak odaya saklanır. */
  propose(plan: Plan): void { if (this.inRoom) this.send({ k: 'plan', plan }); else this.plan = plan; }

  swap(weapon: Weapon): void { this.arms[this.seat] = weapon; this.send({ k: 'swap', weapon, t: this.server }); }
  pose(p: Omit<Pose, 't'>): void { const pose = { k: 'pose' as const, t: this.stamp(), ...p }; this.tracks[this.seat]!.push(pose, pose.t); this.send(pose); }
  /** Atışı bildirir, sırasını döner; o sıra sonra `claim`de geçer. */
  cast(c: Omit<Cast, 'n' | 't'>): number { const n = ++this.shots; this.send({ k: 'cast', n, t: this.server, ...c }); return n; }
  claim(n: number, seat: number, share: number): void { this.send({ k: 'claim', n, seat, share, t: this.server }); }
  seen(seat: number, n: number, late: number): void { this.send({ k: 'seen', n, seat, late }); }
  dodge(roll: boolean): void { this.send({ k: 'dodge', t: this.server, roll }); }
  drop(n: number): void { this.send({ k: 'drop', n, t: this.server }); }

  protected take(m: ServerMsg): void {
    const { events, view } = this;
    switch (m.k) {
      case 'crew': {
        const me = m.seats[m.you]; this.plan = m.plan; this.owner = m.owner === m.you; this.seat = m.you; this.crew = m.seats; if (!this.busy) this.ready = me?.ready ?? false;
        // Robotlar sayım başlayınca tanıtılır; dövüşte silahı `swap` ve `rise` söyler.
        if (view.phase !== 'fight') m.seats.forEach((s, i) => { if (s) this.arms[i] = s.gear.weapon; }); events.crew?.(); return;
      }
      case 'match': {
        const was = view, { k: _k, now, ...next } = m; this.view = next; this.until = m.left < 0 ? Infinity : now + m.left; m.back.forEach((b, s) => { this.backAt[s] = now + b; });
        if (m.phase === 'count' && was.phase !== 'count') { this.ready = false; this.result = null; } events.match?.(this.view, was); return;
      }
      case 'bodies': for (const b of m.b) if (b[0] !== this.seat) this.tracks[b[0]]!.push(unpack(b, m.now), this.server + BATCH); return;
      case 'cast': events.cast?.(m.seat, m.to, m); return;
      case 'drop': events.drop?.(m.seat, m.n); return;
      case 'struck': view.hp[m.seat] = m.hp; events.struck?.(m); return;
      case 'dodged': events.dodged?.(m.seat, m.from, m.n); return;
      case 'deny': events.deny?.(m.n, m.mana); return;
      case 'swap': this.arms[m.seat] = m.weapon; events.swap?.(m.seat, m.weapon); return;
      case 'down': view.hp[m.seat] = 0; view.back[m.seat] = m.back; this.backAt[m.seat] = this.server + m.back; events.down?.(m.seat, m.by, m.back); return;
      case 'rise': view.hp[m.seat] = HEALTH; view.back[m.seat] = 0; this.tracks[m.seat]!.clear(); this.arms[m.seat] = this.wornBy(m.seat); events.rise?.(m.seat, m.safe); return;
      case 'tally': this.result = { seconds: m.seconds, rows: m.rows }; events.tally?.(); return;
    }
  }
  private wornBy(seat: number): Weapon { return seat === this.seat ? this.gear.weapon : this.crew[seat]?.gear.weapon ?? 'staff'; }
  /** Takımın düşürme ya da mühür puanı. */
  scoreOf(side: Side): number { return this.view.score[side]; }
}
export type { Phase };
