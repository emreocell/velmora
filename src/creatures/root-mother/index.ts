import * as T from 'three';
import type { Damage, Rng } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import { particleSpec } from '../../fx/particles/particles';
import type { Matter } from '../koruyucu/burst';
import { Darts, type DartSpec } from '../koruyucu/darts';
import { Instances } from '../koruyucu/effects';
import { Guardian, HOP, pulse, smooth, wrap, type Move, THIRDS } from '../koruyucu/encounter';
import { Mood } from '../koruyucu/mood';
import { Spikes } from '../koruyucu/spikes';
import type { SkinnedView } from '../koruyucu/view';
import { Arms } from './arms';
import { Face } from './face';
import { Heart } from './heart';
import { BEATS, HANDS, MIRROR, POSES } from './poses';
import { book, tusk, Walls } from './roots';

/** Yere inen eli köklere bağlayan hasar, vuruşun ele sayılma payı m, bağlı kalış sn, alçak sayılan boy m, duruşa etkisi. */
const BIND = 42, WRIST = { reach: 2.8, hold: 13, low: 3.4, strain: 0.45 };
const HEART = [0, 8.3, -2.1] as const;
/** Çeneden sarkan kök sakal: boynu örter, çeneyle oynar. */
const BEARD = { n: 9, size: 2.5, wide: 1.05, at: [-0.75, -0.25] } as const;
/** Vuran elin bileği hedefin gerisinde, avucu üstünde durur. */
const PALM = { back: 1.7, high: 1.25 };
const SWEEP = { wide: 1.4, time: 0.55, high: 1.05, half: 0.3, near: 5, far: 13.5, past: 3.4 };
const THORN = { damage: 13, reach: 0.36, high: 2.6 };
const LANES = { n: [3, 5], spread: 0.3, first: 4.5, step: 1.75, time: 0.062, long: 21 };
const CAGE = { radius: 4.1, n: 13, burst: 0.85, core: 2.6, damage: 22 };
const BOOK: DartSpec = { speed: 25, damage: 9, element: null, reach: 0.55, life: 2.6, wait: 0.5, size: 1.2, roll: 5 };
const BOOKS = [6, 10];
/** Spor soluğu: yelpazede ilerleyen zehirli bulutlar. */
const SPORE = { damage: 5, element: 'wind', life: 4.6, warn: 0.5, height: 2.4 } as const, BREATH = { time: 1.15, puffs: 0.16, reach: 17, fan: 0.42 };
const GROVE = { radius: 31, n: 34, size: 9, life: 1e6 };
const MAZE = 11, GLOOM = { dark: 0.5, gale: 0.35 }, FIRE = { hurt: 1.7, strain: 0.1, books: 5 };
/** Avını tutan el kapandığında kavranan yer, m. */
const PLUCK = 3.1;
const MATTER: Matter = {
  stone: '#cdb388', dust: '#cdb88e', ink: '#fff3d2', edge: '#ffd27a', air: '#94764e', shed: { cell: CELL.leaf, color: '#8a7a3c', size: 0.42, flap: 4 },
  scar: { deep: '#2c1c16', lip: '#b39768' }, rubble: { flat: 0.62 },
};

