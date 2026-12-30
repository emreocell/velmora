/** Camsırt: kuma oturmuş gemi boyunda balina. Görünüşü ve bedeni buradadır; görev akışı yalnız `state`i değiştirir.
 *  Oyuncu sırtında yürür; dört parlak şişenin yeri `lettersAt`tedir. */
import { Group, type Matrix4, type Mesh, type Object3D, type SkinnedMesh, Sphere, Vector3 } from 'three';
import type { GameContext, Solid, SolidField } from '../../contracts';
import type { Deck } from '../../core/solids';
import { lampLit } from '../../world/ebb/lamp';
import { ebbUniforms } from '../../world/ebb/tide';
import { footholdAt, postsOf, type Relief, reliefOf } from './back';
import { Bottles } from './bottles';
import { clamp, smooth } from './maths';
import { type GlassbackState, liftAt, makePose, poseAt } from './motion';
import { eyeMaterial, skinMaterial, type SkinUniforms } from './skin';

export { type GlassbackState, WAKE_TIME } from './motion';
/** Göğsün altındaki kum; `yaw` 0 iken baş -z'ye bakar. */
export interface Berth { x: number; y: number; z: number; yaw: number }

const FOLDER = 'models/camsirt/';
/** Uzak modele geçiş ve geri dönüş, m. */
const FAR = 135, NEAR = 125, SHADOW_FAR = 160;
const REACH = 24, SIZE = 26;
/** Su bu yükseklikte gövdeyi kaldırmaya başlar, bu yükseklikte bütünüyle taşır (kumdan, m). */
const LIFT_FROM = 1.4, DRAUGHT = 3.1, SETTLE = 0.55;
/** Gidiş: kalktıktan sonra bekler, döner, hızlanır, açıkta dalar. */
const LINGER = 7, CRUISE = 5.5, GATHER = 9, TURN = 0.085, DIVE_AFTER = 34, DIVE_LONG = 9, DIVE_DEEP = 16, DIVE_TILT = 0.2;
/** Suda yana ittiği yer: yarı boyu, yarı eni, sırtı, m; itişi, m/sn. */
const HULL = { half: 17, wide: 6.5, high: 7, push: 7 };
const LID_UP = 0.72, LID_DOWN = 0.26;
const CHEST_Z = -2;

interface DeckHost extends SolidField { addDeck(d: Deck): void; removeDeck(d: Deck): void }
const carries = (s: SolidField): s is DeckHost => 'addDeck' in s;

export class Glassback {
  readonly object = new Group();
  /** Açık denizin yönü: gidişte başın döneceği açı. */ heading = 0;
  private current: GlassbackState = 'beached';
  private since = 0;
  private afloat = 0;
  /** Su taşımaya başlayalı geçen süre. */ private under = 0;
  private far = false;
  private solid = false;
  private readonly own: SkinUniforms = { uGlass: { value: 0 } };
  private readonly pose = makePose();
  private readonly bones: Record<string, Object3D> = {};
  private readonly rest = new Map<Object3D, Vector3>();
  private readonly near: Mesh[] = [];
  private readonly distant: Mesh;
  private readonly bottles: Bottles;
  private readonly relief: Relief;
  private readonly posts: Solid[];
  private readonly deck: Deck;

  constructor(private readonly ctx: GameContext, model: Object3D, maps: { color: Parameters<typeof skinMaterial>[0]; share: Parameters<typeof skinMaterial>[1] }, private readonly berth: Berth) {
    this.object.name = 'camsirt-yeri'; this.object.add(model);
    const skins = ['deri', 'goz', 'ip', 'uzak'].map((n) => model.getObjectByName(n) as SkinnedMesh), [skin, , , distant] = skins as [SkinnedMesh, SkinnedMesh, SkinnedMesh, SkinnedMesh];
    const hide = lampLit(skinMaterial(maps.color, maps.share, this.own)), eye = eyeMaterial(maps.color, this.own), { skeleton } = skin;
    for (const m of skins) {
      if (m !== skin) m.bind(skeleton, m.bindMatrix);
      m.material = m.name === 'goz' ? eye : hide; m.castShadow = m.receiveShadow = true; m.boundingSphere = new Sphere(new Vector3(0, 3, 2), SIZE);
    }
    this.near = skins.slice(0, 3); this.distant = distant; distant.visible = false;
    for (const b of skeleton.bones) { this.bones[b.name] = b; this.rest.set(b, b.position.clone()); }
    this.place();
    this.relief = reliefOf(cornersOf(skin, this.object.matrixWorld.clone().invert()));
    this.bottles = new Bottles(model, skeleton.bones, skeleton.boneInverses.map((m: Matrix4) => m), this.own);
    model.getObjectByName('mektup_cam')!.parent!.children.filter((c) => /_(cam|ic)$/.test(c.name)).forEach((c) => c.removeFromParent());
    const c = Math.cos(berth.yaw), s = Math.sin(berth.yaw);
    this.posts = postsOf(this.relief).map((p) => ({ ...p, x: berth.x + p.x * c + p.z * s, z: berth.z - p.x * s + p.z * c, bottom: p.bottom + berth.y, top: p.top + berth.y }));
    this.deck = { x: berth.x, z: berth.z, reach: REACH, surface: this.surface };
    ctx.scene.add(this.object, this.bottles.group); this.stand(true); this.update(0, 0, -Infinity);
  }

