import { Vector3, type PerspectiveCamera } from 'three';
import type { Combatant } from '../contracts';
import { clamp, ease, lerp, smooth, Spring, wrap } from './maths';
import { airs } from '../fx/flight/airs';
import { cutaway } from '../render/cutaway';
import { sightline } from '../world/vegetation/sightline';
import { VEER, VIEW } from './steed/tuning';
import { Veer } from './steed/veer';
import type { Sightline } from './sightline';
import { CAMERA as C, FLY, GHOST, JUMP, RUSH } from './tuning';

export interface CameraSubject {
  position: Vector3; velocity: Vector3; yaw: number; pitch: number; roll: number; speed: number; riding: boolean; moving: boolean;
  /** 0..1 at sırtında: kol uzar, mercek hızla açılır. */ saddle?: number;
  /** Nalın salınışı: yükseklik, m, ve yatış, rad; sarsıntı ayarıyla çarpılmıştır. */ sway?: number; swayRoll?: number;
}
/** İki noktanın arası açık mı. */
export interface Outlook { open(from: Vector3, to: Vector3): boolean }
export interface CameraWorld {
  heightAt(x: number, z: number): number;
  /** Işının engele uzaklığı; engel yoksa `max`. */ sweep(from: Vector3, dir: Vector3, max: number, radius: number): number;
  /** Aynısı, yalnız arazi için. */ slope?(from: Vector3, dir: Vector3, max: number, radius: number): number;
  /** Yapıların görünen yüzeyleri, `reach` metre çevrede; katıların bilmediği çatıyı, direği, ipi de görür. */ walls?(centre: Vector3, reach: number): Outlook | null;
  /** Dev dövüşünde araya giren yapı. */ readonly line?: Sightline;
}

/** Derece cinsinden görüş açısının yarısı, radyan. */
const HALF_DEG = Math.PI / 360;
const pivot = new Vector3();
const arm = new Vector3();
const spot = new Vector3();

/** Omuz üstü yay kollu kamera. `yaw`/`pitch` oyuncunun nişanıdır ve asla kendi kendine sıçramaz. */
/** Göğse bu kadar yakın kamerada kahramanın eriyen payı; dikey ekranda daha erken başlar. */
export const ghostShare = (distance: number, aspect: number): number => GHOST.most * (1 - smooth(GHOST.near, GHOST.far, distance * lerp(GHOST.narrow, 1, smooth(0.5, 1.4, aspect))));

export class CameraRig {
  yaw = 0;
  pitch: number = C.restPitch;
  /** 0..1 hareket azaltma: yatış, hız açısı ve öne taşma küçülür. */ calm = 0;
  /** Bakış hızı çarpanı. */ sense = 1;
  /** Oyuncunun seçtiği uzaklık payı ve ona yumuşakça giden değeri. */ private chosen = 1;
  private far = 1;
  private readonly follow = new Vector3();
  private readonly rise = new Spring(0, C.riseHertz, 1);
  /** Nişan alınıyor. */ aiming = false;
  /** Göğe bakılan sahne. */ staged = false;
  /** Sahnede kameranın geçtiği omuz: sağ 1, sol -1. */ side = 1;
  private stage = 0;
  /** Büyük bir büyü iniyor: gök, hedef ve kahraman aynı kadrajda. */ vast = false;
  private vista = 0;
  /** Hedefin iriliği 0..1: dev koruyucuda kamera geri çekilir. */ private loom = 0;
  /** Devin tepesi, dünya y'si. */ private crown = 0;
  /** Kolun dev için uzadığı boy ve merceğin açıldığı derece. */ private span: number = C.giant.near;
  private widen = 0;
  private facing = 0;
  private zoom = 0;
  private ride = 0;
  private reach: number = C.walk.distance;
  /** Arkada yer daraldı 0..1 */ private tight = 0;
  /** Sırt duvarda 0..1 */ private pinned = 0;
  /** Yapının kahramanı örttüğü süre, sn, ve kolun buna uyması. */ private hidden = 0;
  private covered = false;
  private fov: number = C.fov;
  private readonly veer = new Veer();
  /** Omuzun açık payı 0..1. */ private open = 1;
  private roll = 0;
  private lean = 0;
  private pace = 0;
  private thrust = 0;
  private kick = 0;
  private fallen = 0;
  private fell = false;
  private frozen = 0;
  private slope = 0;
  /** Yeni yere konunca yamaç bakışı beklemeden oturur. */ private fresh = true;
  private quiet = 0;
  private fight = 0;
  private foe: Combatant | null = null;
  private foeAge = Infinity;
  private readonly foeAt = new Vector3();

