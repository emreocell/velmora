/** Gerçek istemciler, bellek hattı ve tek kapı: sahnesiz, duvar saatsiz takım odası. */
import { createRng } from '../core/rng';
import type { Triple } from '../duel/protocol';
import { CALM, MemoryWire, type Weather } from '../net/memory';
import { TEAM } from './balance';
import { TeamClient } from './client';
import { teamHub, type TeamHub } from './hub';
import { USUAL_PLAN, type Plan } from './protocol';
import { homeOf } from './spots';

const STILL: Triple = [0, 0, 0], STEP = 1 / 40;

export class Crowd {
  now = 100;
  readonly clients: TeamClient[] = [];
  readonly wires: MemoryWire[] = [];
  /** Kapının geri çevirdikleri; bellek hattı kapanırken yoldaki sözü siler, burada kalır. */ readonly refused: string[] = [];
  readonly hub: TeamHub;
  /** Her istemcinin durduğu yer; yoksa koltuğunun doğuşu. */ readonly at: (Triple | undefined)[] = [];
  readonly plan: Plan;
  private readonly rng;
  constructor(seed = 1, plan: Plan = USUAL_PLAN, most?: number) { this.plan = plan; this.rng = createRng(seed); this.hub = teamHub(this.rng.next, () => this.now, most); }

  /** `i`. istemci odaya girer ya da aynı anahtarla döner. */
  enter(i: number, weather: Weather = CALM, code = this.clients[0]?.code ?? ''): TeamClient {
    const client = this.clients[i] ??= new TeamClient(), wire = this.wires[i] = new MemoryWire(this.rng.next, weather); wire.now = this.now; if (!code) client.propose(this.plan);
    wire.b.listen(this.hub.accept((t) => { const m = JSON.parse(t) as { k: string; why?: string }; if (m.k === 'no') this.refused.push(m.why!); wire.b.send(t); },() => wire.b.close())); client.join(wire.a, code, `Kişi ${i}`, this.now); this.run(0.2); return client;
  }
  /** Vedalaşıp çıkar. */
  part(i: number): void { this.clients[i]!.bye(); this.run(0.2); this.clients[i]!.leave(); }
  step(dt = STEP): void {
    this.now += dt;
    this.clients.forEach((c, i) => { c.update(this.now, dt); if (c.playing && c.due && c.up(c.seat)) c.pose({ p: this.place(i), v: STILL, r: STILL, mode: 0, f: 0, act: '', an: 0, load: '', lt: 0 }); });
    for (const w of this.wires) w.advance(this.now); this.hub.tick(); for (const w of this.wires) w.advance(this.now);
  }
  place(i: number): Triple { const { seat, plan } = this.clients[i]!, home = homeOf(plan.arena, seat, plan.people); return this.at[i] ?? [home.x, 0, home.z]; }
  run(seconds: number, each?: () => void): void { for (let k = 0; k < Math.round(seconds / STEP); k++) { this.step(); each?.(); } }
  /** `n` kişi girer, hazır olur, sayım biter. */
  fight(n: number): void { for (let i = 0; i < n; i++) this.enter(i); for (const c of this.clients) c.wear(c.gear, true); this.run(TEAM.count + 0.5); }
  cast(i: number, id: string, a: Triple): number { return this.clients[i]!.cast({ id, seed: 1, o: this.place(i), a, d: [0, 0, -1], pw: 1 }); }
}
