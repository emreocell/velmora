import * as T from 'three';
import type { Damage } from '../../contracts';
import { CELL } from '../../fx/particles/atlas';
import type { Matter } from '../koruyucu/burst';
import { Darts } from '../koruyucu/darts';
import { Guardian, HOP, wrap } from '../koruyucu/encounter';
import { Legs } from '../koruyucu/legs';
import { Mood } from '../koruyucu/mood';
import { Spikes } from '../koruyucu/spikes';
import type { SkinnedView } from '../koruyucu/view';
import { Blaze } from '../last-guardian/blaze';
import { Fissures } from '../last-guardian/fissure';
import { Arms } from './arms';
import { exhibited } from './encounter';
import { Halo } from './halo';
import { Waves } from './light';
import { BELL, MOVES, RISE, SHARD, WRIST } from './moves';
import { BEATS, HOLDS, MIRROR, POSES } from './poses';

const { clamp, damp } = T.MathUtils;
/** Çanın gövdesi, askıdan sarkarken. */
const BELL_AT = [0, 8.7, -1.55] as const;
/** Çan sarkaçtır: yayı, sönümü, adımın ve vuruşun verdiği hız. */
export const PENDULUM = { pull: 26, fade: 1.1, step: 0.35, ring: 3.4, blow: 1.6 };
const CAGE_OPEN = 1.75;

const MATTER: Matter = {
  stone: '#9a8468', dust: '#d9bd8e', ink: '#fff0cf', edge: '#ffb45a', shed: { cell: CELL.chip, color: '#b79c78', size: 0.42 },
  scar: { deep: '#2a1b18', lip: '#b89a72' }, rubble: { flat: 1, hewn: true },
};

/** Dizleri üstünde uyuyan kale: iki bilek mührü yumruklarını tutar; kırılınca kendi taşları çevresinde döner, göğsündeki çan açılır. */
export abstract class SentinelBody extends Guardian {
  readonly kind = 'stone-sentinel';
  readonly model = this.kind;
  readonly height = 14;
  readonly radius = 4;
  protected override readonly girth = 1.3;
  readonly maxHp = WRIST.hp * 2 + BELL;
  readonly moves = MOVES;
  readonly weakPoints = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  /** Bilekleri önceden kırılmış: hikâyede kalınan yerden başlar. */ freed = false;
  protected readonly gates = [];
  /** İlk koruyucudur: temposu bir aşama geriden gelir. */ protected readonly fury = -1;
  protected readonly pivot = 5.2;
  protected readonly poses = POSES;
  protected readonly beats = BEATS;
  protected readonly gait = { near: 6, far: 10, speed: 2.4, side: 0.55, turn: 1.15, leash: 18 };
  protected readonly grit = { hide: 0.45, soft: 1.5, tough: 330, down: 5.4 };
  protected readonly matter = MATTER;
  protected arms!: Arms;
  protected halo!: Halo;
  protected blaze!: Blaze;
  protected waves!: Waves;
  protected cracks!: Fissures;
  protected shards!: Spikes;
  protected pillars!: Darts;
  protected stones!: Darts;
  protected held!: T.Mesh;
  protected mood!: Mood;
  protected readonly wrist = new Float32Array(2);
  get parts(): Float32Array { return this.wrist; }
  protected dormant = true;
  protected left = false;
  protected stung = -9;
  protected cage = 0;
  protected bell = 0;
  protected bellSpeed = 0;
  protected readonly aim = new T.Vector3();
  protected readonly tip = new T.Vector3();
  protected readonly dir = new T.Vector3();
  protected readonly mark = new T.Vector3();
  /** Eski klip sergisinin okuduğu yüz. */
  readonly fight = this.exhibit();