  static async load(ctx: GameContext, berth: Berth): Promise<Glassback> {
    const base = import.meta.env.BASE_URL + FOLDER, [model, color, share] = await Promise.all([ctx.loadModel(`${base}camsirt.glb`), ctx.loadTexture(`${base}boya.webp`), ctx.loadTexture(`${base}pay.webp`, { srgb: false })]);
    return new Glassback(ctx, model, { color, share }, berth);
  }

  get state(): GlassbackState { return this.current; }
  set state(next: GlassbackState) {
    if (next === this.current) return;
    if (next === 'beached') { this.afloat = this.under = 0; this.place(); this.bottles.restore(); }
    this.current = next; this.since = 0; ebbUniforms.uLain.value = next === 'gone' ? 0 : 1; this.stand(next === 'beached' || next === 'waking');
    this.object.visible = this.bottles.group.visible = next !== 'gone';
  }

  /** Sırttaki dört parlak şişe, dünya uzayında; her karede tazelenir. */
  get lettersAt(): readonly Vector3[] { return this.bottles.letters; }
  /** Oyuncu şişeyi aldı. */
  take(i: number): void { this.bottles.take(i); }
  has(i: number): boolean { return this.bottles.has(i); }
  /** Gözün yeri; konuşma kamerası buraya bakar. */
  eyeAt(out: Vector3, side: 'l' | 'r' = 'l'): Vector3 { return out.setFromMatrixPosition(this.bones[`goz_${side}`]!.matrixWorld); }

  /** Yüzen gövdenin içinde kalanı yana iter; dönen değer itilip itilmediğidir. */
  sweep(p: Vector3, dt: number): boolean {
    if (this.current !== 'rising') return false;
    const { position: o, rotation: { y } } = this.object, c = Math.cos(y), s = Math.sin(y), dx = p.x - o.x, dz = p.z - o.z, along = dx * s + dz * c, across = dx * c - dz * s;
    if (Math.abs(along) > HULL.half || Math.abs(across) > HULL.wide || p.y > o.y + HULL.high) return false;
    const k = (across < 0 ? -1 : 1) * HULL.push * dt; p.x += c * k; p.z -= s * k; return true;
  }

  /** `sea`: gövdenin yanındaki su yüzeyi, dünya yüksekliği; su yoksa -Infinity. */
  update(dt: number, time: number, sea: number): void {
    if (this.current === 'gone') return;
    ebbUniforms.uLain.value = 1 - this.afloat; this.since += dt; this.float(dt, time, sea);
    const p = poseAt(this.pose, this.current, time, this.since, this.afloat);
    this.own.uGlass.value = p.glow; this.bend(); this.object.updateMatrixWorld(true);
    const away = this.ctx.camera.position.distanceTo(this.object.position);
    this.far = away > (this.far ? NEAR : FAR);
    for (const m of this.near) { m.visible = !this.far; m.castShadow = away < SHADOW_FAR; }
    this.distant.visible = this.far; this.bottles.group.visible = !this.far; if (!this.far || dt === 0) this.bottles.update();
  }

