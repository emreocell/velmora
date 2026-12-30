import { Group } from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import type { Foe, SpawnOrder, Spawner } from '../../game/foe';
import { BREEDS, Elite, eliteOf } from './elite';
import { Encounter, kinds, type Creature, type Kind } from './encounter';
import { Effects } from './stagecraft';
import { loadView } from './view';

/** Türden aynı anda sahnede olabilecek en çok birim: hikâyenin sürüsü ve yabanın en kalabalık hâli. */
const ROOM: Record<Kind, number> = { 'ink-hound': 10, 'shell-back': 6, whisper: 7, 'bell-warden': 4, 'ice-fish': 8, 'ember-crow': 7 };
/** Türden aynı anda gezebilecek seçkin; komşu iki hücre aynı türden olabilir. */
const ELITES = 2;
/** Seçkinin yanındaki küçük iki üç vuruşluktur; kabuklunun taşı canının yerini tutar. */
const FRAIL = 28, ARMORED = 14;
/** Seçkinin sesi aynı türün daha kalını ve yükseğidir. */
const DEEP = { gain: 1.35, rate: 0.76 }, PLAIN = { gain: 1, rate: 1 };
const isKind = (kind: string): kind is Kind => kind in ROOM;
const said = (c: Creature): string => c.form.replace('-', '_');
const tone = (c: Creature): typeof PLAIN => (c instanceof Elite ? DEEP : PLAIN);

/** Akıştan doğan küçük yaratıkların havuzu. Bütün birimler ve boyaları önceden hazırlanır; doğurma yalnız yer değiştirir. */
export class Den implements System, Spawner {
  readonly id = 'yaratiklar';
  private pack!: Encounter;
  private view: Awaited<ReturnType<typeof loadView>> | null = null;
  private effects: Effects | null = null;
  private shown = false;
  readonly stage = new Group();
  private ctx!: GameContext;
  private readonly heard = new Map<Creature, string>();
  private readonly stops: (() => void)[] = [];

  init(ctx: GameContext): void {
    this.ctx = ctx;
    this.pack = new Encounter(ctx, kinds.flatMap((kind) => Array.from({ length: ROOM[kind] }, () => ({ kind, x: 0, z: 0 }))), 'yaratik', kinds.flatMap((kind, k) => Array.from({ length: ELITES }, (_, i) => new Elite(ctx, kind, `seckin-${kind}-${i}`, k * ELITES + i))));
    for (const u of this.pack.units) u.vanish();
    this.pack.live = [];
    this.stops.push(
      ctx.events.on('combat:hit', ({ target }) => { const c = target as Creature; if (this.pack.live.includes(c)) ctx.audio.play(`${said(c)}_${c.alive ? 'hurt' : 'down'}`, { at: c.position, ...tone(c) }); }),
    );
  }

  /** Modeller arkada iner; `show`a kadar sürü uyur ve görünmez. */
  async load(): Promise<void> {
    this.effects = new Effects(this.ctx, this.stage);
    for (const u of this.pack.units) if (u instanceof Elite) u.craft = this.effects;
    this.view = await loadView(Object.create(this.ctx, { scene: { value: this.stage } }) as GameContext, this.pack.units);
    this.view.setQuality(this.ctx.quality);
  }
  show(): void { this.shown = true; this.view!.draw(); this.ctx.scene.add(this.stage); }

  spawn(_ctx: GameContext, { kind, at, yaw, frail, power }: SpawnOrder): Foe | null {
    const base = eliteOf(kind), unit = (isKind(kind) || base) && this.pack.units.find((u) => u.kind === kind && !this.pack.live.includes(u));
    if (!unit) return null;
    unit.settle(at.x, at.z, yaw, base ? BREEDS[base].hp * (power?.heft ?? 1) : frail ? (kind === 'shell-back' ? ARMORED : FRAIL) : undefined);
    if (unit instanceof Elite) unit.force = power?.force ?? 1;
    this.pack.live.push(unit);
    return Object.assign(unit, { step: (_dt: number, _time: number, awake: boolean) => { unit.awake = awake && this.shown; }, dispose: () => this.release(unit) });
  }
  /** Akış uyanıklığı yazdıktan sonra bütün sürü tek adımda yürür: aynı anda en çok ikisi saldırır. */
  fixed(dt: number): void {
    this.pack.step(dt);
    for (const u of this.pack.live) {
      if (u.state === 'prepare' && this.heard.get(u) !== 'prepare') this.ctx.audio.play(`${said(u)}_tell`, { at: u.position, ...tone(u) });
      this.heard.set(u, u.state);
    }
  }
  update(dt: number): void { if (!this.shown) return; this.effects!.update(dt); this.view!.draw(); }
  setQuality(q: Quality): void { this.view?.setQuality(q); }
  dispose(): void { for (const stop of this.stops) stop(); this.view?.dispose(); this.effects?.dispose(); this.stage.removeFromParent(); }

  private release(unit: Creature): void {
    const i = this.pack.live.indexOf(unit);
    if (i >= 0) this.pack.live.splice(i, 1);
    this.heard.delete(unit);
    unit.vanish();
  }
}