  /** Bakış girdisi ve uçarken yan tuşlarla dönüş. */
  aim(dx: number, dy: number, steer: number, riding: boolean, dt: number): void {
    this.yaw = wrap(this.yaw - dx * this.sense - (riding ? steer * FLY.steer * dt : 0));
    this.pitch = clamp(this.pitch - dy * this.sense, C.pitchMin, C.pitchMax);
    this.quiet = dx || dy ? 0 : this.quiet + dt;
  }

  /** Tekerlek: çentik başına oranla yakınlaşır ya da uzaklaşır. */
  dolly(steps: number): void { this.chosen = clamp(this.chosen * Math.exp(steps * C.dolly.step), C.dolly.least, C.dolly.most); }

  /** Sahne ya da konuşma için bakışı yumuşakça çevirir. */
  turnTo(yaw: number, pitch: number, rate: number, dt: number): void {
    this.yaw = wrap(this.yaw + wrap(yaw - this.yaw) * ease(rate, dt));
    this.pitch = lerp(this.pitch, clamp(pitch, C.pitchMin, C.pitchMax), ease(rate, dt));
    this.quiet = 0;
  }

  /** Bakış bu yöne oturdu mu. */
  settled(d: Vector3, lower = 0): boolean { return Math.abs(wrap(Math.atan2(-d.x, -d.z) - this.yaw)) + Math.abs(Math.asin(d.y) - lower - this.pitch) < 0.03 && this.stage > 0.95; }

  /** Savaşta kadraja alınacak hedef; birkaç saniye vuruş olmazsa bırakılır. */
  focus(foe: Combatant): void {
    if (this.foe !== foe) this.foeAt.copy(foe.position);
    this.foe = foe;
    this.foeAge = 0;
  }

  snap(s: CameraSubject): void {
    this.yaw = s.yaw;
    this.pitch = C.restPitch;
    this.follow.copy(s.position);
    this.rise.set(s.position.y);
    this.ride = s.riding ? 1 : 0;
    this.reach = C.walk.distance;
    this.fov = C.fov;
    this.span = C.giant.near;
    this.roll = this.lean = this.widen = this.quiet = this.fight = this.zoom = this.stage = this.loom = this.vista = this.tight = this.pinned = this.hidden = 0;
    this.covered = false;
    this.pace = this.thrust = this.kick = this.fallen = this.frozen = 0;
    this.fell = false;
    this.foe = null;
    this.veer.reset();
    this.fresh = true;
  }

