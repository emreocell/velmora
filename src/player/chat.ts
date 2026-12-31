import { Matrix4, Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { cutaway } from '../render/cutaway';
import type { CameraWorld, Outlook } from './camera';
import { clamp, ease, lerp, smooth } from './maths';
import { BODY, CAMERA } from './tuning';

const C = CAMERA.chat, L = C.look;
const previous = new Vector3(), path = new Vector3(), view = new Matrix4();
const HALF_DEG = Math.PI / 360;
/** Bakışın duraksamadan aranan yerleri: omuza kayma, kolun payı, yükseliş. Sıra beğeniye göredir; önü açıkken ilki kalır. */
interface Angle { turn: number; share: number; lift: number; cost: number }
const ANGLES: readonly Angle[] = C.turns.flatMap((turn) => C.shares.flatMap((share) => C.lifts.map((lift) => ({ turn, share, lift, cost: Math.abs(turn) * C.cost.turn + (1 - share) * C.cost.share + lift * C.cost.lift })))).sort((a, b) => a.cost - b.cost);
/** Yüzün ortası ve iki yanı. */
const CHEEKS = [0, 1, -1] as const;
const cheek = new Vector3(), middle = new Vector3(), arm = new Vector3(), look = new Vector3(), shot = new Quaternion(), own = new Quaternion(), lens = new Vector3(), head = new Vector3(), way = new Vector3();

/** Konuşma kadrajı: iki kişiye yandan bakar, iki yüz de görünür. Omuz kamerasının üstüne yumuşakça biner; yan kapalıysa öteki yanı, yakını ve yükseği dener. */
export class ChatShot {
  /** Konuşulanın yeri; konuşma yoksa null. */ private partner: Vector3 | null = null;
  /** Yakındaki öteki kişiler; kadrajda yüzün önüne geçmesinler. */ readonly crowd: Vector3[] = [];
  private readonly seat = new Vector3();
  private readonly hero = new Vector3();
  choosing = false;
  private yaw = 0;
  private pitch = 0;
  private wantYaw = 0;
  private wantPitch = 0;
  private idle = 0;
  private weight = 0;
  private viaShoulder = false;
  private side = 0;
  private angle = ANGLES[0]!;
  /** Seçilen açının son yoklanışından beri, sn. */ private age = 0;
  /** Çevredeki yapılar; konuşma başlarken bir kez toplanır. */ private walls: Outlook | null = null;
  /** Sıradaki deneme; aranmıyorsa -1. */ private next = -1;
  /** Aramanın ilk denediği yan ve şimdiye dek en az örtülü yer. */ private first = 1;
  private least = Infinity;
  private readonly best = { side: 1, angle: ANGLES[0]! };
  /** Konuşulanın kadraja sığan boydan fazlası, m. */ private extra = 0;

  /** Kahramanın yüzü: konuşana dönük ama kameraya biraz açık. */
  get heroYaw(): number { return Math.atan2(this.hero.x - this.seat.x, this.hero.z - this.seat.z) - this.side * C.open; }
  get on(): boolean { return this.partner !== null; }

  aim(partner: Vector3 | null, hero: Vector3, tall: number = BODY.height): void {
    if (!partner) { this.partner = null; return; }
    this.viaShoulder = false;
    if (!this.partner && this.weight < C.gone) this.reset();
    this.extra = Math.max(0, tall - C.tallest);
    this.partner = partner;
    this.seat.copy(partner);
    this.hero.copy(hero);
  }
  reset(): void {
    this.partner = null; this.weight = this.side = 0; this.next = -1;
    this.choosing = false; this.centre();
  }
  private centre(): void {
    this.yaw = this.pitch = this.wantYaw = this.wantPitch = this.idle = 0;
  }

  update(dt: number, camera: PerspectiveCamera, world: CameraWorld, dx = 0, dy = 0, calm = 0, move?: { x: number; y: number }): void {
    if (!this.on && this.weight < C.gone) return;
    const { seat, hero } = this, wide = smooth(0.5, 1.4, camera.aspect);
    middle.addVectors(hero, seat).multiplyScalar(0.5);
    if (this.on) this.seek(dt, camera, world, wide);
    if (!this.side) return;
    this.weight = lerp(this.weight, this.on ? 1 : 0, ease(C.rate, dt));
    const { yaw, pitch } = this;
    if (this.on && !this.choosing) this.steer(dt, dx + (move?.x ?? 0) * L.keys * dt, dy - (move?.y ?? 0) * L.keys * dt, calm);
    let fov = this.place(this.side, this.angle, camera.aspect, wide, world, yaw, pitch);
    if (yaw !== this.yaw || pitch !== this.pitch) {
      previous.copy(lens);
      const next = this.place(this.side, this.angle, camera.aspect, wide, world, this.yaw, this.pitch);
      const required = this.compose(camera, next);
      if (required <= C.widest && this.clear(previous, world) && !this.hidden(world)) fov = required;
      else {
        lens.copy(previous);
        this.wantYaw = this.yaw = yaw; this.wantPitch = this.pitch = pitch;
        fov = this.compose(camera, fov);
      }
    } else fov = this.compose(camera, fov);
    const k = smooth(0, 1, this.weight);
    own.copy(camera.quaternion);
    // Çıkarken araya duvar girdiyse iki kameranın da gördüğü omuzdan geç.
    if (!this.on && !this.viaShoulder) this.viaShoulder = !this.clear(camera.position, world);
    if (this.viaShoulder) {
      path.copy(hero).setY(hero.y + C.head);
      if (k > 0.5) camera.position.lerpVectors(path, lens, smooth(0.5, 1, k));
      else camera.position.lerp(path, smooth(0, 0.5, k));
    } else camera.position.lerp(lens, k);
    camera.position.y = Math.max(camera.position.y, world.heightAt(camera.position.x, camera.position.z) + C.clearance);
    camera.quaternion.slerpQuaternions(own, shot, k);
    camera.fov = lerp(camera.fov, Math.min(C.widest, fov), k);
    cutaway.eye.value.copy(camera.position);
    camera.updateProjectionMatrix();
  }

  /** Fare ve çubuk karelik açı verir. Boşta kalınca taşmadan merkeze yaklaşır. */
  private steer(dt: number, dx: number, dy: number, calm: number): void {
    const scale = lerp(1, L.calm, calm);
    this.idle = dx || dy ? 0 : this.idle + dt;
    const back = this.idle > L.wait;
    this.wantYaw = back ? 0 : clamp(this.wantYaw + dx * scale, -L.yaw * scale, L.yaw * scale);
    this.wantPitch = back ? 0 : clamp(this.wantPitch + dy * scale, -L.pitch * scale, L.pitch * scale);
    const k = ease(back ? L.back : L.follow, dt);
    this.yaw = lerp(this.yaw, this.wantYaw, k); this.pitch = lerp(this.pitch, this.wantPitch, k);
    if (Math.abs(this.yaw - this.wantYaw) < L.still) this.yaw = this.wantYaw;
    if (Math.abs(this.pitch - this.wantPitch) < L.still) this.pitch = this.wantPitch;
  }

  /** Açı merceğin sınırını aşarsa son açık kadrajda kalırız. */
  private compose(camera: PerspectiveCamera, fov: number): number {
    const long = lens.distanceTo(head.copy(middle).setY(middle.y + C.eye));
    // Alttaki yazı kutusu bedenleri örter; bakış aşağı kayar ki yüzler üst yarıda kalsın.
    look.copy(middle).setY(middle.y + C.eye + this.extra / 2 - long * Math.tan(fov * HALF_DEG) * C.lower);
    view.lookAt(lens, look, camera.up);
    shot.setFromRotationMatrix(view);
    view.transpose();
    return Math.max(fov, this.fit(this.hero, 0, camera.aspect), this.fit(this.seat, this.extra, camera.aspect));
  }

  /** Yüzü kamera uzayında kenardan içeride tutan en dar düşey açı. */
  private fit(who: Vector3, extra: number, aspect: number): number {
    head.copy(who).setY(who.y + C.head + extra).sub(lens).applyMatrix4(view);
    return Math.atan2(Math.max(Math.abs(head.x) / aspect, Math.abs(head.y)), -head.z * L.frame) / HALF_DEG;
  }

  /** Merceği yerine koyar, görüş açısını verir. Kol iki kişinin doğrultusuna dik, kahramanın omzuna biraz yakındır; yakından bakınca mercek iki kişi de sığacak kadar açılır. */
  private place(side: number, { turn, share, lift }: Angle, aspect: number, wide: number, world: CameraWorld, yaw = 0, pitch = 0): number {
    const { seat, hero } = this, ux = seat.x - hero.x, uz = seat.z - hero.z, gap = Math.hypot(ux, uz) || 1, lean = turn + side * yaw + lerp(C.tallTurn, C.turn, wide), s = Math.sin(lean), c = Math.cos(lean);
    const usual = lerp(C.tall, C.fov, wide), need = (gap / 2) * Math.abs(c) + lerp(C.tallMargin, C.margin, wide), long = share * Math.max(C.least + this.extra * 2, need / (Math.tan(usual * HALF_DEG) * aspect));
    arm.set((-uz / gap) * side * c - (ux / gap) * s, Math.tan(Math.atan(C.lift + lift) + pitch), (ux / gap) * side * c - (uz / gap) * s).normalize();
    lens.copy(middle).setY(middle.y + C.eye).addScaledVector(arm, long);
    lens.y = Math.max(lens.y, world.heightAt(lens.x, lens.z) + C.clearance);
    return Math.min(C.widest, Math.max(usual, Math.atan(need / (long * aspect)) / HALF_DEG));
  }
  /** İki yanı ve bütün açıları beğeni sırasıyla dener, iki yüzü de gören ilk yeri alır; karede birkaç deneme. Seçilen yer ara ara yoklanır, önü kapanırsa yeniden aranır. */
  private seek(dt: number, camera: PerspectiveCamera, world: CameraWorld, wide: number): void {
    const { best } = this; this.age += dt;
    if (this.next < 0) {
      if (this.side && this.age < C.again) return;
      this.age = 0;
      if (this.side) {
        this.place(this.side, this.angle, camera.aspect, wide, world, this.yaw, this.pitch);
        if (this.hidden(world) === 0) return;
        this.centre();
      }
      this.walls = world.walls?.(middle, C.around) ?? null;
      this.place(1, ANGLES[0]!, camera.aspect, wide, world);
      this.first = this.side || (way.subVectors(camera.position, middle).dot(arm) >= 0 ? 1 : -1); this.next = 0; this.least = Infinity;
    }
    for (let n = 0; n < C.tries && this.next < ANGLES.length * 2; n++, this.next++) {
      const angle = ANGLES[this.next >> 1]!, side = this.next % 2 ? -this.first : this.first;
      const cut = this.place(side, angle, camera.aspect, wide, world) >= C.widest ? C.cut : 0, hidden = this.hidden(world) + cut;
      if (hidden < this.least) { this.least = hidden; best.side = side; best.angle = angle; }
      if (hidden === 0) break;
    }
    if (this.least > 0 && this.next < ANGLES.length * 2) return;
    this.next = -1; this.side = best.side; this.angle = best.angle;
    this.place(this.side, this.angle, camera.aspect, wide, world);
    if (!this.clear(camera.position, world)) this.weight = 1; // aradaki duvarın içinden geçilmez: kesme
  }
  /** Mercekten `from`a yol açık mı. */
  private clear(from: Vector3, world: CameraWorld): boolean {
    const far = way.subVectors(from, lens).length();
    return far < L.still || (!this.crosses(lens) && world.sweep(lens, way.divideScalar(far), far, C.skin) >= far && (this.walls?.open(lens, from) ?? true));
  }
  /** Son hesaplanan doğru parçası yoldan geçen birini kesiyor mu? */
  private crosses(from: Vector3): boolean {
    const flat = way.x * way.x + way.z * way.z;
    for (const at of this.crowd) {
      const k = flat ? clamp(((at.x - from.x) * way.x + (at.z - from.z) * way.z) / flat, 0, 1) : 0;
      const y = from.y + way.y * k;
      if (y >= at.y && y < at.y + BODY.height && Math.hypot(from.x + way.x * k - at.x, from.z + way.z * k - at.z) < C.beside) return true;
    }
    return false;
  }
  /** Mercekten görünmeyen yüzlerin ağırlığı; konuşulanınki önemlidir. */
  private hidden(world: CameraWorld): number { return this.blocked(world, this.seat, this.extra) * C.speaker + this.blocked(world, this.hero, 0); }
  private blocked(world: CameraWorld, who: Vector3, extra: number): number {
    head.copy(who).setY(who.y + C.head + extra); const far = way.subVectors(lens, head).length(), { walls } = this;
    if (far < L.still || this.crosses(head)) return 1;
    const room = world.sweep(head, way.divideScalar(far), far, C.skin) / far; if (room < 1 || !walls) return 1 - Math.min(1, room);
    let shut = 0; way.set(-way.z, 0, way.x).normalize();
    for (const k of CHEEKS) if (!walls.open(lens, cheek.copy(head).addScaledVector(way, k * C.cheek))) shut++;
    return shut / CHEEKS.length;
  }
}