export class RootMother extends Guardian {
  readonly kind = 'root-mother';
  readonly model = this.kind;
  readonly height = 14;
  readonly radius = 7;
  readonly maxHp = 10000;
  readonly moves: Move[] = [
    { name: 'slam', lead: 1.25, recovery: 1.55, radius: 3.3, damage: 24, element: null, far: 15, air: 'never', lock: 0.76, foresee: 0.2, chain: 'slam2', weight: 1.4, around: true },
    { name: 'slam2', lead: 0.8, recovery: 1.5, radius: 3.3, damage: 22, element: null, link: true, lock: 0.7, foresee: 0.3, chain: 'clap' },
    { name: 'clap', lead: 1.45, recovery: 2, radius: 4.6, damage: 30, element: null, link: true, lock: 0.8, foresee: 0.15 },
    { name: 'sweep', lead: 1.15, recovery: 1.35, radius: 11, damage: 20, element: null, far: 14, air: 'never', ring: 'none', chain: 'sweep2', weight: 1.3, around: true },
    { name: 'sweep2', lead: 0.75, recovery: 1.6, radius: 11, damage: 18, element: null, link: true, ring: 'none' },
    { name: 'roots', lead: 1.2, recovery: 1.95, radius: 4, damage: 13, element: 'wind', near: 7, far: 26, air: 'never', ring: 'none', foresee: 0.25 },
    { name: 'cage', lead: 1.1, recovery: 1.7, radius: CAGE.radius, damage: 13, element: 'wind', near: 5, far: 26, air: 'never', lock: 0.9, foresee: 0.35 },
    { name: 'throw', lead: 1.15, recovery: 1.45, radius: 2, damage: 9, element: null, near: 8, far: 40, ring: 'none' },
    { name: 'pluck', lead: 1.05, recovery: 1.5, radius: PLUCK, damage: 26, element: null, far: 17, air: 'only', ring: 'none', foresee: 0.3, weight: 3 },
    { name: 'breath', lead: 1.5, recovery: 1.9, radius: 6, damage: 14, element: 'wind', far: 15, ring: 'none', weight: 0.9 },
    { name: 'maze', lead: 1.4, recovery: 1.5, radius: 7.5, damage: 16, element: 'wind', far: 30, phase: 1, ring: 'self', around: true, weight: 1.2 },
  ];
  readonly weakPoints = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  /** Sol ve sağ bileğin yerdeyken aldığı hasar; dolunca kök bağlar. */ readonly bound = new Float32Array(2);
  /** Salonun girişi; duvarlar buna göre dizilir. */ facing = 0;
  /** Yanan kitaplığın alevini isteyen oda; sınama sahnesi okur. */ get room(): number { return this.phase; }
  protected readonly poses = POSES;
  protected readonly beats = BEATS;
  protected readonly gait = { near: 8, far: 13, speed: 1.3, side: 0.5, turn: 1.15, leash: 3 };
  protected readonly grit = { hide: 0.44, soft: 1.5, tough: 310, down: 5.6 };
  protected readonly gates = THIRDS;
  protected readonly matter = MATTER;
  private skin!: SkinnedView;
  private arms!: Arms;
  private face!: Face;
  private heart!: Heart;
  private beard!: Instances<T.Material>;
  private spikes!: Spikes;
  private grove!: Spikes;
  private darts!: Darts;
  private maze!: Walls;
  private rng!: Rng;
  private mood!: Mood;
  private left = false;
  private stung = 0;
  private burned = 0;
  /** Bu denemede ateş değdi mi; düşen oyuncu yeniden başlayınca silinir. */ private lit = false;
  private cage = -1;
  /** Bağlı elin kalan süresi. */ private readonly pinned = new Float32Array(2);
  private readonly pins = [new T.Vector3(), new T.Vector3()];
  private readonly trap = new T.Vector3();
  private readonly aim = new T.Vector3();
  private readonly tip = new T.Vector3();
  private readonly mouth = new T.Vector3();
  private readonly puff = particleSpec({ cell: CELL.smokeA, drag: 1.1, drift: 0.9, alpha: 0.2, color: new T.Color('#cfd98a') });
  private readonly mote = particleSpec({ cell: CELL.wisp, glow: 1, drag: 0.6, drift: 1.6, size: 0.24, endSize: 0.1, color: new T.Color('#b9f05a') });
  private readonly gild = particleSpec({ cell: CELL.leaf, gravity: 0.7, drag: 1.2, drift: 1.4, flap: 5, glow: 0.35, size: 0.4, endSize: 0.36, color: new T.Color('#ffc43a') });

  private readonly page = particleSpec({ cell: CELL.chip, gravity: 1.5, drag: 1.6, drift: 0.9, flap: 6, glow: 0.12, color: new T.Color('#f3e6c4') });

  get walls(): { solid: { x: number; z: number } }[] { return this.maze.list; }

