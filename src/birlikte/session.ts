/** Birlikte'nin oturumu: oda aç, koda gir, hat kopunca geri dön. Sunucu varsa oda ve koruyucu oradadır; yoksa ya da ulaşılamıyorsa oda açanın sekmesinde kurulur, bekçi onun oyunundaki koruyucudur. */
import type { Rng } from '../contracts';
import { Gate } from '../net/hub';
import { Host } from '../net/host';
import { Line, type Trouble, type Wire } from '../net/line';
import { MemoryWire, type Weather } from '../net/memory';
import type { PeerLink, Table } from '../net/queue';
import { ASIDE, PARTY } from './balance';
import { Bot } from './bot';
import { CoopClient, type CoopEvents } from './client';
import type { Table as Seated } from './open';
import type { ClientMsg, Gear, Kind, ServerMsg } from './protocol';
import { house, type Warden } from './room';

export type { Trouble } from '../net/line';
export interface CoopWire extends Wire {
  rng: Rng; /** Çekirdek hazır olduğunda vardır. */ warden(): Warden;
  /** Yoldaş robotun görünmeyen oyunu. */ companion(client: CoopClient, clock: () => number): Promise<Seated>;
}
/** Robotla aradaki hat: iyi bir ev bağlantısı. Saat sıfırdan başlamaz. */
const HOME: Weather = { delay: 0.015, jitter: 0.003, loss: 0 }, EPOCH = 100;
/** Robot biraz düşünüp hazır olur, sn. */
const THINK = 1.2, ROBOT = 'Robot', ROBOT_GEAR: Gear = { weapon: 'staff', outfit: 'cirak' };
/** Aynı sekmedeki deneme: kendi saati vardır, menü açıkken durur. */
interface Trial { now: number; wire?: MemoryWire; mate?: { table: Seated; bot: Bot; think: number } }

export class CoopSession extends Line<ClientMsg, ServerMsg> {
  readonly client = new CoopClient();
  /** Oyunun dinlediklerine katılır. */
  readonly heard: CoopEvents = { room: () => this.seated(), no: (why) => this.refused(why), lost: () => this.dropped() };

  private kind?: Kind;
  private trial: Trial | null = null;
  /** Sunucu var ama bu oda onsuz. */ private aside = false;
  /** Oda açmayı deniyor. */ private opening = false;

  constructor(protected override readonly w: CoopWire) { super(w); }
  protected override time(): number { return this.trial?.now ?? this.w.clock(); }
  override get direct(): boolean { return !!this.w.peers && (this.aside || !this.w.server); }
  /** Sunucu susarsa oda doğrudan kurulur; giriş ekranı bunu baştan söyler. */ override get exposed(): boolean { return !!this.w.peers; }
  /** Koruyucusu sunucuda yaşayan oda. */ get served(): boolean { return !this.direct && !this.trial; }
  /** Yoldaş robot. */ get practice(): boolean { return this.trial !== null; }

  protected preside(): Host<ClientMsg> { const { rng, warden } = this.w; return new Host(new Gate(() => rng.next(), this.now, house(warden(), this.kind), this.w.server ? ASIDE : undefined), this.now, PARTY.most - 1); }
  protected get met(): boolean { return this.client.company > 0; }
  protected override get table(): Table { return { app: 'arkadas-birlikte', channel: 'birlikte', most: PARTY.most, star: this.host ? 'host' : 'guest' }; }

  open(name: string, kind: Kind): void { this.leave(); this.kind = this.client.wish = kind; this.aside = false; this.opening = true; this.ask('', name); }
  enter(code: string, name: string): void { this.leave(); this.aside = code.startsWith(ASIDE); this.ask(code, name); }
  /** Sunucu oda açamadıysa oda bu sekmede kurulur. */
  protected override fail(why: Trouble): void {
    const again = this.opening && this.waiting && !this.direct && !!this.w.peers, { name } = this.client; super.fail(why);
    if (again) { this.trouble = null; this.aside = true; this.ask('', name); }
  }
  /** Ağsız: aynı oda, yanda robot. */
  async spar(name: string, kind: Kind): Promise<void> {
    this.leave(); const { w } = this, trial: Trial = this.trial = { now: EPOCH }; this.kind = kind; this.waiting = true; this.askedAt = this.now();
    const host = this.host = this.preside(); host.local.now = trial.now;
    this.client.join(host.local.a, '', name, trial.now); host.step();
    const client = new CoopClient(); client.gear = ROBOT_GEAR; client.building(true);
    const wire = trial.wire = new MemoryWire(() => w.rng.next(), HOME); wire.now = trial.now;
    host.accept(wire.b as unknown as PeerLink, this.client.code); client.join(wire.a, this.client.code, ROBOT, trial.now);
    const table = await w.companion(client, () => trial.now); if (this.trial !== trial) { table.game.dispose(); return; }
    if (client.code) void table.bout.arrange(kind);
    table.bout.beginScene();
    trial.mate = { table, bot: new Bot(table, w.rng.fork('robot')), think: THINK };
  }
  override leave(): void { super.leave(); this.opening = false; this.trial?.mate?.table.game.dispose(); this.trial = null; }
  override step(dt: number): void {
    const { trial } = this; if (trial) { trial.now += dt; trial.wire?.advance(trial.now); } super.step(dt); const { mate } = trial ?? {}; if (!mate || trial !== this.trial) return;
    const { client } = mate.table.bout; if (client.playing || mate.table.bout.loading) mate.think = THINK; else if (!client.ready && (mate.think -= dt) <= 0) { if (client.phase === 'lobby') client.wear(client.gear, true); else client.again(); }
    mate.bot.step(dt); mate.table.game.advance(dt);
  }
}
