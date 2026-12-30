/** Düellonun oturumu: oda aç, koda gir, robotla dene, hat kopunca geri dön. Sahne ve DOM bilmez; hattı ve robotun oyununu dışarıdan alır. */
import type { Rng } from '../contracts';
import type { Link } from '../net/link';
import type { Weather } from '../net/memory';
import type { Failure } from '../net/peer';
import { Host } from './host';
import { Bot, GENTLE } from './bot';
import { DuelClient, type DuelEvents } from './client';
import { LocalRoom } from './local';
import type { Table } from './open';
import type { Gear, Refusal } from './protocol';
import { USUAL, type Terms } from './terms';

/** `lost` geri dönülemedi, `silent` sunucu hiç karşılık vermedi. */
export type Trouble = Failure | Refusal | 'lost' | 'silent';
export interface Wiring {
  /** Doğrudan bağlantı yalnız arkadaş odasında yüklenir. */
  peers?: () => Promise<Pick<typeof import('../net/peer'), 'connect'>>;
  /** Açıkça ayarlanmışsa yedek sunucu. */ server: string; dial(url: string): Link;
  /** Robotun görünmeyen oyunu. */ rival(client: DuelClient, clock: () => number): Promise<Table>;
  /** Saniye. */ clock(): number; rng: Rng;
}
/** Kopan hat yeniden aranır: iki arama arası, bir aramanın süresi ve toplam sabır, sn. Sonuncusu sunucunun koltuğu beklettiği süredir. */
const REDIAL = 1.2, ATTEMPT = 5, GIVE_UP = 15;
/** Oda bu kadar gelmezse sunucu yok sayılır, sn. */
const PATIENCE = 8, PEER_PATIENCE = 25, NOTICE = 2;
/** Robotla aradaki hat: iyi bir ev bağlantısı. */
const HOME: Weather = { delay: 0.015, jitter: 0.003, loss: 0 };
/** Robot insan gibi biraz düşünüp hazır olur, sn. */
const THINK = { least: 0.8, most: 1.6 };
const ROBOT = 'Robot';
const ROBOT_GEARS: readonly Gear[] = [{ weapon: 'sword', spare: 'bow', element: 'fire', outfit: 'cirak' }, { weapon: 'bow', spare: 'sword', element: 'wind', outfit: 'cirak' }, { weapon: 'staff', spare: 'bow', element: 'frost', outfit: 'cirak' }];

interface Robot { client: DuelClient; table: Table; bot: Bot; seated: boolean; think: number; matches: number }

export class Session {
  readonly client = new DuelClient();
  /** Son sorun; yeni denemeyle silinir. */ trouble: Trouble | null = null;
  /** Odanın açılması ya da robot bekleniyor. */ waiting = false;
  /** `Bout.hooks` içine katılır. */
  readonly heard: DuelEvents = {
    room: () => this.seated(), no: (why) => this.refused(why), lost: () => this.dropped(),
    peer: r => { if (r.present && this.client.view.phase === 'pause') this.noticeUntil = this.now() + NOTICE; },
  };
  private host?: Host;
  private disconnect?: () => void;
  private attempt = 0;
  private noticeUntil = -Infinity;
  private room: LocalRoom | null = null;
  private robot: Robot | null = null;
  private askedAt = 0;
  private lostAt = -1;
  private dialAt = 0;
  private turn = 0;

  constructor(private readonly w: Wiring) {}

  readonly now = (): number => this.room?.now ?? this.w.clock();
  get direct(): boolean { return !this.w.server && !!this.w.peers; }
  get online(): boolean { return this.direct || !!this.w.server; }
  get restored(): boolean { return this.now() < this.noticeUntil; }
  /** Rakip robot. */ get practice(): boolean { return this.room !== null; }
  /** Hat koptu, geri dönmeye çalışılıyor. */ get broken(): boolean { return this.lostAt >= 0; }

