import * as THREE from 'three';
import type { Element, Quality, Weapon } from '../contracts';
import type { AnimMachine } from './anim';
import { Cloth, type Ball } from './cloth';
import { clamp, ease, lerp, smooth, Spring } from './maths';
import type { Outfit } from './outfits';
import { blankPose, mixPose, overlayPose, type PoseFacts } from './pose';
import { ball, fuse, PAINT, painted, put, tint, tuft, turned } from './sculpt';
import type { VaultView } from './steed/vault';
import { FLY } from './tuning';

const HIP = 0.79, THIGH = 0.36, SHIN = 0.36, UPPER_ARM = 0.235, FOREARM = 0.21;
const WALK_STRIDE = 1.35, RUN_STRIDE = 3.1;
const CAPE_COLS = 17, CAPE_ROWS = 9;
/** Pelerini ensenin üstüne kaldıran hava ve ivme payının sınırı, m/s: dalışta ve inişte başı örtmesin. */
const CAPE_LIFT = 5, CAPE_TOSS = 0.8;
/** Pelerin sınırının göğse göre yeri ve yönü: arkaya doğru alçalan bir çatı. */
const LID_AT = new THREE.Vector3(0, 0.33, 0.12), LID_UP = new THREE.Vector3(0, 1, 0.62).normalize();
const AT_REST: PoseFacts = { time: 0, stride: 0, speed: 0, vy: 0, bank: 0, rush: 0, pitch: 0, tumble: 0, hover: 1 };
const { sin, cos, PI } = Math;

/** Kahramanı çizen her şeyin dış yüzü. Gerçek model bunu uygularsa `player/` başka hiçbir yerde değişmez. */
export interface HeroBody {
  readonly object: THREE.Object3D;
  /** Kök anlık konumu ve yönü kare başına bir kez. */ update(dt: number, v: BodyView): void;
  /** Başlıktan aynı yerde oyuna geçerken kumaşın salınımı sürer. */ settle(v: BodyView, keepCloth?: boolean): void;
  /** Eldeki silah; null ise boş el. Uçarken asa hep altındadır. */ hold(w: Weapon | null): void;
  /** Üstünde görünenler: kılıç kınında, asa ve yay sırtta. */ carry?(owned: readonly Weapon[]): void;
  /** Kıyafetin dosyası gerekince iner, giyince biter; `quiet` ışıksız değiştirir. */ dress?(name: Outfit, quiet?: boolean): Promise<void>;
  /** Büyünün ve okun çıktığı yer, dünya. */ tip(out: THREE.Vector3): THREE.Vector3;
  /** Asanın kuyruk ucu, dünya. */ tail(out: THREE.Vector3): THREE.Vector3;
  /** 0 dolu, 1 görünmez. */ fade?(k: number): void;
  setQuality?(q: Quality): void;
  /** Uzaktan bakılıyor: küçük kumaşlar savrulmaz. */ far?(on: boolean): void;
  dispose(): void;
}
/** Eyerdeki oturuş; at yazar, gövde uyar. Noktalar dünya uzayında, [sol, sağ]. */
export interface SaddleView {
  /** 0 yaya, 1 eyerde. */ share: number;
  seat: THREE.Vector3; stirrups: readonly [THREE.Vector3, THREE.Vector3]; reins: readonly [THREE.Vector3, THREE.Vector3];
  yaw: number; pitch: number; roll: number;
  /** 0..1 dörtnalın öne yatışı ve üzengide kalkış. */ rush: number;
  /** Eyerin adımla inip kalkışı, m. */ bounce: number;
  /** Nişan alırken göğsün ata göre dönüşü, rad. */ twist: number;
  /** Biniş ve iniş sürerken uzuvların yolu. */ vault?: VaultView | null;
  /** Tek elle kaldırılan, dolan silah. */ raise?: Weapon | null;
}
export interface BodyView {
  /** Eyerdeyse oturuş; yaya null. */ saddle?: SaddleView | null;
  anim: AnimMachine; position: THREE.Vector3; velocity: THREE.Vector3; wind: THREE.Vector3;
  yaw: number; pitch: number; roll: number; speed: number; time: number;
  /** 0..1 yuvarlanma ve fıçı dönüşü ilerlemesi; yoksa 0. */ tumble: number; spin: number; spinSide: number;
  /** 0..1 derin suda yüzüyor. */ swim?: number;
  /** Konuşuyor: silahı kınında. */ polite?: boolean;
  /** Nişan alıyor ya da filmde: süzülen halka kenara çekilir. */ aside?: boolean;
  /** Son dökülen element; halkayı boyar. */ element?: Element | null;
  /** 1: azaltılmış hareket. */ calm?: number;
  /** Basılan yerin yüksekliği, dünya; ayaklar buna uyar. */ ground?(x: number, z: number): number;
  /** Bakılan yön, dünya; başı çevirir. */ gaze?: { yaw: number; pitch: number } | null;
  /** Uçuşun hâli, 0..1: tuşsuz süzülüş, tükenmiş asaya asılı kalma, konuşa hazırlık, soluğu azalan çöküklük. */ sail?: number; weary?: number; flare?: number; sag?: number;
  /** Asanın ışığı, 0..1. */ glow?: number;
  winded?: boolean;
  /** Kıyafetin boyası: 1 bordo, 2 hardal, 3 mor. */ dyed?: boolean | number;
}