  protected setup(): void {
    const { ctx, view } = this, { scene, terrain } = ctx, skin = this.skin = view as SkinnedView, part = (n: string): T.BufferGeometry => skin.extras.get(n)!.clone();
    this.arms = new Arms(view, HANDS, 'dur');
    this.face = new Face(view.bone('bas'));
    this.heart = new Heart(view.bone('gogus'), HEART[0], HEART[1] - 7.9, HEART[2]);
    this.beard = new Instances(view.bone('cene'), tusk(0), BEARD.n, 1, skin.stuffPaint());
    this.beard.castShadow = this.beard.receiveShadow = true;
    for (let i = 0; i < BEARD.n; i++) { const u = i / (BEARD.n - 1) * 2 - 1, s = BEARD.size * (1 - 0.4 * Math.abs(u) + 0.2 * Math.sin(i * 4)); this.beard.addAt(u * BEARD.wide, BEARD.at[0] + 0.35 * u * u, BEARD.at[1] + 0.5 * u * u, s, s, s, 0xffffff, Math.PI - 0.1, 0.3 * u + 0.2 * Math.sin(i * 7), 0, 'YXZ'); }
    this.spikes = new Spikes(scene, [0, 1, 2].map(tusk), skin.stuffPaint, terrain, 44, 1, (at, size) => this.pierce(at, size));
    this.grove = new Spikes(scene, [0, 1, 2].map(tusk), skin.stuffPaint, terrain, 12, 1, (at) => this.burst.dust(at, 1, 2, 2.4, 2, 2));
    this.darts = new Darts(scene, terrain, book(), skin.stuffPaint(), 24, (d, at, dir) => { if (this.prey) this.deal(this.prey, d.damage, d.element, this.aim.copy(at).sub(dir), 0.25); this.burst.shed(at, 4, 3); }, (at) => this.burst.dust(at, 0.3, 2, 1.1, 1.6, 0.8));
    this.maze = new Walls(ctx, [0, 1, 2].map((i) => part(`duvar${i}`)), skin.stuffPaint, (x, z) => { this.tip.set(x, this.ground(x, z), z); this.burst.dust(this.tip, 0.8, 4, 2.4, 2.6, 1.8); this.burst.rubble.burst(this.tip, 3, 0.8, 0.5, 5, 3); });
    this.mood = new Mood(ctx.atmosphere);
  }
  protected restore(): void {
    this.rng = this.ctx.rng.fork('spor');
    this.bound.fill(0);
    this.pinned.fill(0);
    this.cage = -1;
    this.stung = this.burned = 0; this.lit = false;
    this.left = false;
    this.skin.uniforms.scorch.value = 0;
    this.mood.release();
    for (const x of [this.spikes, this.grove, this.darts, this.maze]) x.clear();
    this.arms.aim('dur');
    this.arms.jump();
  }
  /** Kök duvarların yeri; ilk çağrıda ölçülür, inik dururlar. */
  buildRooms(): void {
    const still = new T.Vector3();
    this.maze.build(this.home.x, this.home.z, this.facing, (x, z) => this.ctx.solids.pushOut(this.tip.set(x, this.ground(x, z) + 2.5, z), still, 0.9, 1));
  }
  play(name: string): void {
    super.play(name);
    if (!this.move) return;
    const { x, z } = this.target, side = (x - this.position.x) * Math.cos(this.yaw) - (z - this.position.z) * Math.sin(this.yaw);
    this.left = this.move.link ? !this.left : side < 0;
    if (this.pinned[+!this.left]! > 0) this.left = !this.left;
  }
  get turns(): number { return +this.left; } set turns(bits: number) { this.left = !!bits; }
  get parts(): Float32Array { return this.pinned; }
  /** Yeni bağlanan elin kökü burada da çıkar. */
  mend(parts: readonly number[]): void { for (const i of [0, 1]) { const now = parts[i] ?? 0; if (now > 0 && !this.pinned[i]) this.broke(i); this.pinned[i] = now; } }
  protected stance(): string { const name = this.clip + MIRROR; return this.left && name in BEATS ? name : this.clip; }
  /** Vuran el: sol 0, sağ 1. */
  private get fist(): number { return this.left ? 0 : 1; }

  hit(d: Damage): void {
    const fire = d.element === 'fire';
    super.hit(d);
    if (!this.alive || d.source !== 'player' || this.clip === 'phase') return;
    if (fire) this.burn();
    if (this.opened) return;
    for (let i = 0; i < 2; i++) {
      if (!this.activePoint(i) || this.weakPoints[i]!.distanceTo(d.point) > WRIST.reach) continue;
      this.bound[i] = this.bound[i]! + d.amount;
      if (this.bound[i]! >= BIND) this.bindHand(i);
      return;
    }
  }
  protected hurt(d: Damage, amount: number): void { this.lit ||= d.element === 'fire'; super.hurt(d, d.element === 'fire' ? amount * FIRE.hurt : amount); }
  /** Son sözü yenildiği denemeye göredir: haber, yatışmadan hemen önce gider. */
  protected subside(): void { if (this.lit) this.ctx.events.emit('story:flag', { flag: 'rootlibrary.burned' }); super.subside(); }
  /** Alev kökü yakar ama kitapları da götürür. */
  private burn(): void {
    this.burned++;
    this.skin.uniforms.scorch.value = Math.min(1, this.burned / FIRE.books);
    this.strain(FIRE.strain);
    const { x, z } = this.position;
    this.ctx.marks.add({ kind: 'scorch', x: x + Math.sin(this.burned * 2.3) * 6, z: z + Math.cos(this.burned * 2.3) * 6, radius: 2.4, strength: 0.8, seed: this.burned });
  }
  /** Kendi kökleri eli yere bağlar; ikisi birden bağlanınca çöker. */
  private bindHand(i: number): void {
    this.broke(i);
    if (this.pinned[1 - i]!) this.collapse(); else { this.strain(WRIST.strain); if (this.poise >= 1) this.collapse(); }
  }
  protected broke(i: number): void {
    const at = this.weakPoints[i]!;
    this.pinned[i] = WRIST.hold;
    this.pins[i]!.copy(at).setY(this.ground(at.x, at.z) + PALM.high);
    this.ctx.audio.play('root.bind', { at });
    this.burst.sparks(at, 20, 8);
    this.spikes.ring(at, 1.9, 7, 3.2, -0.55, -0.3, WRIST.hold, i);
    this.burst.dust(at, 1.5, 8, 2.2, 3, 1.5);
  }
  activePoint(i: number): boolean {
    if (i > 1) return this.opened;
    const at = this.weakPoints[i]!;
    return this.alive && !this.opened && !this.pinned[i] && this.clip !== 'phase' && at.y - this.ground(at.x, at.z) < WRIST.low;
  }

