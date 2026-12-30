/** Binek at: görünüş ve hareket. Beş basamak tek modeldedir; oyun mantığı burada yoktur. İleri -z, `object` yerde, gövdenin altındadır. */
import * as T from 'three';
import { modelLoader } from '../../core/modelLoader';
import { phoneBitmap } from '../../core/assets';
import type { GameContext, Quality } from '../../contracts';
import { makeCoat, type Coat } from './coat';
import { GAITS, gaitFor, strideRate, type Gait } from './gait';

export type Stage = 1 | 2 | 3 | 4 | 5;
export type SteedClip = Gait | 'dinlenme' | 'esinme' | 'kalkis' | 'havada' | 'inis' | 'fren' | 'sahlanma' | 'cagrilma' | 'dagilma';
export interface SteedMotion {
  /** İleri hız, m/sn; verilirse adımı at kendi seçer. */ speed?: number;
  /** Dönüş hızı, radyan/sn; sola artı. Gövde içe yatar. */ turn?: number;
  wind?: { strength: number };
}
interface Look { nature: number; magic: number; stars: number; grown: number; hair: 1 | 2 | 3 }

const URL_MODEL = 'models/at/at.glb';
const LOOKS: Record<Stage, Look> = {
  1: { nature: 0, magic: 0, stars: 0, grown: 0, hair: 1 },
  2: { nature: 0.36, magic: 0, stars: 0, grown: 1, hair: 1 },
  3: { nature: 1, magic: 0, stars: 0, grown: 1, hair: 2 },
  4: { nature: 1, magic: 0.56, stars: 0.45, grown: 1, hair: 3 },
  5: { nature: 1, magic: 1, stars: 1, grown: 1, hair: 3 },
};
const ONCE: ReadonlySet<string> = new Set(['kalkis', 'inis', 'fren', 'sahlanma', 'cagrilma', 'dagilma', 'esinme']);
/** Başkalaşma süresi ve adım geçişi, sn; uzak modele geçiş, m. */
const CHANGE = 2.4, FADE = 0.28, FAR = 38;
/** Dönüşte yatma: rad/s başına radyan, en çok ve yaklaşma hızı. */
const LEAN = 0.035, LEAN_SPEED = 0.028, LEAN_MOST = 0.3, LEAN_RATE = 4;
const BREEZE_CALM = 0.35, BREEZE_RUN = 0.06;

export async function createSteed(ctx: GameContext): Promise<Steed> {
  const { scene, animations } = await modelLoader().loadAsync(import.meta.env.BASE_URL + URL_MODEL);
  if (ctx.quality === 'low' && typeof ImageBitmap !== 'undefined') {
    const skin = scene.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh;
    const coat = skin.material as T.MeshStandardMaterial;
    for (const map of [coat.map, coat.emissiveMap, coat.aoMap, coat.normalMap]) {
      if (map?.image instanceof ImageBitmap) map.image = await phoneBitmap(map.image);
    }
  }
  return new Steed(ctx, scene, animations);
}

export class Steed {
  readonly object = new T.Group();
  readonly clips: readonly string[];
  /** Binicinin bağlandığı kemikler. */ readonly seat: T.Object3D;
  readonly reins: readonly [left: T.Object3D, right: T.Object3D];
  readonly stirrups: readonly [left: T.Object3D, right: T.Object3D];
  readonly coat: Coat;
  /** Kendi odasında yakından gösteriliyor; oyun kamerasının uzaklığına bakılmaz. */ staged = false;
  private readonly body = new T.Group();
  private readonly mixer: T.AnimationMixer;
  private readonly actions = new Map<string, T.AnimationAction>();
  private readonly meshes = new Map<string, T.SkinnedMesh>();
  private readonly from: Look = { ...LOOKS[1] };
  private stage: Stage = 1;
  private change = 1;
  private lean = 0;
  private clip = '';
  private far = false;
  private quality: Quality;