/** Göğse göre pelerin kesimi: önden açık, arkada uzun kısa pelerin. */
const capeCut = (u: number, v: number, out: THREE.Vector3): THREE.Vector3 => {
  const around = (u - 0.5) * PI * 1.72, back = cos(around) * 0.5 + 0.5;
  const r = v < 0.3 ? lerp(0.088, 0.205, sin((v / 0.3) * PI * 0.5)) : lerp(0.205, 0.33, (v - 0.3) / 0.7);
  const drop = v < 0.3 ? 0.055 * (1 - cos((v / 0.3) * PI * 0.5)) : lerp(0.055, 0.43 + 0.17 * back, (v - 0.3) / 0.7);
  return out.set(sin(around) * r * 1.12, 0.3 - drop, cos(around) * r * 0.94 + 0.01);
};
const CAPE_COLOR = /* glsl */ `
  float side = min(vCloth.x, 1.0 - vCloth.x) * 6.0, hem = 1.0 - vCloth.y;
  diffuseColor.rgb = mix(vec3(0.052, 0.082, 0.024), vec3(0.150, 0.195, 0.052), smoothstep(0.0, 0.75, vCloth.y));
  float band = min(side * 1.1, hem);
  float along = side * 1.1 < hem ? vCloth.y * 17.0 : vCloth.x * 34.0;
  float dash = smoothstep(0.17, 0.27, abs(fract(along) - 0.5) * -1.0 + 0.5) * smoothstep(0.045, 0.06, band) * (1.0 - smoothstep(0.085, 0.10, band));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.33, 0.06), dash * 0.9);
  if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.10, 0.045), 0.55);`;

/** Gerçek model gelene kadar: sarı saçlı, sivri kulaklı, pelerinli küçük çırak. */
export class PlaceholderHero implements HeroBody {
  /** Yalnız konum taşır; pelerin dünya yönünde burada durur. */ readonly object = new THREE.Group();
  readonly staff = new THREE.Group();
  readonly cape: THREE.Mesh;
  private readonly heading = new THREE.Group();
  private readonly flyer = new THREE.Group();
  private readonly pelvis = new THREE.Group();
  private readonly spine = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly satchel = new THREE.Group();
  private readonly arms: Limb[];
  private readonly legs: Limb[];
  private readonly hand = new THREE.Object3D();
  private readonly offHand = new THREE.Object3D();
  private readonly sword: THREE.Mesh;
  private readonly bow: THREE.Mesh;
  private weapon: Weapon | null = 'staff';
  private readonly cloth = new Cloth(CAPE_COLS, CAPE_ROWS, capeCut);
  private readonly balls: (Ball & { on: THREE.Object3D; local: THREE.Vector3 })[];
  private readonly skin = painted({ vertexColors: true, side: THREE.DoubleSide });
  private readonly capePaint: THREE.MeshStandardMaterial;
  private readonly brass = painted({ color: PAINT.brass, roughness: 0.42, metalness: 0.35, emissive: '#ffdf9a', emissiveIntensity: 0 });

  private readonly pose = blankPose();
  private readonly facts: PoseFacts = { ...AT_REST };
  private readonly staffAt = [new Spring(0, 5.5, 0.62), new Spring(0, 5.5, 0.62), new Spring(0, 5.5, 0.62)];
  private readonly bagSwing = new Spring(0, 1.9, 0.3);
  private readonly squash = new Spring(1, 4.2, 0.42);
  private readonly lastVelocity = new THREE.Vector3();
  private readonly jolt = new THREE.Vector3();
  private readonly air = new THREE.Vector3();