  private pierce(at: T.Vector3, size: number): void {
    this.burst.dust(at, 0.4, 2, 1.5, 2, 1.4);
    if (this.alive && this.time - this.stung > 0.5 && this.blastHit(at, 0.7 + size * THORN.reach * 0.6, THORN.damage, 'wind', THORN.high)) this.stung = this.time;
  }
  protected simulate(dt: number): void {
    this.mood.update(dt);
    this.spikes.update(dt);
    this.grove.update(dt);
    this.maze.update(dt);
    this.darts.update(dt, this.alive ? this.player : undefined, this.alive ? this.prey : undefined);
    for (let i = 0; i < 2; i++) this.pinned[i] = Math.max(0, this.pinned[i]! - dt);
    for (let i = 0; i < 2; i++) if (this.bound[i]! >= BIND && !this.pinned[i]) this.bound[i] = 0;
    if (this.cage >= 0 && (this.cage -= dt) < 0) this.crush();
    if (this.zones.live.length && pulse(this.time, 0.07, dt)) for (const z of this.zones.live) this.cloud(z.at, z.radius);
    if (this.phase && this.alive && pulse(this.time, 0.12, dt)) this.drift();
    if (this.clip === 'calm') { this.mood.dark = this.mood.gale = 0; this.spikes.hush(); this.grove.hush(); this.maze.hush(); this.cage = -1; if (this.elapsed < 9 && pulse(this.time, 0.16, dt)) this.bless(); }
  }

  private cloud(at: T.Vector3, radius: number): void {
    const { puff, mote, rng } = this, a = rng.next() * 6.283, r = radius * Math.sqrt(rng.next());
    puff.cell = CELL.smokeA + Math.floor(rng.next() * 3); puff.size = 1.6; puff.endSize = 3.6; puff.roll = a; puff.spin = rng.next() - 0.5; puff.floor = at.y - 0.3;
    this.burst.particles.fling(puff, at.x + Math.cos(a) * r, at.y + 0.3 + rng.next() * 0.9, at.z + Math.sin(a) * r, 0, 0.5, 0, 1.3);
    mote.floor = at.y - 1;
    this.burst.particles.fling(mote, at.x + Math.sin(a) * r, at.y + 0.4 + rng.next() * 1.6, at.z + Math.cos(a) * r, 0, 0.9, 0, 1.6);
  }
  /** İkinci aşamada salonda gezen yeşil ışık zerreleri. */
  private drift(): void {
    const a = this.rng.next() * 6.283, r = 5 + this.rng.next() * 17, x = this.home.x + Math.cos(a) * r, z = this.home.z + Math.sin(a) * r;
    this.mote.floor = -1e4;
    this.burst.particles.fling(this.mote, x, this.ground(x, z) + 0.4 + this.rng.next() * 5, z, 0, 0.5, 0, 3.4);
  }
  /** Sarsılan raflardan savrulan sayfalar. */
  private pages(at: T.Vector3, n: number, speed: number): void {
    const { page: s, rng } = this;
    for (let i = 0; i < n; i++) {
      const a = rng.next() * 6.283, k = speed * (0.4 + rng.next() * 0.8);
      s.size = s.endSize = 0.28 + 0.3 * rng.next(); s.roll = a; s.spin = rng.next() * 6 - 3; s.floor = at.y;
      this.burst.particles.fling(s, at.x + Math.cos(a), at.y + 0.6 + rng.next() * 1.5, at.z + Math.sin(a), Math.cos(a) * k, speed * (0.5 + rng.next()), Math.sin(a) * k, 2 + rng.next() * 1.6);
    }
  }
  private bless(): void {
    this.onBone(this.tip, 'gogus', ...HEART);
    this.gild.floor = this.position.y;
    this.gild.roll = this.rng.next() * 6; this.gild.spin = this.rng.next() * 4 - 2;
    this.burst.particles.fling(this.gild, this.tip.x + (this.rng.next() - 0.5) * 9, this.tip.y + 2 + this.rng.next() * 4, this.tip.z + (this.rng.next() - 0.5) * 9, this.rng.next() - 0.5, 0.4, this.rng.next() - 0.5, 4);
  }