  protected setup(): void {
    const { ctx, view } = this, { scene, terrain } = ctx, skin = view as SkinnedView, part = (n: string): T.BufferGeometry => skin.extras.get(n)!.clone();
    const hurt = (d: { damage: number }, at: T.Vector3, dir: T.Vector3): void => { if (this.prey) this.deal(this.prey, d.damage, null, this.aim.copy(at).sub(dir)); this.burst.rubble.burst(at, 8, 0.7, 0.5, 5, 6); };
    const column = part('sutun').rotateX(Math.PI / 2).scale(1.45, 1.45, 1.45), rock = part('tas'), stump = part('tas');
    stump.computeBoundingBox();
    const { min, max } = stump.boundingBox!;
    this.arms = new Arms(view, HOLDS, 'dur');
    this.legs = new Legs(view, ['n', 'p'].map((s, team) => ({ hip: `but_${s}`, knee: `diz_${s}`, foot: `ayak_${s}`, team })), { reach: 1.7, lift: 1, time: [0.42, 0.85], curl: 0.25, stretch: 1.12 }, (at) => this.tread(at));
    this.halo = new Halo(scene, ['kemer', 'kule', 'tas'].map(part), skin.stuffPaint);
    this.blaze = new Blaze(scene);
    this.waves = new Waves(scene, this.floor, new T.Color(MATTER.dust), (w) => this.pass(w));
    this.cracks = new Fissures(scene, terrain, 8);
    this.shards = new Spikes(scene, [stump.translate(0, -min.y, 0).scale(0.62, 1.35, 0.62)], skin.stuffPaint, terrain, 60, (max.y - min.y) * 1.35, (at, size) => this.pierce(at, size));
    this.pillars = new Darts(scene, terrain, column, skin.stuffPaint(), 6, hurt, (at, d) => this.land(at, 2.6, d.damage * 0.7));
    this.stones = new Darts(scene, terrain, rock, skin.stuffPaint(), 24, hurt, (at) => { this.burst.slam(at, 1.5, 0.25); this.burst.rubble.burst(at, 5, 0.6, 0.45, 4, 4); });
    this.held = new T.Mesh(column.clone(), skin.stuffPaint());
    this.held.castShadow = true;
    scene.add(this.held);
    this.mood = new Mood(ctx.atmosphere, 0.9);
  }
  protected restore(): void {
    this.phase = this.freed ? 1 : 0;
    this.wrist.fill(this.freed ? 0 : WRIST.hp);
    if (this.freed) this.hp = BELL;
    this.dormant = !this.freed;
    this.left = this.held.visible = false;
    this.stung = -9;
    this.cage = this.phase;
    this.bell = this.bellSpeed = 0;
    this.mood.release();
    for (const x of [this.halo, this.blaze, this.waves, this.cracks, this.shards, this.pillars, this.stones]) x.clear();
    this.halo.show = this.phase;
    this.legs!.weight.fill(+!this.kneeling);
    this.legs!.reset();
    for (const i of [0, 1]) this.arms.free(i, this.phase);
    this.arms.aim(this.dormant ? 'uyku' : 'dur');
    this.arms.jump();
  }
  play(name: string): void {
    super.play(name);
    if (!this.move) return;
    this.dormant = false;
    const { x, z } = this.target, side = (x - this.position.x) * Math.cos(this.yaw) - (z - this.position.z) * Math.sin(this.yaw);
    this.left = this.move.link ? !this.left : side < 0;
  }
  get turns(): number { return +this.left; } set turns(bits: number) { this.left = !!bits; }
  protected stance(): string {
    if (this.dormant && this.clip === 'idle') return 'uyku';
    const name = this.clip + MIRROR;
    return this.left && name in BEATS ? name : this.clip;
  }
  protected get kneeling(): boolean { const { clip } = this; return this.dormant || clip === 'stagger' || clip === 'calm' || (clip === RISE && this.since < -1) || (clip === 'phase' && this.elapsed < 0.6); }
  protected get hand(): number { return this.left ? 0 : 1; }

  // ── Can ───────────────────────────────────────────────────────────────────────────────────────────────────