  constructor() {
    this.object.name = 'kahraman';
    this.object.add(this.heading);
    this.heading.add(this.flyer);
    this.flyer.position.y = HIP;
    this.flyer.rotation.order = 'YXZ';
    this.flyer.add(this.pelvis, this.staff);
    this.pelvis.add(this.spine, this.satchel, this.mesh(pelvisParts()));
    this.spine.position.y = 0.05;
    this.spine.add(this.mesh(chestParts()), this.head);
    this.head.position.y = 0.40;
    this.head.add(this.mesh(headParts()));
    this.satchel.position.set(0.17, 0.02, 0.06);
    this.satchel.add(this.mesh(satchelParts()));
    this.arms = [-1, 1].map((side) => this.limb(this.spine, side * 0.165, 0.27, UPPER_ARM, sleeveParts(), forearmParts(side)));
    this.legs = [-1, 1].map((side) => this.limb(this.pelvis, side * 0.085, -0.02, THIGH, thighParts(), shinParts()));
    for (const leg of this.legs) { leg.end.position.y = -SHIN; leg.end.add(this.mesh(bootParts())); }
    this.hand.position.y = -FOREARM - 0.02;
    this.offHand.position.y = -FOREARM - 0.02;
    this.arms[1]!.lower.add(this.hand);
    this.arms[0]!.lower.add(this.offHand);
    this.sword = this.mesh(swordParts());
    this.bow = this.mesh(bowParts());
    this.hand.add(this.sword);
    this.offHand.add(this.bow);
    this.hold(this.weapon);
    this.buildStaff();

    this.capePaint = painted({ side: THREE.DoubleSide, roughness: 0.96 }, CAPE_COLOR);
    this.capePaint.defines = { ...this.capePaint.defines, CLOTH: '', USE_UV: '' };
    this.cape = new THREE.Mesh(this.cloth.geometry, this.capePaint);
    this.cape.castShadow = this.cape.receiveShadow = true;
    this.cape.frustumCulled = false;
    this.object.add(this.cape);
    const guard = (on: THREE.Object3D, x: number, y: number, z: number, radius: number): Ball & { on: THREE.Object3D; local: THREE.Vector3 } =>
      ({ on, local: new THREE.Vector3(x, y, z), center: new THREE.Vector3(), radius });
    this.balls = [
      guard(this.spine, 0, 0.17, 0, 0.175), guard(this.spine, -0.12, 0.245, 0, 0.115), guard(this.spine, 0.12, 0.245, 0, 0.115), guard(this.spine, 0, 0.0, 0, 0.17), guard(this.pelvis, 0, -0.08, 0, 0.175),
      guard(this.satchel, 0, -0.06, 0, 0.165), guard(this.head, 0, 0.16, 0.02, 0.2), guard(this.arms[0]!.upper, 0, 0, 0, 0.105), guard(this.arms[1]!.upper, 0, 0, 0, 0.105), guard(this.arms[0]!.upper, 0, -0.13, 0, 0.092), guard(this.arms[1]!.upper, 0, -0.13, 0, 0.092),
      ...this.arms.flatMap(({ lower }) => [guard(lower, 0, 0, 0, 0.115), guard(lower, 0, -0.1, 0, 0.1)]),
    ];
    this.cloth.balls = this.balls;
  }

  settle(v: BodyView): void {
    Object.assign(this.facts, AT_REST);
    this.brass.emissiveIntensity = 0;
    this.heading.scale.setScalar(1);
    this.place(v);
    this.applyPose(v);
    this.staffTarget(v);
    for (const [i, s] of this.staffAt.entries()) s.set(staffPoint.getComponent(i));
    this.staff.position.copy(staffPoint);
    this.staff.quaternion.copy(staffTurn);
    this.bagSwing.set(0);
    this.squash.set(1);
    this.lastVelocity.copy(v.velocity);
    this.cloth.settle(this.capeFrame());
  }

