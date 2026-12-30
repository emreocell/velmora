/** Suskun: söylenmemiş söz. İnsan boyunda deniz suyu, üstüne dolanmış ıslak mektuplar, göğsünde çekirdek.
 *  Kuralları bilmez; yalnız `HushView`ı gösterir. Kurulur kurulmaz döner, modeli inince görünür. */
import { type Bone, BufferAttribute, BufferGeometry, Color, Group, type Material, Mesh, type Object3D, PlaneGeometry, type SkinnedMesh, Sphere, type Texture, Vector3 } from 'three';
import type { Element, GameContext } from '../../contracts';
import { FLIES, type HushState, JOINTS, makePose, type Mood, OPEN, poseAt, smooth, WRAPPED, WRAPS } from './pose';
import { haloMaterial, makeOwn, moteMaterial, sheetMaterial, veilMaterial, waterMaterial } from './skin';
import { KINDS, TONES } from './tones';

export interface HushView {
  readonly position: Vector3; yaw: number; state: HushState; readonly seed: number; /** `rest`te zırhı kırık: sendeler. */ broken?: boolean;
  /** Çekirdeğin rengi. */ learnt: Element | null; /** Kâğıtları içeri çekiş, 0..1. */ gather: number; /** Yeni vuruldu, 1'den söner. */ hurt: number; /** Dağılma, 0..1. */ parted: number;
}
export interface HushBody { readonly object: Object3D; /** Model indi. */ readonly ready?: boolean; readonly failed?: boolean; update(dt: number, time: number, view: HushView): void; dispose(): void }

const FOLDER = 'models/suskun/';
/** Çekirdeğin göğüs kemiğine göre yeri. */
const HEART = new Vector3(0.012, 0.072, -0.058);
const MOTES = 22, SPREAD = { speed: 2.6, whole: 2.4 };
/** Duruşun yetişme hızı, 1/sn; saldırı ve vuruş daha hızlıdır. */
const EASE = 7, SNAP = 19;
const MELT = { from: 0.02, to: 0.5 }, FADE = { from: 0.36, to: 0.66 };
const TOP_SPEED = 2.5, NEAR = 60;

export const makeHush = (ctx: GameContext): HushBody => new Hush(ctx);

export class Hush implements HushBody {
  readonly object = new Group();
  /** Model indi, gövde ekranda. */ ready = false;
  /** Model gelmedi; Suskun görünmez ama dövüşü sürer. */ failed = false;
  private readonly own = makeOwn();
  private readonly pose = makePose();
  private readonly mood: Mood = { state: 'idle', age: 0, gather: 0, struck: false, pace: 0, hurt: 0, parted: 0 };
  private readonly bones: Object3D[] = [];
  private readonly meshes: Mesh[] = [];
  private readonly materials: Material[] = [];
  private readonly old = new Vector3(Infinity);
  private readonly speed = new Vector3();
  private learnt: Element | null = null;
  private spread = SPREAD.whole;
  private rise = 0;
  private dead = false;
  private base = 0;

  constructor(private readonly ctx: GameContext) { this.object.name = 'suskun'; this.fetch().catch((error: unknown) => { this.failed = true; console.warn('Suskun yüklenemedi', error); }); }

  private async fetch(): Promise<void> {
    const at = import.meta.env.BASE_URL + FOLDER, [model, page] = await Promise.all([this.ctx.loadModel(`${at}suskun.glb`), this.ctx.loadTexture(`${at}mektup.webp`, { repeat: true })]);
    if (!this.dead) this.build(model, page);
  }

  private build(model: Object3D, page: Texture): void {
    const { own, meshes, materials } = this, paints: [string, Material, number][] = [['kagit', sheetMaterial(page, own), 0], ['pelerin', veilMaterial(own), 3], ['su', waterMaterial(own), 2]];
    const skin = model.getObjectByName('su') as SkinnedMesh;
    for (const [name, paint, order] of paints) {
      const m = model.getObjectByName(name) as SkinnedMesh; if (m !== skin) m.bind(skin.skeleton, m.bindMatrix);
      m.material = paint; m.renderOrder = order; m.castShadow = name === 'su'; m.receiveShadow = name === 'kagit'; m.boundingSphere = new Sphere(new Vector3(0, 1, 0), 3.4); meshes.push(m); materials.push(paint);
    }
    for (const j of JOINTS) this.bones.push(model.getObjectByName(j)!);
    model.updateMatrixWorld(true); own.uRest.value.copy(model.matrixWorld).invert().multiply(this.bones[0]!.matrixWorld).multiply(skin.skeleton.boneInverses[skin.skeleton.bones.indexOf(this.bones[0] as Bone)]!);
    this.base = this.bones[0]!.position.y;
    const halo = new Mesh(new PlaneGeometry(1, 1), haloMaterial(own)), motes = new Mesh(moteShape(this.ctx), moteMaterial(own));
    for (const [m, order] of [[halo, 5], [motes, 4]] as const) { m.renderOrder = order; m.frustumCulled = false; meshes.push(m); materials.push(m.material); }
    this.object.add(model, halo, motes); this.ready = true;
  }

