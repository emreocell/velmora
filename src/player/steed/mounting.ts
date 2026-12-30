/** Biniş ve inişin sırası: atın yanına koşar, `Vault` yolundan geçer, oturur ya da yere basar. Beden bu sürede atındır, oyuncu yarıda kesebilir. */
import { Vector3, type Object3D } from 'three';
import type { SaddleView } from '../figure';
import { ease, lerp, lerpAngle, smooth, wrap } from '../maths';
import type { HeroMotion, Intent, Saddle } from '../motion';
import type { Gallop, Track } from './gallop';
import { BOARD } from './tuning';
import { HIP, SEAT, Vault, type VaultKind } from './vault';

/** `cut`: oyuncu kesti; `down`: yere indi. */
export type Boarding = 'going' | 'seated' | 'down' | 'cut';

const local = new Vector3(), world = new Vector3(), spot = new Vector3();

export class Mounting {
  /** Kameranın eyere geçişi, 0..1. */ share = 0;
  /** Ata koşan bacakların hızı. */ pacing = 0;
  private readonly vault = new Vault();
  /** Yanına varınca başlayacak biniş. */ private next: { kind: VaultKind; age: number } | null = null;
  /** Bırakılan bedenin kendi duruşuna dönüşü, 1..0. */ private loose = 0;
  /** Tam oturmuşken bırakıldı: eller dizginden, ayaklar üzengiden çözülür. */ private whole = false;
  /** Yön tuşu bırakılıp yeniden basılırsa kesilir. */ private freed = false;
  private sank = 0;

  constructor(private readonly motion: HeroMotion, private readonly g: Gallop, private readonly track: Track) {}

  get kind(): VaultKind | null { return this.vault.kind ?? this.next?.kind ?? null; }
  /** Atın sırtının binicinin ağırlığıyla çöküşü, m. */
  get dip(): number { return this.sank; }
  /** Yürüyen ata ya da koşarak varana sıçrayarak biniş düşer. */
  kindFor(): 'mount' | 'hop' { return this.g.speed > BOARD.hopHorse || this.motion.flatSpeed > BOARD.hopHero ? 'hop' : 'mount'; }

  climb(kind: 'mount' | 'hop' | 'drop'): void {
    this.toHorse(this.motion.pos, local);
    this.vault.side = local.x > BOARD.right ? 1 : -1; this.vault.end(); this.loose = 0; this.freed = false;
    if (kind === 'drop') this.start('drop'); else this.next = { kind, age: 0 };
  }
  /** Sola iner; orada engel varsa sağa. Dörtnalda yana atlar. */
  descend(): void {
    this.vault.side = this.blocked(-1) && !this.blocked(1) ? 1 : -1; this.freed = false;
    this.start(this.g.speed > BOARD.leapFrom ? 'leap' : 'down');
  }

  step(dt: number, it: Intent): Boarding {
    const wish = Math.hypot(it.moveX, it.moveY) > 0.5;
    if (!wish) this.freed = true;
    const wants = it.dash || it.jump || (wish && this.freed);
    if (this.next) return this.walk(dt, wants);
    const { vault, motion, g } = this, { kind, part } = vault, up = kind !== 'down' && kind !== 'leap', done = vault.step(dt);
    this.share = up ? Math.max(this.share, vault.part) : 1 - vault.part;
    this.sank = vault.dip;
    vault.hips(local).add(SEAT).setY(local.y - HIP);
    motion.pos.copy(this.toWorld(local, world)); motion.vel.copy(g.vel); motion.yaw = wrap(g.yaw + vault.turn());
    if (done) { vault.kind = up ? null : kind; return up ? 'seated' : 'down'; }
    return wants && (kind === 'mount' && part < BOARD.cutUp || kind === 'down' && part > BOARD.cutDown) ? 'cut' : 'going';
  }
  /** Atın yanına, bineceği yere kendi ayağıyla koşar. */
  private walk(dt: number, wants: boolean): Boarding {
    const { motion, g, vault: { side } } = this, next = this.next!, hop = next.kind === 'hop', pace = hop ? BOARD.run + g.speed : BOARD.walk;
    this.toHorse(motion.pos, local);
    spot.set(side * BOARD.aside, 0, SEAT.z + BOARD.back);
    // Gövdenin içinden geçmez: önce yanına açılır.
    if (Math.abs(local.x) < BOARD.aside * 0.75 && Math.abs(local.z - spot.z) > 0.5) spot.z = local.z;
    const dx = spot.x - local.x, dz = spot.z - local.z, far = Math.hypot(dx, dz), stride = Math.min(far, pace * dt);
    if (far > 1e-4) { local.x += (dx / far) * stride; local.z += (dz / far) * stride; }
    this.toWorld(local.setY(0), world);
    const floor = this.track.floorAt(world.x, world.z, motion.pos.y + 0.4);
    world.y = g.airborne ? floor : Math.max(floor, g.pos.y - BOARD.deep);
    motion.vel.subVectors(world, motion.pos).divideScalar(dt); motion.pos.copy(world);
    this.pacing = far > BOARD.hopFrom ? Math.min(pace, motion.flatSpeed) : 0;
    if (motion.flatSpeed > 1) motion.yaw = lerpAngle(motion.yaw, Math.atan2(-motion.vel.x, -motion.vel.z), ease(12, dt));
    next.age += dt;
    if (wants && !hop) { this.next = null; this.pacing = 0; return 'cut'; }
    // Engelden atlayan atın yere basmasını bekler.
    if (!g.airborne && (far < (hop ? BOARD.hopFrom : 0.12) || next.age > BOARD.patience)) { this.next = null; this.pacing = 0; this.start(next.kind); }
    return 'going';
  }
  private start(kind: VaultKind): void {
    const { motion, g, vault } = this, rising = kind !== 'down' && kind !== 'leap';
    if (!rising) { vault.begin(kind, vault.side, local.set(0, 0, 0), 0); return; }
    this.toHorse(motion.pos, local); local.y = motion.pos.y - g.pos.y + HIP;
    vault.begin(kind, vault.side, local.sub(SEAT), wrap(motion.yaw - g.yaw));
  }