  update(dt: number, v: BodyView): void {
    const f = this.facts, flat = Math.hypot(v.velocity.x, v.velocity.z);
    f.time = v.time;
    f.stride += (flat * dt * PI * 2) / lerp(WALK_STRIDE, RUN_STRIDE, smooth(1.5, 6.5, flat));
    f.speed = flat; f.vy = v.velocity.y;
    f.bank = clamp(v.roll / FLY.bankMax, -1, 1);
    f.rush = lerp(f.rush, smooth(9, 32, v.speed), ease(4, dt));
    f.pitch = v.pitch; f.tumble = v.tumble; f.hover = 1 - smooth(1, 9, v.speed);
    this.jolt.subVectors(v.velocity, this.lastVelocity);
    this.lastVelocity.copy(v.velocity);

    this.place(v);
    this.applyPose(v);
    // Dikey ivmeyle esneme: zıplarken uzar, konarken basılır.
    const stretch = this.squash.step(1 + clamp(this.jolt.y * 0.012, -0.12, 0.08), dt);
    this.heading.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    this.satchel.rotation.x = this.bagSwing.step(clamp(-this.jolt.y * 0.12 + sin(f.stride * 2) * 0.05 * smooth(1, 6, flat) - f.rush * 0.5, -0.9, 0.5), dt);
    this.moveStaff(dt, v);

    this.object.updateMatrixWorld(true);
    const m = this.capeFrame();
    for (let i = 0; i < CAPE_COLS; i++) capeCut(i / (CAPE_COLS - 1), 0, this.cloth.pins[i]!).applyMatrix4(m);
    for (const b of this.balls) b.center.copy(b.local).applyMatrix4(b.on.matrixWorld).sub(this.object.position);
    this.air.subVectors(v.wind, v.velocity);
    up.set(0, 1, 0).transformDirection(this.spine.matrixWorld);
    this.cloth.lid.center.copy(LID_AT).applyMatrix4(m);
    this.cloth.lid.normal.copy(LID_UP).transformDirection(this.spine.matrixWorld);
    this.air.addScaledVector(up, Math.min(0, CAPE_LIFT - this.air.dot(up)));
    this.jolt.addScaledVector(up, Math.max(0, -CAPE_TOSS - this.jolt.dot(up)));
    this.cloth.update(dt, this.jolt, this.air, clamp(this.air.length() * 0.2, 0.2, 4.2), v.time);
  }

  hold(w: Weapon | null): void { this.weapon = w; this.sword.visible = w === 'sword'; this.bow.visible = w === 'bow'; }
  tip(out: THREE.Vector3): THREE.Vector3 {
    if (this.weapon === 'staff') return out.set(0, 0.875, 0).applyMatrix4(this.staff.matrixWorld);
    return out.set(0, -0.1, -0.1).applyMatrix4((this.weapon === 'bow' ? this.offHand : this.hand).matrixWorld);
  }
  tail(out: THREE.Vector3): THREE.Vector3 { return out.set(0, -0.8, 0).applyMatrix4(this.staff.matrixWorld); }

  dispose(): void {
    this.object.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    for (const m of [this.skin, this.capePaint, this.brass]) m.dispose();
    this.object.removeFromParent();
  }

  private place(v: BodyView): void {
    this.object.position.copy(v.position);
    this.heading.rotation.y = v.yaw;
  }

  private applyPose(v: BodyView): void {
    const p = this.pose, a = v.anim;
    mixPose(p, a.from, a.fromAge, a.state, a.age, a.blend, this.facts);
    if (a.act) overlayPose(p, a.act, a.actAge, smooth(0, 1, a.actWeight), a.state === 'ride' ? 0 : 1 - smooth(0.4, 2.5, this.facts.speed), this.facts);
    if (a.state === 'ride') airPose(p, v);
    const spin = v.spin > 0 ? smooth(0, 1, v.spin) * PI * 2 * -v.spinSide : 0;
    this.flyer.position.y = HIP + p.rise;
    this.flyer.rotation.set(v.pitch - p.tuck, 0, v.roll + spin);
    this.pelvis.rotation.set(-p.lean * 0.55, p.twist, p.sway);
    this.spine.rotation.set(-p.lean * 0.45 - p.chest, p.chestTwist - p.twist, -p.sway * 0.6);
    this.head.rotation.set(-p.nod, p.turn, p.tilt);
    const [al, ar] = this.arms as [Limb, Limb], [ll, lr] = this.legs as [Limb, Limb];
    al.upper.rotation.set(p.armL, 0, -p.armLOut); al.lower.rotation.x = p.elbowL;
    ar.upper.rotation.set(p.armR, 0, p.armROut); ar.lower.rotation.x = p.elbowR;
    ll.upper.rotation.set(p.legL, 0, -p.legLOut); ll.lower.rotation.x = -p.kneeL; ll.end.rotation.x = -p.footL;
    lr.upper.rotation.set(p.legR, 0, p.legROut); lr.lower.rotation.x = -p.kneeR; lr.end.rotation.x = -p.footR;
  }

