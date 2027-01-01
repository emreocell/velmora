/** Düellonun oturumu: oda aç, koda gir, robotla dene, hat kopunca geri dön. Sahne ve DOM bilmez; hattı ve robotun oyununu dışarıdan alır. */
import type { Rng } from '../contracts';
import { Line, type Wire } from '../net/line';
import type { Weather } from '../net/memory';
import { CUP_TABLE, DUEL_TABLE, type Table as Net } from '../net/queue';
import { Host } from './host';
import { Bot, GENTLE } from './bot';
import { DuelClient, type DuelEvents } from './client';
import { LocalRoom } from './local';
import type { Table } from './open';
import type { ClientMsg, Gear, ServerMsg } from './protocol';
import { MOST_WATCHERS } from './protocol';
import { ARENAS, USUAL, type Terms } from './terms';

export type { Trouble } from '../net/line';
export interface Wiring extends Wire {
  /** Robotun görünmeyen oyunu. */ rival(client: DuelClient, clock: () => number): Promise<Table>;
  rng: Rng;
}
/** Robotla aradaki hat: iyi bir ev bağlantısı. */
const HOME: Weather = { delay: 0.015, jitter: 0.003, loss: 0 };
/** Robot insan gibi biraz düşünüp hazır olur, sn. */
const THINK = { least: 0.8, most: 1.6 };
const ROBOT = 'Robot';
const ROBOT_GEARS: readonly Gear[] = [{ weapon: 'sword', spare: 'bow', element: 'fire', outfit: 'cirak' }, { weapon: 'bow', spare: 'sword', element: 'wind', outfit: 'cirak' }, { weapon: 'staff', spare: 'bow', element: 'frost', outfit: 'cirak' }];

interface Robot { client: DuelClient; table: Table; bot: Bot; seated: boolean; think: number; matches: number }

export class Session extends Line<ClientMsg, ServerMsg> {
  readonly client = new DuelClient();
  /** `Bout.hooks` içine katılır. */
  readonly heard: DuelEvents = {
    room: () => this.seated(), no: (why) => this.refused(why), lost: () => this.parted(),
    peer: r => { if (r.present && this.client.view.phase === 'pause') this.notice(); },
  };
  private room: LocalRoom | null = null;
  private robot: Robot | null = null;
  private turn = 0;
  /** Turnuva maçı: izleyenlere de açık. */ private cup = false;

  constructor(protected override readonly w: Wiring) { super(w); }

  protected override time(): number { return this.room?.now ?? this.w.clock(); }
  /** Rakip robot. */ get practice(): boolean { return this.room !== null; }
  protected override get table(): Net { const role = this.host ? 'host' : 'guest'; return this.cup ? { ...CUP_TABLE, star: role } : { ...DUEL_TABLE, seat: role }; }
  protected preside(): Host { return new Host(this.w.rng, this.w.clock, this.cup ? MOST_WATCHERS : 0); }
  protected get met(): boolean { return this.client.rival !== null; }

  open(name: string, terms: Terms = USUAL, cup = false): void { this.leave(); this.cup = cup; this.client.propose(terms); this.ask('', name); }
  /** Rakip bulununca: her zamanki kurallar, rastgele bir arena. */ roam(name: string): void { this.open(name, { ...USUAL, arena: ARENAS[Math.floor(this.w.rng.next() * ARENAS.length)]! }); }
  enter(code: string, name: string, cup = false): void { this.leave(); this.cup = cup; this.ask(code, name); }
  /** Turnuvada başkalarının maçına yalnız izlemeye girer. */
  watch(code: string, name: string): void { this.leave(); this.cup = this.client.watching = true; this.ask(code, name); }
  /** Yenilenen sayfa, sakladığı anahtarla maçtaki koltuğuna döner. */
  resume(code: string, key: string, name: string): void { this.leave(); this.cup = true; Object.assign(this.client, { code, key }); this.ask(code, name); }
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
  override leave(): void { this.turn++; super.leave(); this.cup = false; this.robot?.table.game.dispose(); this.robot = this.room = null; }
  override step(dt: number): void { if (this.room) this.spare(this.room, dt); else super.step(dt); }

  /** Odayı açan vedalaşıp gittiyse oda bitmiştir: aranmaz, biten maçın sonucu ekranda kalır. */
  private parted(): void {
    const { client: { rival, first, watching, view }, direct } = this, host = watching ? first : rival; if (this.practice || !direct || this.hosting || !host || host.present) { this.dropped(); return; }
    if (view.phase !== 'done') this.refused('closed');
  }
  private spare(room: LocalRoom, dt: number): void {
    room.step(dt); const { robot, client } = this; if (!robot) return; const { rng } = room;
    if (!robot.seated && client.inRoom) { robot.seated = true; room.join(robot.client, client.code, ROBOT); }
    const { phase } = robot.client.view, choosing = phase === 'lobby' || phase === 'done';
    if (!choosing) robot.think = rng.range(THINK.least, THINK.most); else if (robot.client.rival && !robot.client.ready && (robot.think -= dt) <= 0) robot.client.wear(phase === 'done' ? ROBOT_GEARS[++robot.matches % ROBOT_GEARS.length]! : robot.client.gear, true);
    robot.bot.step(dt); robot.table.game.advance(dt);
  }
}
