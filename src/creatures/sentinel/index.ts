import * as T from 'three';
import type { Damage } from '../../contracts';
import type { Darts } from '../koruyucu/darts';
import { HOP, pulse, smooth, wrap, type Move } from '../koruyucu/encounter';
import { PENDULUM, SentinelBody } from './body';
import { CHARGE, GRIND, HAIL, MOLTEN, PILLAR, RAY, RIPPLE, RISE, SHARD, STONE, STRIKE, SWEEP, TOLLS } from './moves';

const { clamp, damp } = T.MathUtils;
const UP = new T.Vector3(0, 1, 0);
const DUSK = [{ dark: 0, gale: 0 }, { dark: 0.6, gale: 0.3 }, { dark: 0.78, gale: 0.5 }];
/** Çöktüğünde taşları yere yakın, yatık döner; açılan çan görünür kalır. */
const LOW_HALO = { height: 2.6, tilt: 0.12 };
/** Göğüsten püsküren alevin yere yayılması, m; uçana giden alevin hedefi aşması, m. */
const FLARE = 5, PAST = 9;

/** Dizleri üstünde uyuyan kalenin dövüşü: yumruk, sütun, çan, alev ve kendi taşları. */
export class Sentinel extends SentinelBody {
  protected simulate(dt: number): void {
    const { player: p, prey, halo, clip } = this;
    if (this.dormant && this.alive && !this.move && !this.bond?.lead) { if (p) this.play(RISE); else this.elapsed = 0; }
    this.mood.update(dt);
    this.waves.update(dt, this.time);
    this.cracks.update(dt, this.time);
    this.shards.update(dt);
    this.pillars.update(dt, this.alive ? p : undefined, this.alive ? prey : undefined);
    this.stones.update(dt, this.alive ? p : undefined, this.alive ? prey : undefined);
    if (this.held.visible && (clip !== 'throw' || this.since > 0)) this.held.visible = false;
    if (clip !== 'grind' && clip !== 'hail') { halo.rest(); if (clip === 'stagger') Object.assign(halo, LOW_HALO); }
    halo.show = +(this.phase > 0 && this.alive);
    halo.update(dt, this.time, this.position, this.yaw, this.ground());
    this.blaze.update(dt, this.time, clip === 'beam' && this.since > 0 && this.since < RAY.time[this.phase]!, false, false, this.zones.live);
    if (clip === 'calm') { this.mood.dark = this.mood.gale = 0; for (const x of [this.waves, this.shards, this.cracks]) x.hush(); }
  }

  // ── Hamleler ──────────────────────────────────────────────────────────────────────────────────────────────