  // ── Hamleler ──────────────────────────────────────────────────────────────────────────────────────────────

  /** Avucu `at`'ın üstüne getirecek bilek yeri. */
  private palmOn(at: T.Vector3, out: T.Vector3, high = PALM.high): T.Vector3 {
    const a = this.bearing(at);
    return out.set(at.x + Math.sin(a) * PALM.back, high + (this.flying && this.move?.name === 'pluck' ? at.y : this.ground(at.x, at.z)), at.z + Math.cos(a) * PALM.back);
  }
  protected act(m: Move, since: number, dt: number): void {
    const { name } = m;
    if (name.startsWith('slam') && since > -0.2 && since < 0.9) this.arms.reach(this.fist, this.palmOn(this.target, this.aim), 1);
    else if (name === 'clap' && since > -0.18 && since < 1.05) for (const i of [0, 1]) { const s = i ? 1 : -1; this.palmOn(this.target, this.aim); this.aim.x += Math.cos(this.yaw) * s * 1.9; this.aim.z -= Math.sin(this.yaw) * s * 1.9; this.arms.reach(i, this.aim, 1); }
    else if (name.startsWith('sweep')) this.scythe(m, since, dt);
    else if (name === 'pluck' && since > -0.22 && since < 0.45) this.snatch(m, since);
    else if (name === 'throw' && this.at(-0.75)) this.gatherBooks(since);
    else if (name === 'breath') this.exhale(m, since, dt);
    else if (name === 'roots' && since < -0.2 && pulse(this.time, 0.1, dt)) for (const h of this.arms.hands) this.burst.sparks(h, 1, 2);
  }
  /** Kol yeri baştan başa tarar; üstünden zıplanır. */
  private scythe(m: Move, since: number, dt: number): void {
    const s = this.left ? 1 : -1, i = this.fist, k = T.MathUtils.clamp((since + 0.12) / SWEEP.time, 0, 1), reach = T.MathUtils.clamp(this.gap(), SWEEP.near, SWEEP.far) - 1;
    if (since < -0.12 || since > SWEEP.time + 0.15) return;
    this.ahead(this.aim, reach, s * SWEEP.wide * (1 - 2 * smooth(k, 0, 1)));
    this.aim.y = this.ground(this.aim.x, this.aim.z) + SWEEP.high;
    this.arms.reach(i, this.aim, 1);
    const hand = this.arms.hands[i]!, p = this.prey, swept = k > 0.06 && k < 1;
    if (!swept) return;
    if (p && !this.touched && this.gap(p) < reach + SWEEP.past && Math.abs(wrap(this.bearing(p.position) - this.bearing(hand))) < SWEEP.half && p.position.y - this.ground(p.position.x, p.position.z) < HOP) { this.touched = true; this.deal(p, m.damage, m.element, this.position); this.ctx.cameraFx.shake(0.45, 0.25); }
    if (!pulse(this.time, 0.034, dt)) return;
    this.tip.copy(hand).setY(this.ground(hand.x, hand.z));
    this.burst.dust(this.tip, 1.2, 4, 2.6, 3, 2);
    this.burst.rubble.burst(this.tip, 3, 1.2, 0.5, 6, 5);
    this.pages(this.tip, 2, 5);
    this.burst.scars.add(this.tip.x, this.tip.z, 1.9);
  }
  /** İki el havada kapanır. */
  private snatch(m: Move, since: number): void {
    for (const i of [0, 1]) {
      const s = i ? 1 : -1, open = since < -0.04 ? 3.4 : 1;
      this.palmOn(this.target, this.aim, -0.2);
      this.aim.x += Math.cos(this.yaw) * s * open; this.aim.z -= Math.sin(this.yaw) * s * open;
      this.arms.reach(i, this.aim, 1);
    }
    if (this.at(0.02) && this.blastHit(this.target, PLUCK, m.damage, m.element)) this.ctx.cameraFx.shake(0.6, 0.3);
  }
  private gatherBooks(since: number): void {
    const n = BOOKS[Math.min(this.phase, 1)]!;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1) * 2 - 1, high = 6 + 6.5 * (1 - u * u);
      this.ahead(this.aim, 5.5);
      this.aim.set(this.aim.x + Math.cos(this.yaw) * u * 9.5, this.aim.y + high, this.aim.z - Math.sin(this.yaw) * u * 9.5);
      this.burst.sparks(this.aim, 5, 3);
      this.pages(this.aim, 2, 2);
      this.darts.throw(BOOK, this.aim, this.tip.copy(this.target).sub(this.aim), -since * 0.2 + 0.1 * i);
    }
  }
  /** Öne eğilir, spor soluğu yelpaze açar; bulut bir süre kalır. */
  private exhale(m: Move, since: number, dt: number): void {
    this.onBone(this.mouth, 'cene', 0, 11.7, -4);
    if (since < 0) { if (since > -0.9 && pulse(this.time, 0.05, dt)) { this.mote.floor = -1e4; const a = this.rng.next() * 6.283; this.burst.particles.fling(this.mote, this.mouth.x + Math.cos(a) * 3, this.mouth.y + Math.sin(a) * 3, this.mouth.z, -Math.cos(a) * 5, -Math.sin(a) * 5, 0, 0.5); } return; }
    if (since > BREATH.time) return;
    const k = since / BREATH.time, swing = Math.sin(k * Math.PI * 2) * BREATH.fan;
    for (let i = 0; i < 2; i++) {
      this.ahead(this.aim, BREATH.reach * (0.55 + 0.45 * k), swing + (this.rng.next() - 0.5) * 0.3).sub(this.mouth).multiplyScalar(1.5);
      this.puff.cell = CELL.smokeA + i; this.puff.size = 0.9; this.puff.endSize = 4.4; this.puff.floor = this.position.y - 0.2; this.puff.roll = this.rng.next() * 6;
      this.burst.particles.fling(this.puff, this.mouth.x, this.mouth.y, this.mouth.z, this.aim.x, this.aim.y, this.aim.z, 1.1);
      this.mote.floor = -1e4;
      this.burst.particles.fling(this.mote, this.mouth.x, this.mouth.y, this.mouth.z, this.aim.x * 1.1, this.aim.y, this.aim.z * 1.1, 1);
    }
    if (since > 0.12) this.sweepHit(m, 5 + 10 * k, 0.5, 6);
    if (pulse(this.time, BREATH.puffs, dt)) { this.ahead(this.aim, 5.5 + 10 * k, swing); this.zones.add('spore', this.aim.x, this.aim.z, { radius: 2.3, ...SPORE }); }
  }

  protected impact(m: Move): void {
    const { burst, ctx, target } = this, { name } = m;
    if (name.startsWith('slam')) { this.pound(m, target, 0.75); if (this.phase) this.spikes.ring(target, m.radius + 1.6, 9, 2.3, 0.5, 0.12, 1.6); } else if (name === 'clap') {
      this.pound(m, target, 1);
      this.spikes.ring(target, m.radius + 0.6, 12, 2.7, 0.5, 0.05, 1.8);
      if (this.phase) this.spikes.ring(target, m.radius + 4, 16, 2.7, 0.5, 0.4, 1.8);
    } else if (name === 'roots') this.lash();
    else if (name === 'cage') {
      this.trap.copy(target);
      this.cage = CAGE.burst;
      this.spikes.ring(this.trap, CAGE.radius, CAGE.n, 4.8, -0.5, -0.12, CAGE.burst + 0.35);
      ctx.cameraFx.shake(0.3, 0.4);
      burst.scars.add(this.trap.x, this.trap.z, CAGE.radius);
    } else if (name === 'throw') ctx.cameraFx.shake(0.2, 0.2);
    else if (name === 'breath') ctx.cameraFx.shake(0.25, 0.9);
    else if (name === 'maze') { this.blastHit(this.position, m.radius, m.damage, m.element, HOP * 1.5); this.split(MAZE); burst.arc(this.position, 7, 0, 6, 1.2, { grow: 1.8, fade: 0.7, rise: 1 }); }
  }
  /** Dev avuç taş döşemeyi kırar. */
  private pound(m: Move, at: T.Vector3, force: number): void {
    const { ctx, burst } = this;
    this.tip.set(at.x, this.ground(at.x, at.z), at.z);
    this.blastHit(this.tip, m.radius, m.damage, m.element, 4.5);
    burst.slam(this.tip, m.radius, force * 0.55);
    burst.rubble.burst(this.tip, 14, m.radius * 0.6, 0.28, 8, 6);
    burst.shed(this.tip, 10, 7);
    this.pages(this.tip, 16, 7);
    this.spikes.ring(this.tip, m.radius * 0.8, 6, 1.7, 0.7, -0.3, 1.5);
    ctx.marks.add({ kind: 'crater', x: at.x, z: at.z, radius: m.radius * 0.8, strength: 0.7, seed: Math.round(this.time * 60) });
    ctx.atmosphere.impulse(at.x, at.z, 11, 2, 0.6);
    ctx.cameraFx.shake(0.45 + 0.35 * force, 0.45);
    ctx.cameraFx.punch(-3.5 * force, 0.22);
  }
  /** Yere saplanan ellerden oyuncuya koşan kök dizileri. */
  private lash(): void {
    const n = LANES.n[Math.min(this.phase, 1)]!, to = this.bearing(this.target), { mate } = this, other = mate ? this.bearing(mate.position) : to;
    for (const i of [0, 1]) { this.tip.copy(this.arms.hands[i]!); this.tip.y = this.ground(this.tip.x, this.tip.z); this.burst.slam(this.tip, 1.8, 0.35); }
    for (let lane = 0; lane < n; lane++) for (let d = LANES.first, i = 0; d < LANES.long; d += LANES.step, i++) {
      const a = (lane % 2 ? other : to) + (lane - (n - 1) / 2) * LANES.spread + 0.05 * Math.sin(i * 1.9 + lane);
      this.spikes.grow(this.position.x - Math.sin(a) * d, this.position.z - Math.cos(a) * d, 2 + 0.5 * Math.sin(i * 2.1) + 0.05 * i, a + Math.PI, 0.45, i * LANES.time - 0.2, i * LANES.time + 1.2, 1.15);
    }
    this.ctx.cameraFx.shake(0.4, 0.9);
  }
  /** Kafes kapanır: içeride kalan ezilir. */
  private crush(): void {
    const { trap } = this;
    this.cage = -1;
    trap.y = this.ground(trap.x, trap.z);
    this.blastHit(trap, CAGE.core, CAGE.damage, 'wind', 4);
    this.spikes.ring(trap, 0.9, 5, 4.6, 0.22, -0.3, 1.1);
    this.burst.slam(trap, 2.4, 0.6);
    this.ctx.cameraFx.shake(0.45, 0.3);
  }
  /** Kök duvarlar salonu böler; oyuncunun olduğu oda çevrilir. */
  private split(life: number): void {
    this.buildRooms();
    for (const room of [0, 1, 2]) this.maze.raise(room, life);
    this.ctx.cameraFx.shake(0.6, 1);
  }
  protected onPhase(): void {
    this.mood.dark = GLOOM.dark;
    this.mood.gale = GLOOM.gale;
    this.pinned.fill(0);
    this.bound.fill(0);
    this.cage = -1;
    this.burst.slam(this.position, 7, 1);
    this.spikes.ring(this.position, 8.5, 18, 3.4, 0.6, 0.3, 2.2);
    for (let i = 0; i < GROVE.n; i++) {
      const a = (i + 0.3 * Math.sin(i * 5)) * Math.PI * 2 / GROVE.n, r = GROVE.radius + 2.5 * Math.sin(i * 3.3), x = this.home.x + Math.sin(a) * r, z = this.home.z + Math.cos(a) * r;
      this.grove.grow(x, z, GROVE.size * (0.7 + 0.5 * Math.abs(Math.sin(i * 2.7))), a, -0.25, 0.4 + 0.035 * i, GROVE.life, 1.2);
    }
    this.ctx.cameraFx.shake(0.8, 1.6);
  }
  protected onCollapse(): void {
    this.pinned.fill(0);
    this.bound.fill(0);
    this.cage = -1;
    this.spikes.hush();
    this.ahead(this.tip, 4);
    this.burst.slam(this.tip, 3.6, 0.8);
    this.onBone(this.tip, 'gogus', ...HEART);
    this.burst.rubble.burst(this.tip, 14, 1.4, 0.7, 5, 7, this.ahead(this.aim, 1).sub(this.position));
    this.burst.sparks(this.tip, 40, 9);
    this.burst.shed(this.tip, 20, 6);
  }
  protected recoil(d: Damage, k: number): void {
    const side = Math.sin(this.yaw) * d.dir.z - Math.cos(this.yaw) * d.dir.x;
    this.rig.kick('gogus', 1.3 * k, 1.2 * side * k, 0.8 * side * k);
    this.rig.kick('boyun', 1.5 * k, 1.6 * side * k);
    this.rig.kick('bas', 1.9 * k, 2.2 * side * k, 1.2 * side * k);
    for (const i of [0, 1]) this.arms.kick(i, side * 5 * k, 3 * k, 5 * k);
  }

  // ── Görünüm ───────────────────────────────────────────────────────────────────────────────────────────────

  protected place(): void { this.position.y = this.ground(); }
  protected animate(): void {
    const { rig, time: t, clip, player: p } = this, rest = this.calm, breath = Math.sin(t * (1.25 - 0.4 * rest)), sway = 1 - 0.7 * rest;
    rig.lay('bel', 0.02 * breath, 0.03 * Math.sin(t * 0.6) * sway);
    rig.lay('gogus', 0.035 * breath, 0.04 * Math.sin(t * 0.6 - 0.5) * sway);
    rig.lay('boyun', -0.02 * breath);
    rig.lay('bas', 0.02 * Math.sin(t * 1.25 - 0.8), 0.04 * Math.sin(t * 0.47), 0.035 * Math.sin(t * 0.61) * sway);
    if (p && this.alive && (clip === 'idle' || clip === 'throw')) {
      const off = T.MathUtils.clamp(wrap(this.bearing() - this.yaw), -1, 1), up = T.MathUtils.clamp(Math.atan2(p.position.y + 1 - this.position.y - 10, Math.max(6, this.gap())), -0.7, 0.6);
      rig.lay('boyun', 0.25 * up, 0.35 * off); rig.lay('bas', 0.3 * up, 0.45 * off);
    }
    if (clip === 'phase' || clip === 'breath') rig.lay('cene', 0.05 * Math.sin(t * 31) * +(clip === 'phase' ? this.elapsed > 0.6 && this.elapsed < 1.8 : this.since > 0 && this.since < BREATH.time));
  }
  protected plant(dt: number): void {
    const { arms, rig, time: t } = this, beats = BEATS[this.stance()] ?? BEATS.idle!, still = this.opened || this.clip === 'calm' ? 0.12 : 1;
    let pose = beats[0]!.pose;
    for (const b of beats) if (this.since >= b.at) pose = b.pose;
    arms.snap = rig.snap;
    arms.aim(pose);
    for (let i = 0; i < 4; i++) arms.sway(i, 0.3 * still * Math.sin(t * 0.8 + i * 1.7), 0.35 * still * Math.sin(t * 1.25 + i * 1.1), 0.3 * still * Math.cos(t * 0.7 + i * 2.1));
    for (const i of [0, 1]) if (this.pinned[i]) { this.aim.copy(this.pins[i]!); this.aim.x += 0.12 * Math.sin(t * 23 + i); arms.reach(i, this.aim, 1); }
    arms.update(dt, this.group);
  }
  protected pose(dt: number): void {
    const { face, heart, clip, elapsed } = this, rest = this.calm, open = this.opened ? smooth(elapsed, 0.15, 0.5) * (1 - smooth(elapsed, this.grit.down - 0.5, this.grit.down)) : 0;
    this.energy = 0.55 + 0.55 * this.windup + 0.3 * this.phase + 0.5 * open;
    face.open = clip === 'stagger' || clip === 'calm' || (clip === 'idle' && Math.sin(this.time * 0.71) > 0.997) ? 0 : 1;
    face.anger = clip === 'idle' ? 0.35 + 0.3 * this.phase : 0.85;
    face.gape = clip === 'phase' ? smooth(elapsed, 0.4, 0.6) * (1 - smooth(elapsed, 1.8, 2)) : clip === 'breath' ? smooth(this.since, -0.2, 0) * (1 - smooth(this.since, BREATH.time, BREATH.time + 0.3)) : 0;
    face.update(dt, this.time);
    heart.show = Math.max(open, 0.55 * smooth(rest, 0.3, 0.9));
    heart.update(dt, this.time);
    this.view.bone('yarik').scale.setScalar(1 - 0.98 * open);
    if (open && pulse(this.time, 0.09, dt)) { this.onBone(this.tip, 'gogus', ...HEART); this.burst.sparks(this.tip, 2, 5); if (pulse(this.time, 0.27, dt)) this.bless(); }
    for (const i of [0, 1]) this.onHand(i, this.weakPoints[i]!);
    this.point(2, 'gogus', ...HEART);
  }
  /** Bileğin dünyadaki yeri. */
  private onHand(i: number, out: T.Vector3): void { out.setFromMatrixPosition(this.view.bone(i ? 'el_p' : 'el_n').matrixWorld); }

  dispose(): void {
    this.mood.release();
    for (const x of [this.face, this.heart, this.beard, this.spikes, this.grove, this.darts, this.maze]) x.dispose();
    super.dispose();
  }
}