  update(dt: number, s: CameraSubject, world: CameraWorld, camera: PerspectiveCamera, extraFov: number): void {
    if (this.freeze(dt, s)) return;
    this.recenter(dt, s);
    this.trackFoe(dt, s);
    this.feel(dt, s);
    this.ride = lerp(this.ride, s.riding ? 1 : 0, ease(C.blend, dt));
    const ride = this.ride, calm = 1 - this.calm, { saddle = 0 } = s;
    this.zoom = lerp(this.zoom, this.aiming ? 1 : 0, ease(C.aim.rate, dt));
    const zoom = this.zoom * lerp(1, C.aim.rideShare, ride);
    this.stage = lerp(this.stage, this.staged ? 1 : 0, ease(C.stage.rate, dt));
    this.vista = lerp(this.vista, this.vast ? 1 : 0, ease(C.vista.rate, dt));
    const vista = this.vista * (1 - this.stage), giant = this.fight * this.loom * (1 - this.stage) * lerp(1, C.giant.zoom, zoom), above = Math.max(vista * (1 - zoom), giant), free = Math.max(above, this.stage);

    // Yatayda yakın, dikeyde ağır takip: zıplama kadrajı zıplatmaz. Hızlı düşüşte dikey takip sıkılaşır.
    const hertz = lerp(C.followHertz, C.rideFollowHertz, ride);
    const share = lerp(C.keepUp, C.flight.burstKeep, this.kick * calm);
    this.follow.x += this.catchUp(s.position.x - this.follow.x, s.velocity.x, hertz, dt, share);
    this.follow.z += this.catchUp(s.position.z - this.follow.z, s.velocity.z, hertz, dt, share);
    // Kameraya doğru ya da dar yerde yana atılan kahraman kadrajdan çıkmasın: o yönlerde gecikme sınırlıdır.
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), dx = s.position.x - this.follow.x, dz = s.position.z - this.follow.z;
    const back = Math.max(0, dx * sin + dz * cos - C.backLag * Math.min(1, this.reach / C.walk.distance)), side = dx * cos - dz * sin, over = side - clamp(side, -C.sideLag * this.reach, C.sideLag * this.reach);
    this.follow.x += sin * back + cos * over; this.follow.z += cos * back - sin * over;
    const slack = Math.max(ride, smooth(4, 18, Math.abs(s.velocity.y)));
    this.rise.step(s.position.y, dt);
    this.rise.value = lerp(this.rise.value, s.position.y + s.velocity.y * 0.04 * slack, ease(lerp(1, 13, slack), dt));

    this.tight = lerp(this.tight, 1 - smooth(C.tight.to, C.tight.from, this.reach), ease(C.tight.rate, dt));
    this.pinned = lerp(this.pinned, 1 - smooth(C.tight.pinned.to, C.tight.pinned.from, this.reach), ease(C.tight.rate, dt));
    const tight = this.tight * (1 - zoom) * (1 - this.stage), height = lerp(lerp(C.walk.height, C.ride.height, ride), C.stage.height, this.stage) + tight * lerp(C.tight.rise, C.tight.pinned.rise, this.pinned);
    pivot.set(this.follow.x, this.rise.value + height, this.follow.z);
    this.lean = lerp(this.lean, s.riding ? s.pitch * (s.pitch < 0 ? C.flight.diveFollow : C.pitchFollow) : 0, ease(2.4, dt));
    this.climb(dt, world);
    const pitch = this.over(this.pitch + this.lean + this.slope * (1 - ride) * (1 - zoom) * (1 - this.fight) * (1 - this.stage) * (1 - vista) + vista * C.vista.lift), yaw = this.yaw;
    const low = Math.min(pitch, lerp(pitch, lerp(C.vista.arm, C.giant.arm, giant), above)), flat = Math.cos(low);

    const room = clamp(camera.aspect / C.narrow.aspect, C.narrow.least, 1), shoulder = room * lerp(lerp(lerp(lerp(C.walk.shoulder, C.ride.shoulder, ride), lerp(C.tight.shoulder, C.tight.pinned.shoulder, this.pinned), tight), C.aim.shoulder, zoom), C.stage.shoulder * this.side, this.stage);
    this.shift(world, Math.cos(yaw) * shoulder, -Math.sin(yaw) * shoulder, saddle > 0.5 ? ease(VEER.shoulder, dt) : 1);
    if (this.fight > 0.01) {
      // Kol kısayken düşmana kayılmaz; yoksa kamera kahramanın önüne geçer.
      spot.subVectors(this.foeAt, pivot).multiplyScalar(C.fight.weight * this.fight * room * (1 - zoom) * (1 - this.tight));
      const n = spot.length();
      pivot.add(spot.multiplyScalar(n > C.fight.distance ? C.fight.distance / n : 1));
    }
    // Omuz, gecikme ve düşmana kayma üst üste binse de kahraman kadrajın içinde kalır.
    const px = s.position.x - pivot.x, pz = s.position.z - pivot.z, aside = px * cos - pz * sin, depth = Math.max(0, this.reach * flat - px * sin - pz * cos);
    const most = Math.tan(camera.fov * HALF_DEG) * camera.aspect * depth * C.sideKeep, stray = (aside - clamp(aside, -most, most)) * (1 - this.stage);
    pivot.x += cos * stray; pivot.z -= sin * stray;