  open(name: string, terms: Terms = USUAL): void { this.ask('', name, terms); }
  enter(code: string, name: string): void { this.ask(code, name); }
  /** Sunucusuz: aynı kurallar, karşıda robot. */
  async spar(name: string, terms: Terms = USUAL): Promise<void> {
    this.leave(); this.client.propose(terms); const { w } = this, turn = this.turn, room = this.room = new LocalRoom(Math.floor(w.rng.next() * 1e6), HOME); this.waiting = true; this.askedAt = this.now();
    room.join(this.client, '', name); const client = new DuelClient(); client.gear = ROBOT_GEARS[Math.floor(w.rng.next() * ROBOT_GEARS.length)]!;
    const table = await w.rival(client, room.clock); if (turn !== this.turn) { table.game.dispose(); return; }
    const bot = new Bot(table, room.rng.fork('robot'), GENTLE); table.bout.hooks = { cast: (c) => bot.sees(c) }; this.robot = { client, table, bot, seated: false, think: THINK.most, matches: 0 };
  }
  wear(gear: Gear, ready: boolean): void { this.client.wear(gear, ready); }
  /** Odanın kuralları; yalnız odayı kuran değiştirir. */ propose(terms: Terms): void { this.client.propose(terms); }
  again(): void { this.client.again(); }
  leave(): void {
    this.turn++; this.attempt++; this.client.leave();
    this.disconnect?.(); this.disconnect = this.host = undefined; this.noticeUntil = -Infinity;
    this.robot?.table.game.dispose(); this.robot = this.room = null; this.lostAt = -1; this.waiting = false; this.trouble = null;
  }

  /** Oyundan önce, her karede. */
  step(dt: number): void {
    if (this.room) { this.spare(this.room, dt); return; }
    this.host?.step();
    const now = this.now();
    if (this.broken) {
      if (now - this.lostAt > GIVE_UP) this.fail('lost'); else if (now >= this.dialAt) this.dial(this.client.code, this.client.name, now);
    } else if (this.waiting && now - this.askedAt > (this.direct ? PEER_PATIENCE : PATIENCE)) this.fail(this.direct ? 'peer-connect-failed' : 'silent');
  }

  private ask(code: string, name: string, terms?: Terms): void { this.leave(); if (terms) this.client.propose(terms); if (!this.online) return; this.waiting = true; this.askedAt = this.now(); this.dial(code, name, this.askedAt); }
  private dial(code: string, name: string, now: number): void {
    this.dialAt = now + ATTEMPT;
    if (this.direct) { this.peer(code, name); return; }
    let link: Link; try { link = this.w.dial(this.w.server); } catch { this.fail('silent'); return; }
    this.client.join(link, code, name, now);
  }
  private peer(code: string, name: string): void {
    const attempt = ++this.attempt;
    this.disconnect?.(); this.disconnect = undefined;
    if (!code) {
      const host = this.host = new Host(this.w.rng, this.w.clock);
      this.client.join(host.local.a, '', name, this.now());
      host.step();
      code = this.client.code;
    }
    const failed = (why: Failure): void => {
      if (attempt !== this.attempt || this.host && this.client.rival) return;
      if (this.broken) this.dialAt = this.now() + REDIAL;
      else this.fail(why);
    };
    void this.w.peers!().then(({ connect }) => {
      if (attempt !== this.attempt) return;
      this.disconnect = connect(code, link => {
        if (attempt !== this.attempt) return;
        if (this.host) this.host.accept(link, code);
        else this.client.join(link, code, name, this.now());
      }, failed);
    }).catch(() => failed('peer-connect-failed'));
  }
  private fail(why: Trouble): void { this.leave(); this.trouble = why; }
  private seated(): void { if (this.broken) this.noticeUntil = this.now() + NOTICE; this.waiting = false; this.lostAt = -1; this.trouble = null; }
  /** Dönerken odası silinmiş bulan için sözün aslı "geri dönülemedi"dir. */
  private refused(why: Refusal): void { this.fail(this.broken && why === 'missing' ? 'lost' : why); }
  private dropped(): void {
    if (this.host) { this.fail('closed'); return; }
    if (this.waiting) { this.fail(this.direct ? 'peer-connect-failed' : 'silent'); return; } if (!this.client.code) return;
    const now = this.now(); if (!this.broken) this.lostAt = now; this.dialAt = now + REDIAL;
  }

  private spare(room: LocalRoom, dt: number): void {
    room.step(dt); const { robot, client } = this; if (!robot) return; const { rng } = room;
    if (!robot.seated && client.inRoom) { robot.seated = true; room.join(robot.client, client.code, ROBOT); }
    const { phase } = robot.client.view, choosing = phase === 'lobby' || phase === 'done';
    if (!choosing) robot.think = rng.range(THINK.least, THINK.most); else if (robot.client.rival && !robot.client.ready && (robot.think -= dt) <= 0) robot.client.wear(phase === 'done' ? ROBOT_GEARS[++robot.matches % ROBOT_GEARS.length]! : robot.client.gear, true);
    robot.bot.step(dt); robot.table.game.advance(dt);
  }
}