  /** Asanın durması gereken yer, `flyer` uzayında: yerde elde, uçarken altında. */
  private staffTarget(v: BodyView): void {
    this.object.updateMatrixWorld(true);
    staffPoint.setFromMatrixPosition(this.hand.matrixWorld);
    this.flyer.worldToLocal(staffPoint);
    const s = v.anim.state, act = v.anim.act, f = this.facts;
    if (s === 'ride') { staffPoint.set(0.01, -0.09 + this.pose.rise * 0.2, -0.16); staffTurn.setFromEuler(euler.set(-PI / 2 + 0.05, 0, 0)); return; }
    if (act === 'cast_light') staffTurn.setFromEuler(euler.set(-0.95, 0, 0));
    else if (act === 'cast_heavy') staffTurn.setFromEuler(euler.set(0.1, 0, 0));
    else if (s === 'idle' || s === 'walk') staffTurn.setFromEuler(euler.set(-0.06 + sin(f.stride) * 0.1 * smooth(0.2, 2, f.speed), 0, -0.05));
    else staffTurn.setFromEuler(euler.set(-1.12 + sin(f.stride) * 0.12, 0.2, -0.12));
  }
  private moveStaff(dt: number, v: BodyView): void {
    this.staffTarget(v);
    const riding = v.anim.state === 'ride';
    this.staff.visible = riding || this.weapon === 'staff';
    // Elde ve altında sıkı tutulur; yalnız geçişte yay salınır.
    const hold = ease(riding ? lerp(6, 40, smooth(0.15, 0.6, v.anim.age)) : lerp(8, 60, smooth(0.1, 0.35, v.anim.age)), dt);
    for (const [i, s] of this.staffAt.entries()) {
      s.step(staffPoint.getComponent(i), dt);
      s.value = lerp(s.value, staffPoint.getComponent(i), hold);
      this.staff.position.setComponent(i, s.value);
    }
    this.staff.quaternion.slerp(staffTurn, ease(riding ? 11 : 15, dt));
    this.brass.emissiveIntensity = lerp(this.brass.emissiveIntensity, v.anim.act?.startsWith('cast') ? 2.2 : riding ? (0.55 + 1.3 * this.facts.rush) * (v.glow ?? 1) : 0.06, ease(6, dt));
  }

  private capeFrame(): THREE.Matrix4 {
    this.object.updateMatrixWorld(true);
    return frame.makeTranslation(-this.object.position.x, -this.object.position.y, -this.object.position.z).multiply(this.spine.matrixWorld);
  }

  private mesh(g: THREE.BufferGeometry, m: THREE.Material = this.skin): THREE.Mesh {
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  private limb(parent: THREE.Object3D, x: number, y: number, length: number, upperParts: THREE.BufferGeometry, lowerParts: THREE.BufferGeometry): Limb {
    const upper = new THREE.Group(), lower = new THREE.Group(), end = new THREE.Group();
    upper.position.set(x, y, 0);
    lower.position.y = -length;
    upper.add(this.mesh(upperParts), lower);
    lower.add(this.mesh(lowerParts), end);
    parent.add(upper);
    return { upper, lower, end };
  }

  private buildStaff(): void {
    const path = new THREE.CatmullRomCurve3([[0, -0.82, 0], [0.012, -0.5, 0.01], [-0.012, -0.2, -0.008], [0.014, 0.12, 0.012], [-0.01, 0.4, 0], [0.012, 0.6, 0], [-0.006, 0.7, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const shaft = new THREE.TubeGeometry(path, 48, 0.021, 8), p = shaft.attributes.position!, center = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const k = Math.floor(i / 9) / 48;
      path.getPointAt(k, center);
      const knot = 0.82 + 0.4 * k + 0.16 * sin(k * 41) + 0.1 * sin(k * 97 + i);
      p.setXYZ(i, center.x + (p.getX(i) - center.x) * knot, p.getY(i), center.z + (p.getZ(i) - center.z) * knot);
    }
    shaft.computeVertexNormals();
    const fork = (side: number): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.62, 0), new THREE.Vector3(side * 0.05, 0.7, 0), new THREE.Vector3(side * 0.095, 0.765, 0)]), 8, 0.013, 6);
    this.staff.add(this.mesh(fuse([
      tint(shaft, PAINT.wood, PAINT.woodDark), tint(fork(1), PAINT.wood), tint(fork(-1), PAINT.wood),
      ...[-0.72, 0.02, 0.6].map((y) => tint(put(new THREE.CylinderGeometry(0.029, 0.028, 0.07, 9), { at: [0, y, 0] }), PAINT.wrap, PAINT.linenShade)),
    ])));
    const GAP = 0.9;
    const ring = new THREE.TorusGeometry(0.118, 0.0165, 8, 40, PI * 2 - GAP).rotateZ(PI / 2 + GAP / 2 - 0.5).translate(0, 0.875, 0);
    this.staff.add(this.mesh(ring, this.brass));
  }
}
/** Süzülürken kollar açılır, tükenince bacaklar sarkar, konarken gövde dikilir. */
const airPose = (p: ReturnType<typeof blankPose>, { sail = 0, weary = 0, flare = 0 }: BodyView): void => {
  p.armLOut = lerp(p.armLOut, 1.3, sail); p.armROut = lerp(p.armROut, 1.3, sail);
  p.legL = lerp(p.legL, -0.2, weary); p.legR = lerp(p.legR, 0.1, weary); p.nod = lerp(p.nod, -0.5, weary);
  p.tuck = lerp(p.tuck, -0.5, Math.max(weary, flare)); p.kneeL = lerp(p.kneeL, 0.7, flare); p.kneeR = lerp(p.kneeR, 0.4, flare);
};
interface Limb { upper: THREE.Group; lower: THREE.Group; end: THREE.Group }
const staffPoint = new THREE.Vector3(), staffTurn = new THREE.Quaternion(), euler = new THREE.Euler(), up = new THREE.Vector3(), frame = new THREE.Matrix4();