  update(dt: number, time: number, v: HushView): void {
    const { object, own, mood, speed } = this;
    if (this.old.x === Infinity) this.old.copy(v.position);
    const calm = 1 - Math.exp(-5 * dt), inv = 1 / Math.max(dt, 1e-3);
    step.subVectors(v.position, this.old).multiplyScalar(inv); this.old.copy(v.position); if (step.lengthSq() > 100) step.set(0, 0, 0); speed.lerp(step, calm);
    if (v.state !== mood.state) { mood.struck = v.state === 'rest' && !v.broken; mood.state = v.state; mood.age = 0; } else mood.age += dt;
    mood.gather = v.state === 'gather' ? v.gather : 0; mood.hurt = v.hurt; mood.parted = v.parted; mood.pace += (Math.min(1, speed.length() / TOP_SPEED) - mood.pace) * calm;
    object.position.copy(v.position); object.rotation.y = v.yaw; object.visible = v.parted < 1;
    this.colour(dt, v.learnt);
    if (!this.ready || !object.visible) return;
    const t = time + v.seed * 1.7, wild = mood.struck && v.state === 'rest' && mood.age < OPEN || v.hurt > 0.3 || v.gather > 0.8, k = 1 - Math.exp(-(wild ? SNAP : EASE) * dt);
    poseAt(this.pose, mood, t); this.rise += (this.pose.rise - this.rise) * k;
    this.bones.forEach((b, i) => { const [x, y, z] = this.pose[JOINTS[i]!]; b.rotation.x += (x - b.rotation.x) * k; b.rotation.y += (y - b.rotation.y) * k; b.rotation.z += (z - b.rotation.z) * k; });
    this.bones[0]!.position.y = this.base + this.rise * (1 - smooth(0, 0.3, v.parted));
    object.updateMatrixWorld(true);
    own.uSeed.value = v.seed % 97; own.uHeartAt.value.copy(HEART).applyMatrix4(this.bones[2]!.matrixWorld); own.uHeart.value.copy(own.uHeartAt.value); object.worldToLocal(own.uHeart.value);
    own.uLag.value.copy(speed).applyAxisAngle(UP, -v.yaw);
    const struck = mood.struck && v.state === 'rest' && !v.parted, fly = struck && mood.age < FLIES ? mood.age / FLIES : 0, wrap = struck ? smooth(WRAPS, WRAPPED, mood.age) : 1;
    own.uSheets.value.set(v.parted ? 0 : smooth(0, 0.92, mood.gather), fly, fly ? 1 : wrap, v.parted);
    const melt = smooth(MELT.from, MELT.to, v.parted), power = 1 + 1.3 * mood.gather + 1.4 * v.hurt - (struck ? 0.55 * (1 - wrap) * (1 - fly) : 0);
    own.uBody.value.set(melt, smooth(FADE.from, FADE.to, v.parted), power * (1 - melt), v.hurt);
    const far = this.ctx.camera.position.distanceTo(v.position) > NEAR; this.meshes[2]!.castShadow = !far && !v.parted; this.meshes[4]!.visible = !far;
  }

  /** Öğrenilen renk göğüsten uçlara yayılır. */
  private colour(dt: number, next: Element | null): void {
    const { own } = this, to = TONES[next ?? 'none'];
    if (next !== this.learnt) { own.uWasDeep.value.copy(own.uDeep.value); own.uWasWater.value.copy(own.uWater.value); own.uDeep.value.copy(to.deep); own.uWater.value.copy(to.water); this.learnt = next; this.spread = 0; }
    this.spread = Math.min(SPREAD.whole, this.spread + SPREAD.speed * dt); own.uSpread.value = this.spread; const k = 1 - Math.exp(-8 * dt); own.uHue.value.lerp(to.glow as Color, k);
    KINDS.forEach((kind, i) => { const was = own.uKind.value.getComponent(i); own.uKind.value.setComponent(i, was + ((kind === next ? 1 : 0) - was) * k); });
  }

  dispose(): void {
    this.dead = true; this.object.removeFromParent(); for (const m of this.materials) m.dispose(); for (const m of this.meshes.slice(3)) m.geometry.dispose();
    (this.meshes[2] as SkinnedMesh | undefined)?.skeleton.dispose();
  }
}

const UP = new Vector3(0, 1, 0), step = new Vector3();
function moteShape(ctx: GameContext): BufferGeometry {
  const rng = ctx.rng.fork('hush'), at: number[] = [], seed: number[] = [], index: number[] = [];
  for (let i = 0; i < MOTES; i++) { const s = [rng.next(), rng.next(), rng.next(), rng.next()], q = i * 4; for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const) { at.push(x, y, 0); seed.push(...s); } index.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('aSeed', new BufferAttribute(new Float32Array(seed), 4)); g.setIndex(index); return g;
}
