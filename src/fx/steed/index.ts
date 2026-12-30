/** Atın büyüsü tek kapıdan: çizilerek geliş, çözülerek gidiş, başkalaşma, nal izi ve yıldızlı iz. */
import * as T from 'three';
import type { GameContext } from '../../contracts';
import { Ribbons } from '../flight/ribbons';
import { Blooms } from './blooms';
import { WaterRings } from './rings';
import { KIND, SteedStrokes, type Dab } from './strokes';

/** Basamağa göre boya kutusu: doru ve altın, bal, yaprak, su, ay. */
const PALETTES = [
  ['#8f6248', '#c79a72', '#5e4036', '#e6c6b4'], ['#a06a4c', '#d6ae78', '#6e4a3a', '#ecd6b8'], ['#9cb84a', '#f2cf5a', '#5f8a3a', '#fff2b0'],
  ['#58b8c0', '#e8f4ee', '#4a7cc0', '#ffe9a0'], ['#fff6e8', '#c9a8ee', '#f4c860', '#ffffff'],
].map((row) => row.map((c) => new T.Color(c)));
const SPARK = new T.Color(2.1, 1.5, 0.6), MOON = new T.Color(1.9, 1.7, 2.1);
const CAPACITY = 900, SAMPLES = 260;
/** Gövdedeki fırça noktalarının arası, m. */
const CELL = 0.12;
/** Geliş: uzaklık payı, m; dağılış: savrulma ve kalkış, m/s. */
const GATHER = { from: 1.6, spread: 2.2, long: 0.16, wide: 0.018 }, SCATTER = { out: 0.7, up: 1.1, back: 1.5, carry: 0.55, long: 0.17, wide: 0.02, motes: 90 };
const RISE = { bands: 96, motes: 60, seconds: 2.1 };
const TRAIL = { every: 0.2, carry: 0.75, comet: 5, ribbons: 4 };

export class SteedFx {
  readonly object = new T.Group();
  private readonly strokes: SteedStrokes;
  private readonly blooms: Blooms;
  private readonly rings = new WaterRings();
  private readonly ribbons = new Ribbons(2);
  private readonly random: () => number;
  /** Derinin üstündeki noktalar: ağın köşeleri. */ private readonly spots: number[] = [];
  private readonly flanks = [new T.Vector3(), new T.Vector3()];
  private readonly powers = [0, 0];
  private run = 0;
  private readonly dab: Dab = { kind: KIND.mote, from: new T.Vector3(), to: new T.Vector3(), delay: 0, life: 1, long: 0.1, wide: 0.03, tint: SPARK, glow: 0 };

  constructor(ctx: GameContext, private readonly steed: T.Object3D, private readonly skin: T.SkinnedMesh) {
    const rng = ctx.rng.fork('at-boya');
    this.random = () => rng.next();
    this.strokes = new SteedStrokes(CAPACITY, this.random);
    this.blooms = new Blooms(this.random);
    this.spread(skin.geometry.attributes.position!);
    this.object.add(this.strokes.mesh, this.rings.mesh, this.blooms.object, this.ribbons.mesh);
  }

  /** Çizgiler havadan gelip gövdenin üstüne oturur, nallardan başlayarak. */
  gather(stage: number, seconds: number): void {
    const { dab: d } = this, { steed } = this, row = PALETTES[stage - 1]!;
    steed.updateMatrixWorld(true);
    for (const spot of this.spots) {
      steed.worldToLocal(this.onSkin(spot, d.to));
      const turn = Math.atan2(d.to.z, d.to.x) + this.between(-0.5, 0.5), away = GATHER.from + this.random() * GATHER.spread, low = T.MathUtils.clamp(d.to.y / 1.9, 0, 1);
      d.from.set(d.to.x + Math.cos(turn) * away, Math.max(0.05, d.to.y + this.between(-0.4, 0.9)), d.to.z + Math.sin(turn) * away * 0.7 + this.between(0.2, 1.4));
      d.kind = KIND.gather; d.delay = seconds * (0.62 * low + 0.12 * this.random()); d.life = seconds * this.between(0.42, 0.62);
      this.shape(row, GATHER.long, GATHER.wide);
    }
    this.motes(40, stage, seconds, 0.7);
  }

