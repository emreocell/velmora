/** Takım oyununun oturumu: sunucuda oda aç, koda gir, hat kopunca geri dön ya da bu sekmede robotlarla dene. Sahne ve DOM bilmez. */
import type { Rng } from '../contracts';
import type { Host } from '../net/host';
import { Line, type Wire } from '../net/line';
import { MemoryWire, type Weather } from '../net/memory';
import type { Table } from '../net/queue';
import { TeamClient, type TeamEvents } from './client';
import { teamHub, type TeamHub } from './hub';
import type { ClientMsg, Plan, ServerMsg } from './protocol';

export interface TeamWire extends Wire { rng: Rng }
/** Denemenin hattı: iyi bir ev bağlantısı. Saat sıfırdan başlamaz. */
const HOME: Weather = { delay: 0.015, jitter: 0.003, loss: 0 }, EPOCH = 100;
/** Sunucudaki odanın aynısı, bu sekmede; menü açıkken saati durur. */
interface Trial { now: number; hub: TeamHub; wire: MemoryWire }

export class TeamSession extends Line<ClientMsg, ServerMsg> {
  readonly client = new TeamClient();
  /** `Bout.hooks` içine katılır. */
  readonly heard: TeamEvents = { room: () => this.seated(), no: (why) => this.refused(why), lost: () => this.dropped() };
  private trial: Trial | null = null;

  constructor(protected override readonly w: TeamWire) { super(w); }
  protected override time(): number { return this.trial?.now ?? this.w.clock(); }
  /** Oda bu sekmede, ötekiler robot. */ get practice(): boolean { return this.trial !== null; }
  protected get met(): boolean { return true; }
  /** Takım oyunu yalnız sunucuda döner; tarayıcılar birbirine bağlanmaz. */
  protected preside(): Host<ClientMsg> { throw new Error('takım odası tarayıcıda kurulmaz'); }
  protected override get table(): Table { throw new Error('takım odası tarayıcıda kurulmaz'); }

  open(name: string, plan: Plan): void { this.leave(); this.client.propose(plan); this.ask('', name); }
  enter(code: string, name: string): void { this.leave(); this.ask(code, name); }
  /** Ağsız: aynı oda, aynı hakem, bütün öteki koltuklar robot. */
  spar(name: string, plan: Plan, seed = Math.floor(this.w.rng.next() * 1e6)): void {
    this.leave(); const rng = this.w.rng.fork(`deneme ${seed}`), trial: Trial = { now: EPOCH, hub: teamHub(() => rng.next(), () => trial.now), wire: new MemoryWire(() => rng.next(), HOME) }, { wire, hub } = trial; wire.now = EPOCH;
    wire.b.listen(hub.accept((t) => wire.b.send(t), () => wire.b.close())); this.trial = trial; this.waiting = true; this.askedAt = this.now(); this.client.propose({ ...plan, robots: true }); this.client.join(wire.a, '', name, this.now());
  }
  override leave(): void { super.leave(); this.trial = null; }
  override step(dt: number): void { const { trial } = this; if (trial) { trial.now += dt; trial.wire.advance(trial.now); trial.hub.tick(); } super.step(dt); }
}