  protected act(m: Move, since: number, dt: number): void {
    const { name } = m;
    if (name.startsWith('fist') || name === 'clap') this.hammer(name === 'clap', since, dt);
    else if (name === 'sweep' || name === 'backhand') this.scythe(m, since, dt);
    else if (name === 'throw') this.uproot(since);
    else if (name === 'swat') this.swat(m, since);
    else if (name === 'charge') this.rush(m, since, dt);
    else if (name === 'toll') { for (const t of TOLLS) if (this.at(t)) this.chime(t); }
    else if (name === 'beam') this.burn(m, since, dt);
    else if (name === 'hail') this.pelt(since, dt);
    else if (name === 'grind') this.grind(m, since);
    else if (name === RISE && this.at(-1.05)) { this.land(this.position, 4, 0, 0.4); this.burst.shed(this.weakPoints[2]!, 24, 5); }
  }
  /** Hedefi yumruğun yetişeceği yere çeker. */
  private within(far: number): void {
    const d = clamp(this.gap2(this.target), STRIKE.near, far), a = this.bearing(this.target);
    this.target.set(this.position.x - Math.sin(a) * d, this.target.y, this.position.z - Math.cos(a) * d);
  }
  private gap2(at: T.Vector3): number { return Math.hypot(at.x - this.position.x, at.z - this.position.z); }
  private hammer(both: boolean, since: number, dt: number): void {
    this.within(this.wrist[this.hand] ? STRIKE.far : STRIKE.loose);
    if (since < -0.3 && pulse(this.time, 0.07, dt)) for (const i of both ? [0, 1] : [this.hand]) { this.onBone(this.tip, i ? 'dirsek_p' : 'dirsek_n', i ? 4.35 : -4.35, 6, 0); this.burst.shed(this.tip, 2, 1.6); this.burst.dust(this.tip, 0.5, 1, 1.3, 0.8, -0.6); }
    if (since < STRIKE.from || since > STRIKE.until) return;
    for (const i of [0, 1]) {
      if (!both && i !== this.hand) continue;
      const s = both ? (i ? 1.5 : -1.5) : 0;
      this.aim.copy(this.target);
      this.aim.x += Math.cos(this.yaw) * s; this.aim.z -= Math.sin(this.yaw) * s;
      this.aim.y = this.ground(this.aim.x, this.aim.z) + STRIKE.high;
      this.arms.reach(i, this.aim, 1);
    }
  }
  /** Yumruk yeri baştan başa tarar; üstünden zıplanır. */
  private scythe(m: Move, since: number, dt: number): void {
    const s = this.left ? 1 : -1, i = this.hand, k = clamp((since + 0.12) / SWEEP.time, 0, 1), reach = clamp(this.gap(), SWEEP.near, SWEEP.far) - 0.6, p = this.prey;
    if (since < -0.12 || since > SWEEP.time + 0.15) return;
    this.ahead(this.aim, reach, s * SWEEP.wide * (1 - 2 * smooth(k, 0, 1)));
    this.aim.y = this.ground(this.aim.x, this.aim.z) + SWEEP.high;
    this.arms.reach(i, this.aim, 1);
    if (k < 0.06 || k === 1) return;
    const hand = this.arms.hands[i]!;
    if (p && !this.touched && this.gap(p) < reach + SWEEP.past && Math.abs(wrap(this.bearing(p.position) - this.bearing(hand))) < SWEEP.half && p.position.y - this.ground(p.position.x, p.position.z) < HOP) { this.touched = true; this.deal(p, m.damage, m.element, this.position); this.ctx.cameraFx.shake(0.5, 0.25); }
    if (!pulse(this.time, 0.034, dt)) return;
    this.tip.set(hand.x, this.ground(hand.x, hand.z), hand.z);
    this.burst.dust(this.tip, 1.2, 4, 2.8, 3, 2.2);
    this.burst.rubble.burst(this.tip, 3, 1.2, 0.55, 6, 6);
    this.burst.scars.add(this.tip.x, this.tip.z, 2);
  }
  /** Yumruğunu toprağa sokar, gömülü sütunu söker, omzunun üstünden fırlatır. */
  private uproot(since: number): void {
    const s = this.left ? 1 : -1, hand = this.arms.hands[this.hand]!;
    if (since > -1.35 && since < -0.8) { this.ahead(this.aim, 7.4, s * 0.55); this.aim.y = this.ground(this.aim.x, this.aim.z) + 0.8; this.arms.reach(this.hand, this.aim, 1); }
    if (this.at(-0.9)) { this.held.visible = true; this.land(hand, 2.4, 0, 0.5); }
    if (!this.held.visible) return;
    const up = smooth(since, -0.9, -0.35);
    this.held.position.copy(hand);
    this.held.scale.setScalar(PILLAR.size! * smooth(since, -0.95, -0.7));
    this.held.rotation.set(-1.35 + 1.1 * up, this.yaw + Math.PI, 0.25 * s * (1 - up), 'YXZ');
    if (since < -0.2) this.burst.dust(hand, 0.8, 1, 1.4, 1, -1);
  }
  private launch(): void {
    const n = this.phase ? 3 : 1, from = this.arms.hands[this.hand]!;
    this.held.visible = false;
    for (let i = 0; i < n; i++) this.hurl(this.pillars, PILLAR, from, i % 2 && this.mate ? this.mate.position : this.target, (i - (n - 1) / 2) * 0.24, i * 0.05);
    this.burst.dust(from, 1.6, 8, 2.4, 3, 1);
    this.ctx.cameraFx.shake(0.35, 0.25);
  }
  /** Düşüşünü hesaplayıp hedefin göğsüne atar. */
  private hurl(darts: Darts, spec: typeof PILLAR, from: T.Vector3, at: T.Vector3, turn = 0, delay = 0): void {
    const { dir } = this;
    dir.subVectors(at, from);
    const t = dir.length() / spec.speed;
    dir.y += 0.9 + (spec.gravity ?? 0) * t * t / 2;
    darts.throw(spec, from, dir.applyAxisAngle(UP, turn), delay);
  }
  private swat(m: Move, since: number): void {
    if (since < STRIKE.from || since > 0.4) return;
    this.arms.reach(this.hand, this.aim.copy(this.target).setY(this.target.y + 0.8), 1);
    if (!this.at(0.03)) return;
    const at = this.arms.hands[this.hand]!;
    this.burst.arc(at, 3.4, this.yaw, 4, 1.1, { fade: 0.35, flat: 0.5, grow: 1.4 });
    this.burst.rubble.burst(at, 8, 1.2, 0.5, 7, 3);
    if (this.blastHit(at, m.radius, m.damage, m.element)) this.ctx.cameraFx.shake(0.6, 0.3);
  }
  private rush(m: Move, since: number, dt: number): void {
    const span = clamp((this.gap2(this.target) + CHARGE.past) / CHARGE.speed, CHARGE.least, CHARGE.most), p = this.prey;
    if (this.at(-0.1)) this.mark.set(span, 0, 0);
    if (since < -0.1) return;
    const on = since < this.mark.x, v = on ? CHARGE.speed : 0;
    this.push(-Math.sin(this.yaw) * v, -Math.cos(this.yaw) * v, dt, on ? 9 : 4);
    if (!on) return;
    if (p && !this.touched && this.gap(p) < CHARGE.hit + p.radius && p.position.y < this.position.y + 7) { this.touched = true; this.deal(p, m.damage, m.element, this.position); this.ctx.cameraFx.shake(0.8, 0.35); }
    if (pulse(this.time, 0.05, dt)) { this.burst.dust(this.position, 2.4, 4, 3.2, 3, 2.2); this.burst.rubble.burst(this.position, 2, 2, 0.5, 5, 5); }
    if (since + dt >= this.mark.x) this.land(this.ahead(this.aim, 3.5), 4, 14, 0.7);
  }
  /** Çan çalar: kor halka yere yayılır. */
  private chime(t: number): void {
    this.bellSpeed = (this.bell > 0 ? -1 : 1) * PENDULUM.ring;
    this.waves.send(this.position, RIPPLE.from, RIPPLE.far, RIPPLE.speed * (1 + 0.2 * +(t > 1)), RIPPLE.damage, RIPPLE.tall, 0.9);
    this.ctx.audio.play('sentinel.bell', { at: this.weakPoints[2]! });
    this.burst.sparks(this.weakPoints[2]!, 14, 7);
    this.burst.dust(this.position, 3, 8, 3, 6, 1);
    this.ctx.cameraFx.shake(0.35, 0.3);
    this.ctx.atmosphere.impulse(this.position.x, this.position.z, 20, 1.6, 0.5);
  }
  /** Göğsünden inen ışın oyuncuyu kovalar, geçtiği yeri eritir. */
  private burn(m: Move, since: number, dt: number): void {
    const { mark, phase, blaze, prey: p } = this;
    if (since < 0) { this.ahead(mark, RAY.first, this.left ? 0.5 : -0.5).setY(this.ground(mark.x, mark.z)); if (since > -1.2 && pulse(this.time, 0.05, dt)) this.burst.sparks(this.weakPoints[2]!, 2, 3); return; }
    if (since > RAY.time[phase]!) return;
    const to = this.player?.position ?? this.target, d = this.dir.subVectors(to, mark).length();
    mark.addScaledVector(this.dir, Math.min(1, RAY.speed[phase]! * dt / Math.max(d, 0.01)));
    const air = this.flying;
    if (!air) mark.y = damp(mark.y, this.ground(mark.x, mark.z), 9, dt);
    const mouth = this.weakPoints[2]!;
    this.aim.copy(mark);
    if (air) this.aim.addScaledVector(this.dir.subVectors(mark, mouth).normalize(), PAST);
    blaze.stream(mouth, this.aim, since / 0.25, FLARE);
    this.turnTo(this.bearing(mark), dt, 0.8);
    if (p && this.time - this.stung > RAY.every && this.dir.subVectors(p.position, mark).length() < RAY.reach + p.radius) { this.stung = this.time; this.deal(p, m.damage, m.element, this.position, 0.2); }
    if (air) return;
    if (pulse(this.time, 0.04, dt)) this.burst.sparks(mark, 4, 8);
    if (pulse(this.time, RAY.trail, dt)) { this.zones.add('kor', mark.x, mark.z, MOLTEN); this.ctx.cameraFx.shake(0.16, 0.2); }
    if (pulse(this.time, RAY.crack, dt)) { this.cracks.open(mark.x, mark.z, 3.4, MOLTEN.life - 1, 5); this.ctx.marks.add({ kind: 'scorch', x: mark.x, z: mark.z, radius: 2, strength: 0.7, seed: Math.round(this.time * 60) }); }
  }
  /** Halkanın taşları sırayla üstüne yağar. */
  private pelt(since: number, dt: number): void {
    const { halo } = this, n = HAIL.n[this.phase]!, i = Math.floor(since / HAIL.every);
    halo.height = 11.5; halo.haste = 3; halo.radius = 7.4;
    if (since < 0 || i >= n || Math.floor((since - dt) / HAIL.every) === i || !this.player) return;
    this.aim.copy(this.foe(i)!.position).addScaledVector(this.toward, 0.12 * (i % 4));
    this.aim.x += Math.sin(i * 2.4) * HAIL.spread * (i % 3) / 2; this.aim.z += Math.cos(i * 2.4) * HAIL.spread * (i % 3) / 2;
    const from = halo.take(i * 5 + 3 * +this.left);
    this.burst.sparks(from, 3, 4);
    this.hurl(this.stones, STONE, from, this.aim);
  }
  /** Halka yere iner, açılır, geri kapanır: içinden ve üstünden atlanır. */
  private grind(m: Move, since: number): void {
    const { halo } = this, p = this.prey, out = since < GRIND.time, k = out ? smooth(since, 0, GRIND.time) : 1 - smooth(since, GRIND.time, GRIND.time * 2);
    if (since > GRIND.time * 2.1) { halo.rest(); return; }
    Object.assign(halo, { height: GRIND.height, tilt: 0, haste: since < -0.2 ? 1.6 : 3.4, radius: GRIND.near + (GRIND.far - GRIND.near) * Math.max(0, k) });
    if (since < -0.1) return;
    if (this.at(GRIND.time)) this.touched = false;
    if (p && !this.touched && Math.abs(this.gap(p) - halo.reach) < GRIND.thick && p.position.y - this.ground(p.position.x, p.position.z) < GRIND.high) { this.touched = true; this.deal(p, m.damage, m.element, this.position); this.ctx.cameraFx.shake(0.5, 0.3); }
    const c = halo.chunks[Math.floor(this.time * 60) % halo.chunks.length]!;
    this.tip.set(c.at.x, this.ground(c.at.x, c.at.z), c.at.z);
    this.burst.dust(this.tip, 0.8, 2, 2.4, 2.4, 1.8);
    this.burst.sparks(this.tip, 2, 5);
  }