  /** Gövde nallardan yukarı çizgilere çözülür; çizgiler rüzgâra, tozlar yukarı kaçar. */
  scatter(stage: number, seconds: number, velocity: T.Vector3): void {
    const { dab: d, steed } = this, row = PALETTES[stage - 1]!, tail = at.set(0, 0, 1).applyQuaternion(steed.quaternion);
    steed.updateMatrixWorld(true);
    for (const spot of this.spots) {
      this.onSkin(spot, d.from);
      const low = T.MathUtils.clamp((d.from.y - steed.position.y) / 1.9, 0, 1);
      d.to.subVectors(d.from, steed.position).setY(0).normalize().multiplyScalar(SCATTER.out * this.between(0.3, 1)).addScaledVector(velocity, SCATTER.carry).addScaledVector(tail, SCATTER.back * this.between(0.4, 1.2));
      d.to.y = SCATTER.up * this.between(0.1, 1.2);
      d.kind = KIND.scatter; d.delay = seconds * (0.7 * low + 0.1 * this.random()); d.life = this.between(0.9, 1.7);
      this.shape(row, SCATTER.long, SCATTER.wide);
    }
    this.motes(SCATTER.motes, stage, seconds, 1.25);
  }

  /** Başkalaşma: atın çevresinde yükselen boya sarmalı. */
  rise(stage: number): void {
    const { dab: d } = this, row = PALETTES[stage - 1]!;
    for (let i = 0; i < RISE.bands; i++) {
      const k = i / RISE.bands;
      d.from.set(this.between(0.85, 1.35), k * Math.PI * 6, this.between(-0.1, 0.3) + k * 0.4); d.to.set(this.between(1.5, 2.2), this.between(3.4, 5.6), 0);
      d.kind = KIND.spiral; d.delay = k * RISE.seconds * 0.6; d.life = this.between(1, 1.5);
      this.shape(row, 0.32, 0.034);
    }
    this.motes(RISE.motes, stage, RISE.seconds, 1.1);
  }