  activePoint(i: number): boolean { return this.alive && (this.phase ? i === 2 : i < 2 && this.wrist[i]! > 0 && this.clip !== 'phase'); }
  hit(d: Damage): void {
    // Yıldırım açık çana kükrerken de işler.
    if (this.phase && this.clip === 'phase' && this.alive && d.element === 'storm' && d.source === 'player') this.hurt(d, d.amount); else super.hit(d);
  }
  protected hurt(d: Damage, amount: number): void {
    if (this.phase) { this.hurtBell(d, amount); return; }
    const [a, b] = this.weakPoints as [T.Vector3, T.Vector3], i = !this.wrist[0] ? 1 : !this.wrist[1] ? 0 : +(b.distanceToSquared(d.point) < a.distanceToSquared(d.point));
    const full = this.weakPoints[i]!.distanceTo(d.point) < WRIST.reach && !this.opened ? d.amount : amount, dealt = Math.min(this.wrist[i]!, full);
    this.wrist[i] = this.wrist[i]! - dealt;
    this.hp -= dealt;
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
    if (!this.wrist[i]) this.unlock(i);
  }
  /** Çana yıldırım her an işler; ötekiler yalnız duruşu yorar, diz çökünce de son canı alamaz. */
  protected hurtBell(d: Damage, amount: number): void {
    const storm = d.element === 'storm', floor = this.phase === 1 ? BELL / 2 : +!storm;
    if (storm || this.opened) this.hp = Math.max(Math.min(this.hp, floor), this.hp - (storm ? Math.max(amount, d.amount) : amount));
    if (storm) { this.bellSpeed -= PENDULUM.blow * 2; this.ctx.audio.play('sentinel.bell', { at: this.weakPoints[2]! }); }
    this.ctx.events.emit('combat:hit', { target: this, damage: d });
    if (!this.hp) this.subside(); else if (this.phase === 1 && this.hp <= BELL / 2) this.advance();
  }
  /** Mühür kırılır, yumruk koldan kopar. */
  protected unlock(i: number): void {
    this.broke(i);
    if (this.wrist[1 - i]) this.collapse(); else this.advance();
  }
  protected broke(i: number): void {
    const at = this.weakPoints[i]!, { burst, ctx } = this;
    this.arms.free(i, 1);
    burst.sparks(at, 46, 12);
    burst.shed(at, 26, 8);
    burst.rubble.burst(at, 16, 1.1, 0.8, 7, 7);
    ctx.cameraFx.shake(0.6, 0.4);
    ctx.audio.play('sentinel.crack', { at });
  }
  protected subside(): void { super.subside(); this.ctx.events.emit('story:flag', { flag: 'sentinel.calm' }); }

  // ── Alan ──────────────────────────────────────────────────────────────────────────────────────────────────

  protected tread(at: T.Vector3): void {
    this.burst.dust(at, 1, 4, 2.2, 2.6, 1);
    this.ctx.cameraFx.shake(0.12, 0.16);
    this.bellSpeed += PENDULUM.step * (this.bell > 0 ? 1 : -1);
  }
  protected pierce(at: T.Vector3, size: number): void {
    this.burst.dust(at, 0.5, 2, 1.8, 2, 1.6);
    this.burst.rubble.burst(at, 2, 0.4, 0.4, 3, 5);
    if (this.alive && this.time - this.stung > 0.5 && this.blastHit(at, 0.8 + size * 0.2, SHARD.damage, null, 2.4)) this.stung = this.time;
  }
  /** Yerden açılan dalga oyuncunun ayağından geçti mi. */
  protected pass(w: { r: number; was: number; at: T.Vector3; damage: number }): boolean {
    const p = this.prey;
    if (!p || !this.alive) return false;
    const d = Math.hypot(p.position.x - w.at.x, p.position.z - w.at.z);
    if (d < w.was - p.radius || d > w.r + p.radius || p.position.y - this.ground(p.position.x, p.position.z) > HOP) return false;
    this.deal(p, w.damage, null, w.at);
    return true;
  }
  /** Ağır taşın yere inişi. */
  protected land(at: T.Vector3, radius: number, damage: number, force = 0.6): void {
    const { ctx, burst, tip } = this;
    tip.set(at.x, this.ground(at.x, at.z), at.z);
    if (damage) this.blastHit(tip, radius, damage, null, 4.5);
    burst.slam(tip, radius, force * 0.6);
    burst.rubble.burst(tip, Math.round(10 + 10 * force), radius * 0.6, 0.6, 7, 7);
    ctx.marks.add({ kind: 'crater', x: at.x, z: at.z, radius: radius * 0.85, strength: 0.6 + 0.3 * force, seed: Math.round(this.time * 60) });
    ctx.atmosphere.impulse(at.x, at.z, radius * 3.5, 2, 0.6);
    ctx.cameraFx.shake(0.35 + 0.4 * force, 0.4);
  }

  // ── Görünüm ───────────────────────────────────────────────────────────────────────────────────────────────