    this.far = lerp(this.far, this.chosen, ease(C.dolly.rate, dt));
    const near = lerp(lerp(lerp(C.walk.distance * this.far + saddle * (VIEW.distance + s.speed * VIEW.perSpeed), C.ride.distance * this.far + s.speed * C.ride.perSpeed + this.thrust * C.flight.reach * calm, ride) + this.fallen * C.flight.plungeReach + this.fight * C.fight.distance * (1 - this.loom), C.aim.distance, zoom), C.stage.distance, this.stage), long = this.frame(dt, s, giant), want = Math.max(lerp(near, Math.max(near, C.vista.distance), vista), lerp(near, long, giant));
    arm.set(Math.sin(yaw) * flat, -Math.sin(low), Math.cos(yaw) * flat);
    this.veer.update(dt, world, s, spot.copy(pivot).addScaledVector(arm, this.reach), yaw, this.reach);
    pivot.x += cos * this.veer.value; pivot.z -= sin * this.veer.value;
    const clear = Math.max(0.6, this.room(dt, s, world, want, giant));
    this.reach = clear < this.reach ? Math.max(lerp(this.reach, clear, ease(C.retract, dt)), this.reach - C.haste * dt) : lerp(this.reach, clear, ease(C.extend, dt));
    camera.position.copy(pivot).addScaledVector(arm, this.reach);
    camera.position.y = Math.max(camera.position.y, world.heightAt(camera.position.x, camera.position.z) + lerp(lerp(C.clearance, C.vista.clearance, above), C.stage.clearance, this.stage));

