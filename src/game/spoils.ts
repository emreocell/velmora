/** Yatışan seçkinin bıraktığı ışık: gövdesinden kopan parçalar oyuncuya akar; can, mana ve mühür dolumu verir. */
import { Vector3 } from 'three';
import type { Combatant, GameContext } from '../contracts';
import { CELL } from '../fx/particles/atlas';
import { Particles, particleSpec } from '../fx/particles/particles';
import type { Player } from '../player';
import { paintUniforms } from '../render/uniforms';
import type { Vitals } from './vitals';

/** Bir seçkinin verdiği: can payı, mana, mühür dolumu. */
export const SPOILS = { hp: 0.35, mana: 45, grand: 0.18 };
const WISPS = 9, ROOM = 700, WAIT = 0.35, CATCH = 0.7, LIMIT = 3.2;
/** Işığın hızlanışı ve dönüşü. */
const PULL = 26, SWIRL = 5, CHEST = 1.1, SPILL = 5;
const TINTS = ['#ffb45e', '#8fd8ff', '#ffe9a8'] as const;
interface Wisp { at: Vector3; v: Vector3; age: number; hue: number; live: boolean }

const to = new Vector3();
export class Spoils {
  private readonly wisps: Wisp[] = Array.from({ length: WISPS * 2 }, (_, i) => ({ at: new Vector3(), v: new Vector3(), age: 0, hue: i % TINTS.length, live: false }));
  private readonly specs = TINTS.map((color) => { const s = particleSpec({ cell: CELL.wisp, glow: 1, drag: 2, drift: 0.2 }); s.color.set(color); return s; });
  private readonly rng;
  /** İlk ışıkta kurulur. */ private trail: Particles | null = null;
  private readonly stop: () => void;

  constructor(private readonly host: { ctx: GameContext; player: Player; vitals: Vitals }) {
    const { ctx } = host;
    this.rng = ctx.rng.fork('ganimet');
    this.stop = ctx.events.on('foe.elite' as 'combat:death', ({ target }) => this.spill(target));
  }
  update(dt: number): void {
    const { wisps, trail, host: { player, vitals } } = this;
    if (!trail) return;
    for (const w of wisps) {
      if (!w.live) continue;
      w.age += dt;
      to.copy(player.position).setY(player.position.y + CHEST).sub(w.at);
      const away = to.length();
      if (w.age > WAIT) { const k = Math.min(1, (w.age - WAIT) * 1.4); w.v.multiplyScalar(Math.exp(-3.2 * k * dt)).addScaledVector(to, (PULL * k * dt * (1 + w.age)) / Math.max(1, away)); w.v.x += to.z / Math.max(1, away) * SWIRL * dt; w.v.z -= to.x / Math.max(1, away) * SWIRL * dt; }
      else w.v.multiplyScalar(Math.exp(-2.4 * dt));
      w.at.addScaledVector(w.v, dt);
      this.draw(w);
      if (away > CATCH && w.age < LIMIT) continue;
      w.live = false;
      if (player.hp > 0) player.hp = Math.min(player.maxHp, player.hp + (player.maxHp * SPOILS.hp) / WISPS);
      vitals.gain(SPOILS.mana / WISPS); vitals.charge(SPOILS.grand / WISPS);
    }
    trail.sun.copy(paintUniforms.uSunColor.value).multiplyScalar(0.3); trail.ambient.copy(paintUniforms.uAmbientSky.value);
    trail.update(dt);
  }
  clear(): void { for (const w of this.wisps) w.live = false; this.trail?.clear(); }
  dispose(): void { this.stop(); this.trail?.object.removeFromParent(); this.trail?.dispose(); }

  private spill({ position: p, height, radius }: Combatant): void {
    const { rng, host: { ctx } } = this;
    if (!this.trail) { this.trail = new Particles(ctx.renderer, ROOM); ctx.scene.add(this.trail.object); }
    let n = 0;
    for (const w of this.wisps) {
      if (w.live || n === WISPS) continue;
      const a = (n++ / WISPS) * Math.PI * 2;
      w.live = true; w.age = rng.range(-0.25, 0);
      w.at.set(p.x + Math.sin(a) * radius * 0.6, p.y + height * rng.range(0.3, 0.8), p.z + Math.cos(a) * radius * 0.6);
      w.v.set(Math.sin(a) * SPILL, rng.range(2, 5), Math.cos(a) * SPILL);
    }
    ctx.audio.play('spark_take', { at: p });
  }
  private draw({ at, hue }: Wisp): void {
    const { rng, trail } = this, s = this.specs[hue]!;
    for (let i = 0; i < 2; i++) { s.size = rng.range(0.16, 0.34) * (i ? 1 : 1.6); s.endSize = 0.02; s.roll = rng.range(0, 6); s.floor = at.y - 9; trail!.fling(s, at.x, at.y, at.z, rng.range(-0.5, 0.5), rng.range(-0.3, 0.6), rng.range(-0.5, 0.5), i ? rng.range(0.35, 0.7) : 0.12); }
  }
}