  protected place(): void { this.position.y = this.ground(); }
  protected animate(dt: number): void {
    const { rig, time: t, clip, player: p } = this, awake = +(!this.dormant && this.alive), breath = Math.sin(t * 1.1) * (0.35 + 0.65 * awake);
    rig.lay('kale', 0.018 * breath, 0.02 * Math.sin(t * 0.5) * awake);
    rig.lay('gozcu', -0.014 * breath, 0.05 * Math.sin(t * 0.43) * awake);
    if (p && awake && (clip === 'idle' || clip === 'hail')) rig.lay('gozcu', 0.35 * clamp(Math.atan2(p.position.y + 1 - this.position.y - 12, Math.max(6, this.gap())), -0.7, 0.6), 0.6 * clamp(wrap(this.bearing() - this.yaw), -1, 1));
    if (clip === 'phase') rig.lay('gozcu', 0.03 * Math.sin(t * 37), 0.03 * Math.sin(t * 29));
    this.cage = damp(this.cage, +(this.phase > 0 && (clip !== 'phase' || this.elapsed > 0.7)), 5, dt);
    rig.lay('kafes', 0, -CAGE_OPEN * this.cage + 0.05 * Math.sin(t * 1.9) * this.cage);
    this.bellSpeed += (-this.bell * PENDULUM.pull - this.bellSpeed * PENDULUM.fade) * dt;
    this.bell += this.bellSpeed * dt;
    rig.lay('can', clamp(this.bell, -0.7, 0.7), 0, 0.35 * this.bell * Math.sin(t * 0.7));
  }
  protected plant(dt: number): void {
    const { arms, rig, legs, time: t } = this, beats = BEATS[this.stance()] ?? BEATS.idle!, loose = this.kneeling ? 0.05 : 1, raised = this.clip === 'stomp' && this.since < -0.02 ? this.hand : -1;
    for (const i of [0, 1]) legs!.weight[i] = damp(legs!.weight[i]!, +(!this.kneeling && raised !== i), raised === i ? 12 : 7, dt);
    super.plant(dt);
    let { pose } = beats[0]!;
    for (const b of beats) if (this.since >= b.at) ({ pose } = b);
    arms.snap = rig.snap;
    arms.aim(pose);
    const swing = this.clip === 'idle' ? this.velocity.length() * 0.35 : 0;
    for (const i of [0, 1]) arms.sway(i, 0.2 * loose * Math.sin(t * 0.7 + i * 2), 0.25 * loose * Math.sin(t * 1.1 + i), (0.2 * Math.cos(t * 0.6 + i * 2) + swing * Math.sin(t * 2.2 + i * Math.PI)) * loose);
    arms.update(dt, this.group, t);
    for (const i of [0, 1]) this.view.bone(i ? 'muhur_p' : 'muhur_n').scale.setScalar(this.wrist[i] ? 1 : 0.001);
  }
  protected pose(): void {
    const worn = this.clip === 'stagger' ? 0.6 + 0.3 * Math.sin(this.time * 14) : 0;
    this.energy = this.dormant ? 0.1 : 0.5 + 0.55 * this.windup * +(this.clip !== RISE) + 0.22 * this.phase + 0.4 * worn + (this.clip === 'phase' ? 0.5 : 0);
    for (const i of [0, 1]) this.onBone(this.weakPoints[i]!, i ? 'muhur_p' : 'muhur_n', i ? 4.35 : -4.35, 3.06, 0);
    this.point(2, 'can', ...BELL_AT);
  }
  protected draw(dt: number): void {
    super.draw(dt);
    // Sakinleşince çan ılık bir közle yanar.
    this.view.uniforms.power.value += 0.35 * this.calm;
  }

  climb(_t: number, _out: T.Vector3): boolean { return false; }
  private exhibit() {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const own = this;
    return {
      get state() { return this.clip; }, get clip() { return exhibited(own.clip, own.dormant); }, get clipTime() { return own.elapsed; }, get phase(): number { return own.phase + 1; }, get hp() { return own.hp; },
      get left() { return own.wrist[0]!; }, get right() { return own.wrist[1]!; }, get climbing() { return own.opened && own.phase > 0; },
    };
  }

  dispose(): void {
    this.mood.release();
    for (const x of [this.halo, this.blaze, this.waves, this.cracks, this.shards, this.pillars, this.stones]) x.dispose();
    this.held.removeFromParent();
    this.held.geometry.dispose();
    (this.held.material as T.Material).dispose();
    super.dispose();
  }
}