  /** Beden attan ayrılır: `lift` eyerden ne kadar yukarıda bırakıldığıdır. */
  letGo(saddle: Saddle, lift = 0): void {
    const { motion, g, track, vault } = this;
    if (motion.saddle !== saddle) return;
    const { kind, view } = vault;
    motion.saddle = null; this.next = null; this.pacing = 0;
    if (kind === null && this.share === 1) { motion.pos.copy(g.pos).setY(g.pos.y + (lift || SEAT.y - HIP)); view.feetShare.fill(1); view.handShare.fill(1); view.seated = 1; view.lean = 0; this.whole = true; }
    if (this.share > 0) this.loose = 1;
    const cos = Math.cos(g.yaw), sin = Math.sin(g.yaw);
    if (kind === 'leap') { motion.vel.copy(g.vel).multiplyScalar(BOARD.leapKeep); motion.vel.x += cos * vault.side * BOARD.leapOut; motion.vel.z -= sin * vault.side * BOARD.leapOut; motion.vel.y = 0; motion.yaw = g.yaw; } else motion.vel.copy(g.vel).multiplyScalar(0.3);
    vault.end();
    track.pushOut(motion.pos, motion.vel);
    const floor = track.floorAt(motion.pos.x, motion.pos.z, motion.pos.y + 0.4);
    if (motion.pos.y - floor > BOARD.airborne) motion.mode = 'air'; else { motion.pos.y = floor; motion.mode = 'ground'; motion.vel.y = 0; }
    motion.prev.pos.copy(motion.pos); motion.prev.yaw = motion.yaw;
  }
  reset(): void { this.vault.end(); this.next = null; this.share = this.loose = this.pacing = this.sank = 0; }

  /** Sabit adım, beden bırakılmışken: kamera ve duruş yumuşakça yayaya döner. */
  loosen(dt: number): void {
    this.share = Math.max(0, this.share - dt / BOARD.release); this.loose = Math.max(0, this.loose - dt / BOARD.loosen);
    this.sank = lerp(this.sank, 0, ease(9, dt));
  }

  // ── Çizim ───────────────────────────────────────────────────────────────────────────────────────────────

  /** Eyerdeki görünüşü, biniş sürüyorsa yolun o anına çeker. */
  pose(dt: number, v: SaddleView, horse: Object3D): void {
    const { vault } = this, t = vault.part;
    if (this.next) { v.share = 0; v.vault = null; return; }
    if (!vault.kind) { v.share = 1; v.vault = null; this.sank = lerp(this.sank, 0, ease(3.6, dt)); return; }
    vault.pose(v, (p) => horse.localToWorld(p));
    const { view } = vault, up = vault.kind !== 'down' && vault.kind !== 'leap';
    v.share = up ? smooth(0, 0.12, t) : 1;
    v.seat.add(vault.hips(local).applyQuaternion(horse.quaternion));
    v.yaw += vault.turn(); v.pitch *= view.seated; v.roll *= view.seated;
    v.vault = view;
  }
  /** Bırakılan bedenin kalan duruşu; kalça artık kendi ayaklarının üstündedir. */
  trail(v: SaddleView, alpha: number): void {
    const { loose, vault: { view }, motion } = this;
    v.share = smooth(0, 1, loose);
    if (loose === 0) { v.vault = null; return; }
    if (this.whole) { view.feet.forEach((p, i) => p.copy(v.stirrups[i]!)); view.hands.forEach((p, i) => p.copy(v.reins[i]!)); this.whole = false; }
    world.copy(v.seat); motion.viewPosition(alpha, v.seat); v.seat.y += HIP;
    // Uzuvlar bırakıldıkları yerde kalmaz, bedenle gelir.
    world.subVectors(v.seat, world);
    for (const p of view.feet) p.add(world);
    for (const p of view.hands) p.add(world);
    v.yaw = motion.viewYaw(alpha); v.pitch = v.roll = v.bounce = 0; v.vault = view;
  }

  private blocked(side: number): boolean { return this.track.pushOut(this.toWorld(local.set(side * 1.1, 0.1, 0), world), spot.set(0, 0, 0)); }
  private toHorse(p: Vector3, out: Vector3): Vector3 {
    const { pos, yaw } = this.g, dx = p.x - pos.x, dz = p.z - pos.z, cos = Math.cos(yaw), sin = Math.sin(yaw);
    return out.set(dx * cos - dz * sin, p.y - pos.y, dx * sin + dz * cos);
  }
  private toWorld(p: Vector3, out: Vector3): Vector3 {
    const { pos, yaw } = this.g, cos = Math.cos(yaw), sin = Math.sin(yaw);
    return out.set(pos.x + p.x * cos + p.z * sin, pos.y + p.y, pos.z - p.x * sin + p.z * cos);
  }
}