  constructor(private readonly ctx: GameContext, model: T.Object3D, animations: T.AnimationClip[]) {
    this.quality = ctx.quality;
    this.object.add(this.body);
    this.body.add(model);
    const first = model.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh;
    const coat = this.coat = makeCoat(first.material as T.MeshStandardMaterial);
    model.traverse((o) => {
      const m = o as T.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      const grows = m.geometry.hasAttribute('_grow'), streak = m.name === 'isik';
      m.material = streak ? coat.streak : grows ? coat.growing : coat.body;
      m.castShadow = !streak;
      m.customDepthMaterial = grows ? coat.castGrowing : coat.castBody;
      m.frustumCulled = false;
      this.meshes.set(m.name, m);
    });
    const bone = (name: string): T.Object3D => model.getObjectByName(T.PropertyBinding.sanitizeNodeName(name))!;
    this.seat = bone('seat');
    this.reins = [bone('rein.L'), bone('rein.R')];
    this.stirrups = [bone('stirrup.L'), bone('stirrup.R')];
    this.mixer = new T.AnimationMixer(model);
    for (const c of animations) {
      const a = this.mixer.clipAction(c);
      if (ONCE.has(c.name)) { a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions.set(c.name, a);
    }
    this.clips = animations.map((c) => c.name);
    this.setStage(1, true);
    this.play('dinlenme', 0);
  }

  get current(): string { return this.clip; }
  /** Çalan klibin evresi, 0..1. */ get phase(): number { const a = this.actions.get(this.clip); return a ? a.time / a.getClip().duration : 0; }
  duration(clip: SteedClip): number { return this.actions.get(clip)?.getClip().duration ?? 0; }
  setQuality(q: Quality): void { this.quality = q; this.show(); }

  /** Basamak değişince boya yayılarak, yıldızlar çizilerek gelir; `now` beklemeden kurar. */
  setStage(stage: Stage, now = false): void {
    const { nature, magic, stars, grown } = this.coat.knobs;
    Object.assign(this.from, { nature: nature.value, magic: magic.value, stars: stars.value, grown: grown.value });
    this.stage = stage;
    this.change = now ? 1 : 0;
    this.paint();
    this.show();
  }

  play(clip: SteedClip, fade = FADE): void {
    const next = this.actions.get(clip);
    if (!next || clip === this.clip) return;
    const old = this.actions.get(this.clip);
    next.reset().setEffectiveWeight(1).setEffectiveTimeScale(1).play();
    // Adımdan adıma geçerken evre korunur; ayaklar yerinden sıçramaz.
    if (old && clip in GAITS && this.clip in GAITS) next.time = (old.time / old.getClip().duration) * next.getClip().duration;
    if (old) { if (fade > 0) old.crossFadeTo(next, fade, false); else old.stop(); }
    this.clip = clip;
  }

  /** Klibin verilen anında durur (0..1). */
  hold(clip: SteedClip, part: number): void {
    this.play(clip, 0);
    const act = this.actions.get(clip);
    if (act) { act.paused = false; act.time = part * act.getClip().duration; }
    this.update(0);
  }

  update(dt: number, motion: SteedMotion = {}): void {
    const { knobs } = this.coat, speed = motion.speed ?? 0;
    knobs.clock.value += dt;
    if (motion.speed !== undefined) {
      const gait = gaitFor(speed, this.clip);
      if (gait) { this.play(gait); this.actions.get(gait)?.setEffectiveTimeScale(strideRate(speed, gait)); }
      else if (this.clip in GAITS) this.play('dinlenme');
    }
    if (this.change < 1) { this.change = Math.min(1, this.change + dt / CHANGE); this.paint(); }
    this.mixer.update(dt);
    const goal = T.MathUtils.clamp((motion.turn ?? 0) * (LEAN + speed * LEAN_SPEED), -LEAN_MOST, LEAN_MOST);
    this.lean += (goal - this.lean) * (1 - Math.exp(-dt * LEAN_RATE));
    this.body.rotation.z = this.lean;
    knobs.breeze.value = BREEZE_CALM + (motion.wind?.strength ?? this.ctx.atmosphere.wind.strength) * 0.5 + speed * BREEZE_RUN;
    knobs.drift.value = 1 + speed * 0.12;
    const act = this.actions.get(this.clip), at = act ? act.time / act.getClip().duration : 1;
    knobs.whole.value = this.clip === 'cagrilma' ? T.MathUtils.smoothstep(at, 0.04, 0.62) : this.clip === 'dagilma' ? 1 - T.MathUtils.smoothstep(at, 0.3, 0.98) : 1;
    const far = !this.staged && this.ctx.camera.getWorldPosition(eye).distanceTo(this.object.getWorldPosition(here)) > FAR;
    if (far !== this.far) { this.far = far; this.show(); }
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.object.removeFromParent();
    for (const m of this.meshes.values()) { m.geometry.dispose(); m.skeleton.dispose(); }
    this.coat.dispose();
  }

  private paint(): void {
    const k = T.MathUtils.smootherstep(this.change, 0, 1), to = LOOKS[this.stage];
    for (const name of ['nature', 'magic', 'stars', 'grown'] as const) this.coat.knobs[name].value = T.MathUtils.lerp(this.from[name], to[name], k);
  }

  private show(): void {
    const { hair } = LOOKS[this.stage], near = !this.far && this.quality !== 'low', prefix = near ? '' : 'uzak_';
    for (const [name, mesh] of this.meshes) mesh.visible = name === 'isik' ? near && this.stage === 5 : [`${prefix}beden`, `${prefix}kosum`, `${prefix}kil${hair}`].includes(name);
  }
}
const eye = new T.Vector3(), here = new T.Vector3();
