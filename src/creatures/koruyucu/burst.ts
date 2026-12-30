import * as T from 'three';
import type { GameContext, Rng } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import { Particles, particleSpec } from '../../fx/particles/particles';
import { Strokes, strokeSpec } from '../../fx/strokes';
import { paintUniforms } from '../../render/uniforms';
import { Rubble } from './rubble';
import { Scars } from './scars';

/** Koruyucunun dövüşte saçtıkları: taşın, tozun, gövdeden kopanın ve fırça izinin rengi. */
export interface Matter {
  stone: string; dust: string; ink: string; edge: string;
  /** Gövdeden kopan: tüy, kürk, kıymık, kor. */ shed: { cell: number; color: string; size: number; flap?: number; glow?: number };
  scar: { deep: string; lip: string; heat?: string; glow?: number };
  /** Kapalı yerde tozun içinde kalan ışık; açıkta gerekmez. */ air?: string;
  rubble?: { flat?: number; glow?: string; transparent?: boolean; hewn?: boolean };
}
const ROOM = { particles: 1400, strokes: 110, rubble: 90 }, LEAN = 0.5;
const UP = new T.Vector3(0, 1, 0);

/** Bütün darbe etkileri tek yerde: her koruyucu kendi malzemesini verir. */
export class Burst {
  readonly rubble: Rubble;
  readonly scars: Scars;
  readonly strokes = new Strokes(ROOM.strokes);
  readonly particles: Particles;
  private readonly rng: Rng;
  private readonly smoke = particleSpec({ drag: 1.7, drift: 0.5, alpha: 0.7 });
  private readonly shred = particleSpec({ gravity: 1.7, drag: 2.1, drift: 0.7 });
  private readonly spark = particleSpec({ cell: CELL.spark, glow: 1, stretch: 0.05, gravity: 7, drag: 1.2 });
  private readonly line = strokeSpec({});
  private readonly air = new T.Color(0, 0, 0);
  private readonly x = new T.Vector3();
  private readonly z = new T.Vector3();

  constructor(private readonly ctx: GameContext, parent: T.Object3D, matter: Matter) {
    this.rng = ctx.rng.fork('sacilan');
    this.particles = new Particles(ctx.renderer, ROOM.particles);
    this.rubble = new Rubble(parent, this.rng, ctx.terrain, ROOM.rubble, new T.Color(matter.stone), matter.rubble);
    this.scars = new Scars(parent, ctx.terrain, matter.scar);
    parent.add(this.particles.object, this.strokes.object);
    this.tint(matter);
    if (matter.air) { this.air.set(matter.air); this.smoke.alpha = 0.45; }
  }
  /** Saçılanın rengi; bir takımı paylaşan yaratıklar her saçışta kendi rengini verir. */
  tint({ dust, ink, edge, shed }: Matter): void {
    this.smoke.color.set(dust);
    Object.assign(this.shred, { cell: shed.cell, size: shed.size, endSize: shed.size * 0.9, flap: shed.flap ?? 0, glow: shed.glow ?? 0 });
    this.shred.color.set(shed.color);
    this.line.ink.set(ink);
    this.line.edge.set(edge);
    this.spark.color.set(edge);
  }