// ── Parçalar. Her biri kendi ekleminin uzayında. ────────────────────────────────────────────────────────────

const pelvisParts = (): THREE.BufferGeometry => fuse([
  tint(put(turned([[0.125, 0.09], [0.142, 0.03], [0.178, -0.1], [0.205, -0.235], [0.195, -0.245], [0.02, -0.13]], 18), { size: [1, 1, 0.8] }), PAINT.linen, PAINT.linenShade),
  tint(put(turned([[0.13, 0.075], [0.147, 0.07], [0.149, 0.03], [0.138, 0.025]], 18), { size: [1, 1, 0.82] }), PAINT.leather, PAINT.leatherDark),
  tint(put(new THREE.BoxGeometry(0.06, 0.056, 0.02), { at: [0, 0.048, -0.122] }), PAINT.brass),
]);
const chestParts = (): THREE.BufferGeometry => fuse([
  tint(put(turned([[0.02, 0.345], [0.075, 0.335], [0.15, 0.285], [0.158, 0.2], [0.142, 0.08], [0.13, 0], [0.02, -0.03]], 18), { size: [1, 1, 0.78] }), PAINT.linen, PAINT.linenShade),
  tint(put(new THREE.CylinderGeometry(0.058, 0.068, 0.09, 12), { at: [0, 0.35, 0] }), PAINT.linen),
  // Kapüşon: ensede yığılmış kumaş.
  tint(put(new THREE.TorusGeometry(0.105, 0.043, 9, 22), { at: [0, 0.325, 0.022], turn: [PI / 2 - 0.32, 0, 0], size: [1.12, 1, 1] }), PAINT.cape, PAINT.capeDeep),
  tint(put(ball(0.105, 14), { at: [0, 0.265, 0.135], turn: [0.45, 0, 0], size: [1.12, 1.05, 0.62] }), PAINT.cape, PAINT.capeDeep),
  tint(put(new THREE.TorusGeometry(0.165, 0.016, 6, 26), { at: [0, 0.13, 0], turn: [PI / 2, 0.86, 0], size: [1.05, 0.84, 1] }), PAINT.leather),
  tint(put(new THREE.BoxGeometry(0.12, 0.034, 0.018), { at: [0, 0.255, -0.142] }), PAINT.leather),
  tint(put(new THREE.TorusGeometry(0.019, 0.006, 5, 12), { at: [0.024, 0.255, -0.154] }), PAINT.brass),
]);
const headParts = (): THREE.BufferGeometry => {
  const parts = [
    tint(put(ball(0.158, 24), { at: [0, 0.155, 0], size: [0.97, 1.02, 0.97] }), PAINT.skin, PAINT.blush),
    tint(put(ball(0.09, 16), { at: [0, 0.068, -0.045], size: [1.08, 0.78, 0.98] }), '#eeb48f'),
    tint(put(ball(0.172, 20), { at: [0, 0.192, 0.026], size: [1.02, 0.97, 1] }), PAINT.hair, PAINT.hairDark),
  ];
  for (const side of [-1, 1]) {
    parts.push(
      tint(put(new THREE.ConeGeometry(0.036, 0.17, 8), { at: [side * 0.215, 0.158, 0.028], turn: [0.25, side * 0.45, side * -1.32], size: [1, 1, 0.42] }), PAINT.skin, PAINT.blush),
      tint(put(ball(0.021, 12), { at: [side * 0.058, 0.142, -0.142], size: [0.82, 1.32, 0.5] }), PAINT.eye, '#1d2a22'),
      tint(put(ball(0.0065, 8), { at: [side * 0.058 + 0.007, 0.153, -0.153] }), PAINT.white),
      tint(put(new THREE.CapsuleGeometry(0.0045, 0.034, 3, 6), { at: [side * 0.06, 0.192, -0.145], turn: [0, 0, PI / 2 - side * 0.16] }), PAINT.hairDark),
    );
  }
  parts.push(tint(put(new THREE.TorusGeometry(0.021, 0.0042, 5, 12, PI * 0.7), { at: [0, 0.096, -0.147], turn: [0.35, 0, PI * 1.15] }), '#a8553f'));
  // Dağınık saç: tutamlar tepeden aşağı akar, uçları dışarı kıvrılır; yüzün önü boş kalır.
  const TUFTS = 96, GOLDEN = PI * (3 - Math.sqrt(5)), crown = new THREE.Vector3(0.12, 0.96, 0.25).normalize();
  const out = new THREE.Vector3(), flow = new THREE.Vector3(), across = new THREE.Vector3(), basis = new THREE.Matrix4();
  for (let i = 0; i < TUFTS; i++) {
    const y = 1 - (i / TUFTS) * 1.5, around = Math.sqrt(Math.max(0, 1 - y * y)), a = i * GOLDEN, wild = 0.5 + 0.5 * sin(i * 12.9898);
    out.set(cos(a) * around, y, sin(a) * around);
    const front = -out.z;
    if ((front > 0.3 && y < 0.42) || (front > -0.1 && y < 0.05) || (Math.abs(out.x) > 0.86 && y < -0.02)) continue;
    flow.copy(out).sub(crown).addScaledVector(across.set(cos(i * 2.4), 0, sin(i * 2.4)), 0.35);
    flow.addScaledVector(out, -flow.dot(out)).normalize().addScaledVector(out, 0.12 + 0.3 * wild * wild).normalize();
    across.crossVectors(flow, out).normalize();
    basis.makeBasis(across, flow, new THREE.Vector3().crossVectors(across, flow));
    basis.setPosition(out.x * 0.152, out.y * 0.152 + 0.187, out.z * 0.152 + 0.02);
    const lock = tuft(0.12 + 0.05 * wild, 0.044 + 0.012 * (1 - wild), 0.05 * wild).applyMatrix4(basis);
    parts.push(tint(lock, wild > 0.62 ? PAINT.hairLight : PAINT.hair, wild > 0.25 ? PAINT.hair : PAINT.hairDark));
  }
  parts.push(tint(put(tuft(0.13, 0.016, 0.09), { at: [0.01, 0.345, 0.0], turn: [-0.7, 0.6, 0.3] }), PAINT.hairLight, PAINT.hair));
  return fuse(parts);
};
const satchelParts = (): THREE.BufferGeometry => fuse([
  tint(put(turned([[0.02, 0.075], [0.115, 0.07], [0.128, 0], [0.13, -0.12], [0.105, -0.15], [0.02, -0.152]], 12), { at: [0, -0.09, 0], size: [0.5, 1, 0.98] }), PAINT.leather, PAINT.leatherDark),
  tint(put(ball(0.118, 12), { at: [0.024, -0.075, 0], size: [0.46, 0.82, 0.96] }), '#8d5a34', PAINT.leather),
  tint(put(new THREE.BoxGeometry(0.02, 0.05, 0.03), { at: [0.082, -0.13, 0] }), PAINT.brass),
  ...[-0.05, 0.005, 0.055].map((z, i) => tint(put(new THREE.CylinderGeometry(0.02, 0.02, 0.17, 9), { at: [-0.012, 0.04 + i * 0.012, z], turn: [(i - 1) * 0.16, 0, 0.1] }), PAINT.paper, PAINT.wrap)),
]);
const sleeveParts = (): THREE.BufferGeometry => tint(turned([[0.02, 0.05], [0.06, 0.035], [0.066, -0.04], [0.064, -0.15], [0.07, -0.235], [0.02, -0.27]]), PAINT.linen, PAINT.linenShade);
const forearmParts = (side: number): THREE.BufferGeometry => fuse([
  tint(turned([[0.02, 0.04], [0.068, 0.01], [0.074, -0.075], [0.05, -0.135], [0.044, -0.165], [0.01, -0.168]]), PAINT.linen, PAINT.linenShade),
  tint(put(ball(0.041, 12), { at: [0, -0.205, 0], size: [0.72, 1.12, 0.95] }), PAINT.skin, PAINT.blush),
  tint(put(new THREE.CapsuleGeometry(0.0125, 0.032, 3, 7), { at: [side * -0.012, -0.195, -0.037], turn: [0.5, 0, 0] }), PAINT.skin),
]);
const thighParts = (): THREE.BufferGeometry => tint(turned([[0.02, 0.07], [0.088, 0.045], [0.094, -0.06], [0.08, -0.25], [0.076, -0.36], [0.02, -0.41]]), PAINT.trousers, PAINT.trousersDark);
const shinParts = (): THREE.BufferGeometry => fuse([
  tint(turned([[0.02, 0.05], [0.077, 0.02], [0.088, -0.08], [0.07, -0.155], [0.02, -0.17]]), PAINT.trousers, PAINT.trousersDark),
  tint(turned([[0.062, -0.12], [0.078, -0.125], [0.08, -0.168], [0.066, -0.178], [0.06, -0.26], [0.058, -0.345], [0.02, -0.37]]), PAINT.leather, PAINT.boot),
]);
const bootParts = (): THREE.BufferGeometry => fuse([
  tint(put(ball(0.066, 14), { at: [0, -0.012, 0.004], size: [0.98, 0.92, 1.05] }), PAINT.boot),
  tint(put(ball(0.068, 14), { at: [0, -0.026, -0.082], size: [0.95, 0.72, 1.18] }), PAINT.leather, PAINT.boot),
  tint(put(turned([[0.01, 0.012], [0.07, 0.01], [0.072, -0.012], [0.01, -0.014]], 14), { at: [0, -0.062, -0.043], size: [0.98, 1, 1.72] }), PAINT.sole),
]);
/** Kısa çırak kılıcı: önkolun ucunda, ileri yukarı bakar. */
const swordParts = (): THREE.BufferGeometry => put(fuse([
  tint(put(new THREE.CylinderGeometry(0.015, 0.017, 0.15, 9), { at: [0, -0.02, 0] }), PAINT.leather, PAINT.leatherDark),
  tint(put(ball(0.024, 10), { at: [0, -0.105, 0] }), PAINT.brass),
  tint(put(new THREE.CapsuleGeometry(0.015, 0.15, 4, 9), { at: [0, 0.065, 0], turn: [0, 0, PI / 2] }), PAINT.brass, '#8a5a2a'),
  tint(put(turned([[0.004, 0.68], [0.02, 0.6], [0.03, 0.42], [0.031, 0.2], [0.027, 0.07]], 12), { size: [1, 1, 0.3] }), '#f3eee0', '#8f97b4'),
]), { turn: [-2.15, 0, 0] });
/** Kısa yay: sol elde, kol uzanınca dik durur. */
const bowParts = (): THREE.BufferGeometry => {
  const limb = new THREE.CatmullRomCurve3([[0, 0.16, -0.5], [0, 0.05, -0.42], [0, -0.05, -0.2], [0, -0.02, 0], [0, -0.05, 0.2], [0, 0.05, 0.42], [0, 0.16, 0.5]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const string = new THREE.LineCurve3(new THREE.Vector3(0, 0.155, -0.49), new THREE.Vector3(0, 0.155, 0.49));
  return fuse([
    tint(new THREE.TubeGeometry(limb, 40, 0.014, 8), PAINT.wood, PAINT.woodDark), tint(new THREE.TubeGeometry(string, 2, 0.0025, 5), PAINT.linen),
    tint(put(new THREE.CylinderGeometry(0.021, 0.021, 0.12, 10), { at: [0, -0.024, 0], turn: [PI / 2, 0, 0] }), PAINT.leather, PAINT.leatherDark),
  ]);
};