  protected impact(m: Move): void {
    const { name } = m, { target } = this;
    if (name.startsWith('fist')) this.strike(target, m, 0.8);
    else if (name === 'clap') { this.strike(target, m, 1); this.waves.send(this.tip, m.radius * 0.6, 15, 10, m.damage * 0.5, 1.3, 0.35 + 0.4 * +(this.phase > 0)); }
    else if (name === 'throw') this.launch();
    else if (name === 'stomp') this.stomp(m);
    else if (name === 'hail' || name === 'grind') this.ctx.cameraFx.shake(0.4, 0.6);
  }
  private strike(at: T.Vector3, m: Move, force: number): void {
    this.land(at, m.radius, m.damage, force);
    this.cracks.open(at.x, at.z, m.radius * 1.9, this.phase ? 2 : 0.25, 6);
    this.ctx.cameraFx.punch(-3.5 * force, 0.22);
    if (this.phase === 2) this.shards.ring(this.tip, m.radius + 1.8, 9, 2.4, 0.4, 0.1, 1.6);
  }
  /** Topuk: yakındakini ezer, ayağından oyuncuya taş diken dizileri koşar. */
  private stomp(m: Move): void {
    const lanes = this.phase ? 3 : 1, to = this.bearing(this.target);
    this.ahead(this.aim, 1, this.left ? 1 : -1);
    this.land(this.aim, m.radius, m.damage, 0.8);
    this.waves.send(this.aim, 2, 13, 10, m.damage * 0.6, 1.1, 0.25 * (1 + this.phase));
    this.cracks.open(this.aim.x, this.aim.z, 7, 0.3, 7);
    for (let lane = 0; lane < lanes; lane++) for (let d = SHARD.first, i = 0; d < SHARD.long; d += SHARD.step, i++) {
      const a = to + (lane - (lanes - 1) / 2) * SHARD.spread + 0.06 * Math.sin(i * 1.9 + lane);
      this.shards.grow(this.position.x - Math.sin(a) * d, this.position.z - Math.cos(a) * d, 2.1 + 0.6 * Math.sin(i * 2.3) + 0.06 * i, a + Math.PI, 0.35, i * SHARD.time - 0.15, i * SHARD.time + 1.5, 1.1);
    }
  }
  protected onPhase(phase: number): void {
    const { burst, position: p } = this;
    Object.assign(this.mood, DUSK[phase]);
    this.held.visible = false;
    burst.slam(p, 7, 1);
    burst.rubble.burst(p, 26, 6, 0.9, 6, 12);
    this.cracks.open(p.x, p.z, 11 + 4 * phase, 7, 9);
    this.shards.ring(p, 8.5 + phase, 16, 3, 0.5, 0.45, 2.6);
    for (let i = 0; i < phase; i++) this.waves.send(p, 1 - i * 5, 26, 13, 0, 1.8, 1);
    burst.sparks(this.weakPoints[2]!, 60, 12);
    this.bellSpeed = PENDULUM.ring * 1.4;
    this.ctx.cameraFx.shake(0.8, 1.6);
  }
  protected onCollapse(): void {
    this.held.visible = false;
    this.land(this.ahead(this.aim, 2.5), 4.4, 0, 1);
    this.shards.hush();
    this.waves.hush();
    this.burst.rubble.burst(this.weakPoints[2]!, 14, 1.8, 0.7, 4, 5);
    this.burst.shed(this.weakPoints[2]!, 24, 6);
    this.bellSpeed = -PENDULUM.ring;
  }
  protected recoil(d: Damage, k: number): void {
    const side = Math.sin(this.yaw) * d.dir.z - Math.cos(this.yaw) * d.dir.x;
    this.rig.kick('kale', 0.9 * k, 0.9 * side * k, 0.5 * side * k);
    this.rig.kick('gozcu', 1.5 * k, 1.8 * side * k, 0.9 * side * k);
    for (const i of [0, 1]) this.arms.kick(i, side * 4 * k, 2 * k, 4 * k);
    this.bellSpeed += PENDULUM.blow * k;
  }
}