  /** Yerden kabaran toz; `out` yayılma hızı. */
  dust(at: T.Vector3, radius: number, n: number, size = 2.4, out = 5, rise = 1.6): void {
    const { rng, smoke: s } = this;
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, Math.PI * 2), r = radius * rng.range(0.3, 1), k = rng.range(0.4, 1.1);
      s.cell = CELL.smokeA + (i % 3);
      s.size = size * rng.range(0.3, 0.6); s.endSize = size * rng.range(1, 1.7);
      s.roll = a; s.spin = rng.range(-0.6, 0.6); s.floor = at.y - 0.2;
      this.particles.fling(s, at.x + Math.cos(a) * r, at.y + rng.range(0.1, 0.8), at.z + Math.sin(a) * r, Math.cos(a) * out * k, rise * rng.range(0.4, 1.5), Math.sin(a) * out * k, rng.range(0.9, 1.9));
    }
  }
  /** Gövdeden kopan tüy, kürk ya da kıymık. */
  shed(at: T.Vector3, n: number, spread: number, dir?: T.Vector3): void {
    const { rng, shred: s } = this, { size } = s;
    for (let i = 0; i < n; i++) {
      const vx = rng.range(-1, 1) * spread, vy = rng.range(0.1, 1.2) * spread, vz = rng.range(-1, 1) * spread, k = dir ? spread * rng.range(0.4, 1.3) : 0;
      s.size = s.endSize = size * rng.range(0.6, 1.3); s.roll = rng.range(0, 6); s.spin = rng.range(-4, 4); s.floor = this.ctx.terrain.heightAt(at.x, at.z);
      this.particles.fling(s, at.x + rng.range(-0.5, 0.5), at.y + rng.range(-0.5, 0.5), at.z + rng.range(-0.5, 0.5), vx + (dir?.x ?? 0) * k, vy, vz + (dir?.z ?? 0) * k, rng.range(1.2, 3.2));
    }
    s.size = size;
  }
  sparks(at: T.Vector3, n: number, speed: number): void {
    const { rng, spark: s } = this;
    for (let i = 0; i < n; i++) {
      s.size = s.endSize = rng.range(0.1, 0.3); s.floor = at.y - 1;
      this.particles.fling(s, at.x, at.y, at.z, rng.range(-1, 1) * speed, rng.range(0.1, 1.2) * speed, rng.range(-1, 1) * speed, rng.range(0.25, 0.7));
    }
  }
  /** Hortum: dik eksen çevresinde dönen toz ve tüy. */
  whirl(at: T.Vector3, radius: number, n: number, height: number, turn = 5): void {
    const { rng, smoke: s, shred: f } = this;
    for (let i = 0; i < n; i++) {
      const h = rng.next(), feather = i % 6 === 5, spec = feather ? f : s, life = rng.range(0.6, 1.2);
      if (!feather) { s.cell = CELL.smokeA + (i % 3); s.size = 1 + h * 1.5; s.endSize = 2 + h * 3; s.floor = at.y - 1; }
      this.particles.orbit(spec, at.x, at.y + h * height, at.z, rng.range(0, 6.3), radius * (0.3 + 0.9 * h * h), radius * 0.15, rng.range(1, 4), turn * (1.3 - 0.6 * h), life);
    }
  }
  /** Havada kalan fırça yayı: merkez, yarıçap, baş açısı, süpürme, en. `tilt` düzlemi öne yatırır. */
  arc(at: T.Vector3, radius: number, from: number, sweep: number, width: number, o: { tilt?: number; rise?: number; draw?: number; hold?: number; fade?: number; flat?: number; delay?: number; grow?: number; spin?: number } = {}): void {
    const { line } = this, tilt = o.tilt ?? 0;
    line.center.copy(at);
    line.x.set(1, 0, 0);
    line.y.set(0, Math.sin(tilt), Math.cos(tilt));
    Object.assign(line, { r0: radius, r1: radius * (o.grow ?? 1.08), from, sweep, width, rise: o.rise ?? 0, draw: o.draw ?? 0.16, hold: o.hold ?? 0.06, fade: o.fade ?? 0.35, flat: o.flat ?? 0, delay: o.delay ?? 0, spin: o.spin ?? 0 });
    this.strokes.add(line);
  }
  /** İki nokta arasında kuru fırça çizgisi. */
  streak(from: T.Vector3, to: T.Vector3, width: number, bow = 0, fade = 0.3, delay = 0): void {
    const { line, x, z } = this, length = x.subVectors(to, from).length();
    if (length < 0.01) return;
    x.multiplyScalar(1 / length);
    z.crossVectors(x, UP);
    if (z.lengthSq() < 0.01) z.set(1, 0, 0);
    line.center.copy(from); line.x.copy(x); line.y.crossVectors(z.normalize(), x);
    Object.assign(line, { r0: length, r1: bow, from: 0, sweep: 0, width, rise: 0, draw: 0.09, hold: 0.03, fade, flat: 0, delay, spin: 0 });
    this.strokes.add(line);
  }
  /** Yere vuruş: yarık, levha, taş, toz ve dışa açılan fırça halkası. `force` 0..1. */
  slam(at: T.Vector3, radius: number, force: number): void {
    const low = this.ctx.quality === 'low' ? LEAN : 1;
    this.scars.add(at.x, at.z, radius * 1.25);
    this.rubble.heave(at, Math.round((4 + 5 * force) * low), radius * 0.5, 0.35 + 0.5 * force);
    this.rubble.burst(at, Math.round((5 + 13 * force) * low), radius * 0.35, 0.2 + 0.42 * force, 6 + 5 * force, 3 + 4 * force);
    this.dust(at, radius * 0.5, Math.round((8 + 16 * force) * low), 1.8 + 1.8 * force, 4 + 5 * force);
    this.sparks(at, Math.round(14 * force * low), 9);
    const turn = this.rng.range(0, 6);
    this.arc(at, radius * 0.8, turn, 4.4, 0.35 + 0.35 * force, { rise: 0.5, grow: 1.3, flat: 0.35, fade: 0.4 });
    this.arc(at, radius * 0.55, turn + 3, 3.6, 0.25 + 0.2 * force, { rise: 1.2, grow: 1.45, fade: 0.45 });
  }

  update(dt: number): void {
    const { particles: p } = this, { uSunColor, uAmbientSky, uSunDir } = paintUniforms, { wind } = this.ctx.atmosphere;
    p.sun.copy(uSunColor.value).multiplyScalar(0.3);
    p.ambient.copy(uAmbientSky.value).multiplyScalar(0.85).add(this.air);
    p.sunDir.copy(uSunDir.value);
    p.wind.set(wind.x, 0, wind.z).multiplyScalar(wind.strength);
    p.update(dt);
    this.strokes.update(dt);
    this.rubble.update(dt);
    this.scars.update(dt);
  }
  clear(): void { this.particles.clear(); this.strokes.clear(); this.rubble.clear(); this.scars.clear(); }
  dispose(): void { this.particles.dispose(); this.strokes.dispose(); this.rubble.dispose(); this.scars.dispose(); }
}
