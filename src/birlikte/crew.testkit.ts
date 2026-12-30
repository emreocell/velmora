/** Sınama: gerçek oyunlar bir arada. Her koltukta kör bir oyun ve bir robot, aralarında kötü hat. */
import type { Vector3 } from 'three';
import type { Terrain } from '../contracts';
import { createRng } from '../core/rng';
import { HillTerrain } from '../core/terrain';
import { flatland } from '../creatures/koruyucu/testkit';
import { Host } from '../net/host';
import { Gate } from '../net/hub';
import { MemoryWire, type Weather } from '../net/memory';
import type { PeerLink } from '../net/queue';
import { Bot } from './bot';
import { CoopClient } from './client';
import { openBlind, type Side, type Table } from './open';
import type { ClientMsg, Kind } from './protocol';
import { house } from './room';
import { ROUGH, STEP } from './wire.testkit';

/** Düz zemin ve hazır modeller. */
export const plain = (): Pick<Side, 'terrain' | 'places' | 'loadModel'> => {
  const { ctx } = flatland(), terrain = Object.assign(new HillTerrain(1), { heightAt: () => 0, waterAt: () => -Infinity, normalAt: (_x: number, _z: number, out: Vector3) => out.set(0, 1, 0) }) as Terrain; return { terrain, places: { anchor: () => ({ x: 300, z: -200 }) }, loadModel: ctx.loadModel };
};

export class Crew {
  now = 50;
  readonly tables: Table[] = [];
  readonly bots: Bot[] = [];
  private readonly wires: MemoryWire[] = [];
  private host!: Host<ClientMsg>;

  private constructor(private readonly rng = createRng(17), private readonly weather: Weather = ROUGH) {}
  static async gather(n: number, kind: Kind, weather?: Weather): Promise<Crew> {
    const c = new Crew(undefined, weather), clock = (): number => c.now, land = plain();
    for (let i = 0; i < n; i++) { const t = await openBlind({ client: new CoopClient(), clock, ...land, seed: 5 + i, hosting: () => i === 0 }); c.tables.push(t); c.bots.push(new Bot(t, c.rng.fork(`robot${i}`))); }
    c.host = new Host(new Gate(() => c.rng.next(), clock, house(c.tables[0]!.bout.keeper)), clock, 3); c.host.local.now = c.now;
    for (const [i, { bout: { client } }] of c.tables.entries()) {
      if (i === 0) client.join(c.host.local.a, '', 'Ada', c.now); else { const w = new MemoryWire(() => c.rng.next(), c.weather); w.now = c.now; c.wires.push(w); c.host.accept(w.b as unknown as PeerLink, c.tables[0]!.bout.client.code); client.join(w.a, c.tables[0]!.bout.client.code, `Konuk${i}`, c.now); }
      c.run(0.5);
    }
    c.tables[0]!.bout.client.choose(kind); c.run(0.5); await Promise.all(c.tables.map((t) => t.bout.lair.pack?.foe.prepare())); await new Promise((r) => { setTimeout(r); });
    for (let k = 0; k < 400 && c.tables.some((t) => t.bout.loading || !t.bout.lair.pack); k++) { await new Promise((r) => { setTimeout(r, 5); }); c.run(STEP); }
    return c;
  }
  ready(): void { for (const { bout: { client } } of this.tables) client.wear(client.gear, true); this.run(0.5); }
  run(seconds: number, done: () => boolean = () => false): void {
    for (let k = 0; k < Math.round(seconds / STEP) && !done(); k++) {
      this.now += STEP; for (const w of this.wires) w.advance(this.now); this.host?.step(); this.bots.forEach((b) => b.step(STEP)); for (const t of this.tables) t.game.advance(STEP);
    }
  }
  dispose(): void { for (const t of this.tables) t.game.dispose(); }
}
