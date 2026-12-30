/** Uzaktaki oyuncunun bu ekrandaki bedeni: gerçek kahraman, gelen durumlarla yürür. Düelloda büyülerin hedefidir; canını yalnız sunucu değiştirir. */
import { Vector3 } from 'three';
import type { Combatant, Damage, GameContext, Weapon } from '../contracts';
import type { Hold } from '../combat/hold';
import type { Body } from '../core/combat';
import type { Player } from '../player';
import { ACTS, AnimMachine, MOVES, type ActName, type AnimFacts, type MoveName } from '../player/anim';
import type { BodyView, HeroBody } from '../player/figure';
import { BODY, LAND } from '../player/tuning';
import { HEALTH } from './balance';
import { MODES, type Gear, type Pose } from './protocol';
import type { Track } from './track';

const WIND_SPEED = 5;
/** Seyrek kıpırdayan beden bundan uzun adımı bekletmez, sn. */
const LONGEST = 0.05;
/** Uçuştan ayrılan ayak yere bundan yakınsa konmuştur, m. */
const TOUCH = 0.6;
const RIDE = MODES.indexOf('ride'), AIR = MODES.indexOf('air');
const isMove = (a: string): a is MoveName => (MOVES as readonly string[]).includes(a);
const isAct = (a: string): a is ActName => (ACTS as readonly string[]).includes(a);

/** Donanımın bedende görünen yanı. */
type Look = Pick<Gear, 'outfit'>;

export class Puppet implements Body {
  readonly radius = BODY.radius;
  readonly height = BODY.height;
  maxHp = HEALTH;
  readonly rooted = true;
  readonly steered = true;
  readonly position = new Vector3();
  hp = HEALTH;
  /** Vuruşun değdiği anda çağrılır; canı düşürmez, sunucuya bildirilir. */ struck: ((d: Damage) => void) | null = null;
  body: HeroBody | null = null;
  readonly anim = new AnimMachine();
  readonly view: BodyView;
  private readonly facts: AnimFacts = { mode: 'ground', flatSpeed: 0, vy: 0, dashing: false, rolling: false, down: false };
  private readonly gaze = { yaw: 0, pitch: 0 };
  private turned = 0;
  private roll = 0;
  private mode = 0;
  private here = false;
  private hid = false;
  private owed = 0;
  private worn: { gear: Look; kit: readonly Weapon[]; weapon: Weapon } | null = null;

  constructor(private readonly ctx: GameContext, readonly id = 'rakip', readonly team: Combatant['team'] = 'enemy') {
    this.view = { anim: this.anim, position: this.position, velocity: new Vector3(), wind: new Vector3(), yaw: 0, pitch: 0, roll: 0, speed: 0, time: 0, tumble: 0, spin: 0, spinSide: 1, gaze: this.gaze, saddle: null, glow: 1, ground: (x, z) => Math.max(ctx.terrain.heightAt(x, z), ctx.solids.topAt(x, z, this.position.y)) };
  }
  get alive(): boolean { return this.here && this.hp > 0; }
  /** Bakılan yön, yer düzleminde. */
  facing(out: Vector3): Vector3 { return out.set(-Math.sin(this.view.yaw), 0, -Math.cos(this.view.yaw)); }

  wear(body: HeroBody): void { this.body?.dispose(); this.body = body; body.object.visible = this.here && !this.hid; this.ctx.scene.add(body.object); if (this.worn) this.dress(this.worn.gear, this.worn.kit, this.worn.weapon); body.settle(this.view); }
  /** Donanımı, üstündeki silahlar ve eldeki. */
  dress(gear: Look, kit: readonly Weapon[], weapon: Weapon): void {
    const was = this.worn; this.worn = { gear, kit, weapon }; if (!this.body) return;
    this.body.carry?.(kit); this.body.hold(weapon); void this.body.dress?.(gear.outfit, was === null || was.gear.outfit === gear.outfit);
  }
  hold(weapon: Weapon): void { if (!this.worn || this.worn.weapon === weapon) return; this.worn.weapon = weapon; this.body?.hold(weapon); }
  hit(d: Damage): void { if (!this.alive || !this.struck) return; this.struck(d); this.ctx.events.emit('combat:hit', { target: this, damage: d }); }

  /** Yeni raunt ya da yeni rakip: beden yerine konur, hareketler unutulur. */
  place(x: number, y: number, z: number, yaw: number): void {
    this.position.set(x, y, z); this.view.velocity.set(0, 0, 0); this.view.yaw = yaw; this.view.pitch = this.view.roll = this.view.speed = this.view.tumble = 0; this.roll = this.mode = 0; this.anim.reset(); this.show(true); this.body?.settle(this.view);
  }
  show(on: boolean): void { this.here = on; if (this.body) this.body.object.visible = on && !this.hid; }
  /** Kadrajın dışında kalan beden çizilmez, kıpırdamaz; dönünce kumaşı yerinden başlar. */
  hide(on: boolean): void { if (on === this.hid) return; this.hid = on; this.show(this.here); if (!on) this.body?.settle(this.view); }