  /** Su gövdeyi kaldırır; kalkan balina bekler, açığa döner, hızlanır ve dalar. */
  private float(dt: number, time: number, sea: number): void {
    if (this.current !== 'rising') return;
    const { position: at, rotation } = this.object, depth = Number.isFinite(sea) ? sea - this.berth.y : 0;
    this.afloat += (smooth(LIFT_FROM, DRAUGHT + 0.4, depth) - this.afloat) * (1 - Math.exp(-SETTLE * dt));
    if (this.afloat > 0.9) this.under += dt;
    const out = this.under - LINGER, dive = smooth(0, DIVE_LONG, out - DIVE_AFTER), pace = smooth(0, GATHER, out), bob = 0.16 * Math.sin(time * 0.7) * this.afloat;
    at.y += (this.berth.y + Math.max(0, depth - DRAUGHT + bob) - dive * DIVE_DEEP - at.y) * (1 - Math.exp(-SETTLE * 2 * dt));
    const wide = Math.atan2(Math.sin(this.heading - rotation.y), Math.cos(this.heading - rotation.y)), turn = clamp(wide, -TURN, TURN) * pace;
    rotation.y += turn * dt; rotation.z += (-turn * 1.3 + 0.02 * this.afloat * Math.sin(time * 0.5) - rotation.z) * dt; rotation.x += (-DIVE_TILT * 4 * dive * (1 - dive) - rotation.x) * dt * 1.5;
    at.x -= Math.sin(rotation.y) * CRUISE * pace * dt; at.z -= Math.cos(rotation.y) * CRUISE * pace * dt;
    if (dive >= 1) this.state = 'gone';
  }

  private bend(): void {
    const p = this.pose, b = this.bones, rise = (n: string, k: number): void => { const o = b[n]!; o.position.y = this.rest.get(o)!.y + k; };
    b.gogus!.scale.set(1 + 0.014 * p.breath, 1 + 0.016 * p.breath, 1); rise('gogus', liftAt(0, p.breath) * 0.55); rise('bel', liftAt(5, p.breath) * 0.6);
    b.bas!.rotation.x = p.head; b.bel!.rotation.x = p.spine[0]; b.sagri!.rotation.x = p.spine[1]; b.kuyruk1!.rotation.x = p.spine[2]; b.kuyruk2!.rotation.x = p.spine[3];
    for (const [d, side] of SIDES) {
      b[`kol1_${d}`]!.rotation.z = side * p.arm; b[`kol2_${d}`]!.rotation.z = side * p.tip * 0.6; b[`kol3_${d}`]!.rotation.z = side * p.tip; b[`karin_${d}`]!.rotation.z = side * p.tip * 0.7;
      b[`yelpaze_${d}`]!.rotation.x = p.fluke; b[`ust_${d}`]!.rotation.z = side * p.lid * LID_UP; b[`alt_${d}`]!.rotation.z = -side * p.lid * LID_DOWN;
      b[`goz_${d}`]!.rotation.set(0, p.lookX, side * p.lookY);
    }
  }

  private readonly surface = (x: number, z: number): number => {
    const { berth: b } = this, c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z, lx = dx * c - dz * s, lz = dx * s + dz * c, y = footholdAt(this.relief, lx, lz);
    return y === -Infinity ? y : b.y + y + liftAt(lz - CHEST_Z, this.pose.breath);
  };

  private place(): void { this.object.position.set(this.berth.x, this.berth.y, this.berth.z); this.object.rotation.set(0, this.berth.yaw, 0); this.object.updateMatrixWorld(true); }

  /** Yalnız kumda yatarken katıdır. */
  private stand(on: boolean): void {
    if (on === this.solid) return; this.solid = on; const { solids } = this.ctx;
    for (const p of this.posts) if (on) solids.add(p); else solids.remove(p);
    if (carries(solids)) if (on) solids.addDeck(this.deck); else solids.removeDeck(this.deck);
  }

  dispose(): void { this.stand(false); ebbUniforms.uLain.value = 0; this.bottles.dispose(); this.object.removeFromParent(); for (const m of [this.near[0]!, this.near[1]!]) (m.material as { dispose(): void }).dispose(); }
}

const SIDES = [['l', -1], ['r', 1]] as const;

/** Yatış duruşundaki derinin üçgen köşeleri, `toLocal` uzayında. */
function cornersOf(skin: SkinnedMesh, toLocal: Matrix4): Float32Array {
  const index = skin.geometry.index!, count = skin.geometry.getAttribute('position').count, at = new Float32Array(count * 3), out = new Float32Array(index.count * 3), v = new Vector3(), m = toLocal.clone().multiply(skin.matrixWorld);
  for (let i = 0; i < count; i++) skin.getVertexPosition(i, v).applyMatrix4(m).toArray(at, i * 3);
  for (let i = 0; i < index.count; i++) out.set(at.subarray(index.getX(i) * 3, index.getX(i) * 3 + 3), i * 3);
  return out;
}