  flower(x: number, y: number, z: number, stage: number): void { this.blooms.plant(x, y, z); this.burst(at.set(x, y + 0.3, z), 2, stage); }
  ring(x: number, y: number, z: number, size: number, stage: number): void { this.rings.open(x, y, z, size, this.random(), stage >= TRAIL.comet ? 1 : 0); }
  /** Tek kalkışta ya da konuşta etrafa saçılan ışıltı. */
  burst(at: T.Vector3, count: number, stage: number): void {
    const d = this.dab;
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2, r = this.between(1, 3.4);
      d.kind = stage >= TRAIL.comet ? KIND.star : KIND.mote; d.from.copy(at); d.to.set(Math.cos(a) * r, this.between(0.6, 2.2), Math.sin(a) * r);
      d.delay = this.random() * 0.08; d.life = this.between(0.5, 1.1); this.light(stage, d.kind === KIND.star ? 0.13 : 0.03);
    }
  }

  /** Kare başına: `speed` izi besler, `share` süzülürken 1. */
  update(dt: number, here: boolean, stage: number, speed: number, velocity: T.Vector3, breeze: T.Vector3, eye: T.Vector3, share: number): void {
    const power = here && stage >= TRAIL.ribbons ? T.MathUtils.smoothstep(speed, 9, 16) * 0.42 + share * 0.12 : 0;
    if (here) this.flanks.forEach((f, i) => { f.set(i ? 0.34 : -0.34, 1.02, 0.95).applyMatrix4(this.steed.matrixWorld); });
    this.powers.fill(Math.min(1, power));
    this.ribbons.update(dt, this.flanks, this.powers, eye, stage >= TRAIL.comet ? 0.55 : 0);
    if (here && stage >= TRAIL.comet) this.comet(dt, Math.max(speed, share * 14), velocity);
    this.strokes.update(dt, here ? this.steed.matrixWorld : null, breeze);
    this.rings.update(dt); this.blooms.update(dt);
  }
  clear(): void { this.strokes.clear(); this.rings.clear(); this.blooms.clear(); this.ribbons.reset(); }
  dispose(): void { this.object.removeFromParent(); this.strokes.dispose(); this.rings.dispose(); this.blooms.dispose(); this.ribbons.dispose(); }

  /** Köşe sıklığı baş ve nalda yığılmasın: gövde küçük gözlere bölünür, her gözden bir köşe seçilir. */
  private spread(points: T.BufferAttribute | T.InterleavedBufferAttribute): void {
    const cells = new Map<string, number>();
    for (let i = 0; i < points.count; i++) {
      const key = [points.getX(i), points.getY(i), points.getZ(i)].map((v) => Math.round(v / CELL)).join();
      if (!cells.has(key)) cells.set(key, i);
    }
    const all = [...cells.values()];
    for (let i = 0; i < SAMPLES; i++) this.spots.push(all[Math.floor(((i + this.random()) / SAMPLES) * all.length)]!);
  }

  /** Yıldızlı iz: yeleden ve kuyruktan dökülür, bir süre havada asılı kalır. */
  private comet(dt: number, speed: number, velocity: T.Vector3): void {
    this.run += dt * Math.max(0.6, speed);
    for (let n = 0; this.run > TRAIL.every && n < 6; n++) {
      this.run -= TRAIL.every;
      const d = this.dab;
      d.kind = this.random() < 0.62 ? KIND.star : KIND.mote;
      d.from.set(this.between(-0.45, 0.45), this.between(0.5, 1.75), this.between(0.4, 1.6)).applyMatrix4(this.steed.matrixWorld);
      d.to.copy(velocity).multiplyScalar(TRAIL.carry).add(at.set(this.between(-0.5, 0.5), this.between(-0.1, 0.7), this.between(-0.5, 0.5)));
      d.delay = 0; d.life = this.between(1, 2.3); this.light(TRAIL.comet, d.kind === KIND.star ? this.between(0.07, 0.17) : this.between(0.018, 0.035));
    }
  }

  private motes(count: number, stage: number, seconds: number, lift: number): void {
    const d = this.dab;
    for (let i = 0; i < count; i++) {
      const k = i / count;
      this.onSkin(this.spots[i % SAMPLES]!, d.from);
      d.kind = stage >= 4 && i % 3 === 0 ? KIND.star : KIND.mote;
      d.to.set(this.between(-0.7, 0.7), this.between(0.3, 1) * lift, this.between(-0.7, 0.7));
      d.delay = seconds * k * 0.9; d.life = this.between(1.4, 3); this.light(stage, d.kind === KIND.star ? this.between(0.06, 0.12) : this.between(0.016, 0.034));
    }
  }
  private light(stage: number, size: number): void { const d = this.dab; d.long = d.wide = size; d.tint = stage >= TRAIL.comet && this.random() < 0.5 ? MOON : SPARK; d.glow = 1; this.strokes.add(d); }
  private shape(row: T.Color[], long: number, wide: number): void {
    const d = this.dab, k = this.random();
    d.tint = row[k < 0.4 ? 0 : k < 0.68 ? 1 : k < 0.86 ? 2 : 3]!; d.glow = k > 0.86 ? 0.5 : 0.12;
    d.long = long * this.between(0.6, 1.5); d.wide = wide * this.between(0.55, 1.5);
    this.strokes.add(d);
  }
  private onSkin(spot: number, out: T.Vector3): T.Vector3 { return this.skin.getVertexPosition(spot, out).applyMatrix4(this.skin.matrixWorld); }
  private between(a: number, b: number): number { return a + (b - a) * this.random(); }
}
const at = new T.Vector3();