  /** Yer ve hız ara değerlenmiş durumdan, hareket en son gelen haberden: beden büyüsünden geç kalmaz. */
  follow(track: Track, server: number, dt: number): void {
    const { latest } = track; if (!latest || !this.here) return;
    const pose = track.sample(server, dt), { view, facts } = this, { velocity } = view;
    this.position.fromArray(pose.p); velocity.fromArray(pose.v); view.yaw = pose.r[0]; view.pitch = pose.r[1]; view.roll = pose.r[2];
    if (this.mode === AIR && pose.mode !== AIR && pose.p[1] - view.ground!(pose.p[0], pose.p[2]) < TOUCH) this.anim.touchDown(); this.mode = pose.mode;
    this.act(latest);
    facts.mode = MODES[pose.mode] ?? 'ground'; facts.flatSpeed = Math.hypot(velocity.x, velocity.z); facts.vy = velocity.y; facts.dashing = (pose.f & 1) > 0; facts.rolling = (pose.f & 2) > 0; facts.down = this.hp <= 0;
    this.roll = facts.rolling ? this.roll + dt : 0; view.tumble = facts.rolling ? Math.min(1, Math.max(0.001, this.roll / LAND.rollSeconds)) : 0;
    view.speed = pose.mode === RIDE ? velocity.length() : facts.flatSpeed; this.gaze.yaw = pose.r[0]; this.anim.update(dt, facts);
  }
  /** Hazırlıkta yerinde durur, gelen durumlara bakmaz. */
  rest(dt: number): void { const { facts } = this; facts.mode = 'ground'; facts.flatSpeed = facts.vy = 0; facts.dashing = facts.rolling = facts.down = false; this.anim.update(dt, facts); }
  /** `late`: bu kare yalnız yeri yürür, kıpırtısı sonraki kareye kalır. */
  draw(dt: number, time: number, late = false): void {
    if (!this.body || !this.here || this.hid) { this.owed = 0; return; } const step = this.owed + dt, { wind } = this.ctx.atmosphere;
    if (late && step + dt <= LONGEST) { this.owed = step; this.body.object.position.copy(this.position); return; } this.owed = 0;
    this.view.time = time; this.view.wind.set(wind.x, 0, wind.z).multiplyScalar(wind.strength * WIND_SPEED); this.body.update(step, this.view);
  }
  dispose(): void { this.body?.dispose(); this.body = null; }

  private act({ act, an }: Pose): void {
    if (an === this.turned) return; this.turned = an; const { anim } = this;
    if (isMove(act)) anim.perform(act); else if (isAct(act)) { if (anim.move?.startsWith('charge')) anim.perform(null); anim.play(act, act === 'bow_draw'); } else { anim.let('bow_draw'); if (anim.move?.startsWith('charge')) anim.perform(null); }
  }
}

/** Bu karenin durumu, yola çıkacak hâliyle. `most`: dolumun bildirilen en uzun süresi, sn. */
export function poseOf(player: Player, gestures: Gestures, loading: Hold | null, most: number): Omit<Pose, 't'> {
  const { motion, rig } = player, { pos, vel } = motion;
  return { p: [pos.x, pos.y, pos.z], v: [vel.x, vel.y, vel.z], r: [motion.yaw % (Math.PI * 2), motion.pitch, motion.roll], mode: MODES.indexOf(motion.mode), f: Number(motion.dashLeft > 0) | (Number(motion.rollLeft > 0) << 1) | (Number(!player.alive) << 2) | (Number(rig.aiming) << 3), act: gestures.act, an: gestures.an, load: loading?.key ?? '', lt: Math.min(most, loading?.load.time ?? 0) };
}

/** Yerel bedenin oynadığı hareketi sayar: her yeni başlangıç sayacı artırır, karşı ekran aynısını başlatır. */
export class Gestures {
  act = ''; an = 0;
  private age = 0;
  private moveAge = 0;
  private lastAct: string | null = null;
  private lastMove: string | null = null;

  watch(a: AnimMachine): void {
    const move = a.move !== this.lastMove || a.moveAge < this.moveAge, act = a.act !== this.lastAct || a.actAge < this.age;
    this.moveAge = a.moveAge; this.age = a.actAge; this.lastMove = a.move; this.lastAct = a.act;
    if (move && (a.move || this.act.startsWith('charge') || this.act.startsWith('plunge'))) this.say(a.move ?? ''); if (act && (a.act || this.act === 'bow_draw')) this.say(a.act ?? '');
  }
  private say(name: string): void { this.act = name; this.an++; }
}