    // Sahnede ve devin karşısında bakış yönü şaşmaz: kamera otların üstüne kalksa da aynı açıyla bakar.
    const feet = spot.set(this.follow.x, this.rise.value, this.follow.z), drop = Math.asin(clamp((camera.position.y - feet.y) / Math.max(1, camera.position.distanceTo(feet)), -1, 1)), half = camera.fov * HALF_DEG;
    const head = this.headAngle(camera), lift = giant * lerp(1, C.giant.ride, ride) * this.facing, raised = lerp(pitch, Math.max(pitch, head - half * C.giant.keep), lift);
    const top = lerp(raised, Math.min(raised, half * C.vista.keep - drop), above * smooth(C.vista.close, C.vista.open, this.reach)), level = Math.cos(top);
    this.widen = lerp(this.widen, clamp((head + drop) / C.giant.keep / 2 / HALF_DEG - this.fov, 0, C.giant.fov) * lift, ease(C.giant.rate, dt));
    camera.lookAt(spot.lerpVectors(pivot, camera.position, free).add(arm.set(-Math.sin(yaw) * level, Math.sin(top), -Math.cos(yaw) * level).multiplyScalar(8)));
    const twist = airs.spin > 0 ? airs.spinSide * -Math.sin(airs.spin * Math.PI) * C.flight.twist : 0;
    this.roll = lerp(this.roll, s.riding ? clamp(s.roll * C.rollFollow + twist, -C.flight.rollMost, C.flight.rollMost) * calm : 0, ease(C.rollRate, dt));
    // Bakış döndükten sonra eklenir: ufuk oynamaz, yalnız göz inip kalkar.
    camera.position.y += (s.sway ?? 0) * calm * (1 - this.stage);
    camera.rotateZ(this.roll + (s.swayRoll ?? 0) * calm * (1 - this.stage));
    const rush = smooth(RUSH.from, RUSH.to, s.riding ? s.speed : s.speed * lerp(0.6, VIEW.pace, saddle)) * lerp(0.35, 1, calm);
    this.fov = lerp(this.fov, Math.min(C.fovFast + C.flight.burstFov * this.kick, lerp(C.fov, C.fovFast, rush) + C.flight.burstFov * this.kick * calm), ease(lerp(C.fovRate, C.flight.burstRate, this.kick), dt));
    const staged = Math.max(this.fov + C.stage.fov, Math.atan(Math.tan(C.stage.across * HALF_DEG) / camera.aspect) / HALF_DEG);
    camera.fov = lerp(this.fov, staged, this.stage) + zoom * C.aim.fov + vista * C.vista.fov + this.widen + extraFov * lerp(0.3, 1, calm);
    camera.updateProjectionMatrix();
    const chest = s.position.y + C.walk.height, tall = this.crown - this.foeAt.y, cut = smooth(0.01, C.giant.zoom, giant);
    sightline.value.set(s.position.x, chest, s.position.z, 1);
    cutaway.eye.value.copy(camera.position);
    cutaway.hero.value.set(s.position.x, chest, s.position.z, cut);
    cutaway.giant.value.set(this.foeAt.x, this.foeAt.y + tall * C.giant.chest, this.foeAt.z, tall * C.giant.breadth);
  }

  /** Kolun uzayabileceği yer. Katılar hemen, görünen yapı ancak kahramanı örtüp kalınca keser. */
  private room(dt: number, s: CameraSubject, world: CameraWorld, want: number, giant: number): number {
    const { line } = world, looms = giant > 0.01, swept = world.sweep(pivot, arm, want, C.skin);
    if (!line || !(looms || (!s.riding && !s.saddle))) { if (this.fight < 0.01) line?.drop(); this.hidden = 0; this.covered = false; return swept; }
    line.follow(s.position);
    const seen = line.clear(pivot, arm, swept, s.position);
    this.hidden = clamp(this.hidden + (seen < swept ? dt : -dt), 0, C.cover.wait);
    if (this.hidden === C.cover.wait) this.covered = true; else if (this.hidden === 0) this.covered = false;
    if (looms) return Math.max(seen, world.slope?.(pivot, arm, Math.min(want, this.covered ? C.giant.low : C.giant.hold), C.skin) ?? 0);
    return this.covered ? Math.max(seen, Math.min(swept, C.cover.least)) : swept;
  }
  /** Başın ve ayağın birlikte sığdığı en kısa kol. */
  private frame(dt: number, s: CameraSubject, giant: number): number {
    const G = C.giant, eye = C.walk.height, room = C.fov * HALF_DEG * 2 * G.keep, away = Math.hypot(this.foeAt.x - s.position.x, this.foeAt.z - s.position.z), high = this.crown - s.position.y - eye;
    let long: number = G.near;
    while (long < G.far && Math.atan2(eye, long) + Math.atan2(high, away + long) > room) long += G.step;
    this.span = lerp(this.span, long, giant > 0.01 ? ease(G.rate, dt) : 1);
    return this.span;
  }
  /** Kameranın devin tepesini gördüğü açı; `facing` dev bakışın önündeyse 1. */
  private headAngle(camera: PerspectiveCamera): number {
    const dx = this.foeAt.x - camera.position.x, dz = this.foeAt.z - camera.position.z, away = Math.hypot(dx, dz) || 1;
    this.facing = smooth(0.3, 0.8, -(dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / away);
    return Math.atan2(this.crown - camera.position.y, away);
  }

  /** Hız arttıkça gecikme büyümesin: kalan yolu yay, sabit hızı doğrudan izler. */
  private catchUp(gap: number, velocity: number, hertz: number, dt: number, share: number): number {
    return gap * ease(hertz * 2.2, dt) + velocity * dt * (1 - ease(hertz * 2.2, dt)) * share;
  }
  /** Hızlanınca geri açılan, frende sokulan kolun payı; patlamanın gecikmesi; dalış saldırısında tepeden bakış. */
  private feel(dt: number, s: CameraSubject): void {
    const F = C.flight;
    this.pace = lerp(this.pace, s.riding ? s.speed : 0, ease(F.paceRate, dt));
    this.thrust = s.riding ? clamp((s.speed - this.pace) / F.paceFull, -1, 1) : lerp(this.thrust, 0, ease(3, dt));
    this.kick = lerp(this.kick, airs.burst > 0 ? 1 : 0, ease(airs.burst > 0 ? F.kickIn : F.kickOut, dt));
    this.fallen = lerp(this.fallen, this.falling(s) ? 1 : 0, ease(F.plungeRate, dt));
  }
  private falling(s: CameraSubject): boolean { return airs.plunge === 'fall' || (!s.riding && s.velocity.y < -JUMP.terminal - 1); }
  private over(pitch: number): number { return clamp(lerp(pitch, Math.min(pitch, C.flight.plungePitch), this.fallen), C.pitchMin, C.pitchMax); }
  /** Yere saplanınca kadraj bir an donar. */
  private freeze(dt: number, s: CameraSubject): boolean {
    const falls = this.falling(s);
    if (this.fell && !falls) this.frozen = C.flight.freeze * (1 - this.calm);
    this.fell = falls;
    this.frozen -= dt;
    return this.frozen > 0;
  }
  /** Omuz kayması duvarın içine girmez; `rate` 1 anında, dörtnalda yanından geçilen gövde bir karelik sıçrama yapmasın diye yavaş. */
  private shift(world: CameraWorld, x: number, z: number, rate: number): void {
    const n = Math.hypot(x, z);
    if (n < 1e-3) return;
    arm.set(x / n, 0, z / n);
    this.open = lerp(this.open, world.sweep(pivot, arm, n, C.skin) / n, rate);
    pivot.addScaledVector(arm, n * this.open);
  }
  private climb(dt: number, world: CameraWorld): void {
    const { ahead, share, most, rate } = C.slope, { x, z } = this.follow;
    const rise = world.heightAt(x - Math.sin(this.yaw) * ahead, z - Math.cos(this.yaw) * ahead) - world.heightAt(x, z);
    this.slope = lerp(this.slope, clamp(Math.atan2(rise, ahead) * share, -most, most), this.fresh ? 1 : ease(rate, dt));
    this.fresh = false;
  }
  private recenter(dt: number, s: CameraSubject): void {
    if (this.quiet < C.recenterAfter || !s.moving || this.fight > 0.2) return;
    const k = ease(C.recenterRate * smooth(C.recenterAfter, C.recenterAfter + 1.2, this.quiet), dt);
    // Kameraya doğru koşarken arkaya savrulmasın.
    const gap = wrap(s.yaw - this.yaw), facing = 1 - smooth(1.6, 2.6, Math.abs(gap));
    if (!s.riding) this.yaw = wrap(this.yaw + gap * k * facing * 0.7);
    this.pitch += (C.restPitch - this.pitch) * k * (s.riding ? 0.5 : 0.8);
  }
  private trackFoe(dt: number, s: CameraSubject): void {
    this.foeAge += dt;
    const foe = this.foe;
    const holds = foe !== null && foe.alive && this.foeAge < C.fight.memory && foe.position.distanceTo(s.position) < C.fight.range + foe.height;
    if (!holds) this.foe = null;
    this.fight = lerp(this.fight, holds ? 1 : 0, ease(1.8, dt));
    if (!holds) return;
    this.loom = lerp(this.loom, smooth(3, C.fight.giant, foe.height), ease(1.2, dt));
    this.crown = lerp(this.crown, foe.position.y + foe.height, this.loom < 0.01 ? 1 : ease(5, dt));
    this.foeAt.lerp(foe.position, ease(5, dt));
    this.foeAt.y = Math.max(this.foeAt.y, foe.position.y + foe.height * 0.5);
    if (this.quiet < 0.6 || this.aiming) return;
    const gap = wrap(Math.atan2(s.position.x - foe.position.x, s.position.z - foe.position.z) - this.yaw);
    // Yalnız kadrajdan çıkmak üzereyken nazikçe çeker.
    this.yaw = wrap(this.yaw + Math.sign(gap) * Math.max(0, Math.abs(gap) - 0.35) * ease(C.fight.pull, dt));
  }
}
