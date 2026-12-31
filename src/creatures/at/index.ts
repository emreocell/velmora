/** Binek at: görünüş ve hareket. Beş basamak tek modeldedir; oyun mantığı burada yoktur. İleri -z, `object` yerde, gövdenin altındadır. */
import * as T from 'three';
import { modelLoader } from '../../core/modelLoader';
import { phoneBitmap } from '../../core/assets';
import type { GameContext, Quality } from '../../contracts';
import { makeCoat, type Coat } from './coat';
import { Life } from './life';
import { Leg } from './leg';
import { soften } from './curve';
import { GAITS, NAMES, Stride, type Gait } from './gait';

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
const STILL: SteedMotion = {};
const finite = (v = 0): number => Number.isFinite(v) ? v : 0;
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
  private readonly layers: { action: T.AnimationAction; index: number; from: number }[] = [];
  private readonly legs: Leg[];
  private readonly life: Life;
  private overlay = 0;
  private previousOverlay = 0;
  private readonly stride: Stride;
  private blend = 1;
  private fade = 0;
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
    this.life = new Life(bone, this.reins);
    this.legs = ['toynak.L', 'toynak.R', 'arttoynak.L', 'arttoynak.R'].map((n, i) => new Leg(bone(n), i));
    this.stride = new Stride(ctx.rng.fork('at-adim'));
    this.mixer = new T.AnimationMixer(model);
    for (const c of animations) {
      if (c.name in GAITS) soften(c, this.stride);
      const a = this.mixer.clipAction(c);
      if (ONCE.has(c.name)) { a.setLoop(T.LoopOnce, 1); a.clampWhenFinished = true; }
      this.actions.set(c.name, a);
      this.layers.push({ action: a, index: NAMES.indexOf(c.name as Gait), from: 0 });
    }
    this.clips = animations.map((c) => c.name);
    this.setStage(1, true);
    this.play('dinlenme', 0);
  }

  /** Her nal için sıfırdan geçiş basış anıdır. */
  get contacts(): ArrayLike<number> | null { return this.stride.active ? this.stride.contacts : null; }
  get current(): string { return this.clip; }
  /** Çalan klibin evresi, 0..1. */
  get phase(): number {
    if (this.stride.active) return this.stride.phase;
    const a = this.actions.get(this.clip);
    return a ? a.time / a.getClip().duration : 0;
  }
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
    if (!next || (clip === this.clip && !this.stride.active && fade > 0)) return;
    const phase = clip in GAITS && this.clip in GAITS ? this.phase : 0;
    this.transition(fade);
    this.stride.active = false;
    this.clip = clip;
    next.reset().play();
    next.time = phase * next.getClip().duration;
    if (fade === 0) this.mix(0);
  }

  /** Yarım kalmış geçiş de o anki ağırlıklardan devam eder. */
  private transition(fade: number): void {
    this.previousOverlay = this.overlay;
    this.blend = 0; this.fade = fade;
    for (const layer of this.layers) layer.from = layer.action.isScheduled() ? layer.action.getEffectiveWeight() : 0;
  }

  private mix(dt: number): void {
    this.blend = this.fade > 0 ? Math.min(1, this.blend + dt / this.fade) : 1;
    for (const { action, index, from } of this.layers) {
      const clip = action.getClip();
      const target = this.stride.active ? this.stride.weight(index) : Number(this.clip === clip.name);
      const weight = T.MathUtils.lerp(from, target, this.blend);
      if (!weight) {
        if (action.isScheduled()) action.stop();
        continue;
      }
      if (!action.isScheduled()) action.play();
      if (this.stride.active && index >= 0) {
        action.paused = true;
        action.time = this.stride.phase * clip.duration;
      }
      action.setEffectiveWeight(weight);
    }
  }

  /** Lab aynı çekimi baştan oynatır. */
  resetMotion(): void {
    this.lean = 0;
    this.stride.reset(this.ctx.rng.fork('at-adim'));
    this.coat.knobs.clock.value = 0;
    this.hold('dinlenme', 0);
  }

  /** Klibin verilen anında durur (0..1). */
  hold(clip: SteedClip, part: number): void {
    this.play(clip, 0);
    const act = this.actions.get(clip);
    if (act) { act.paused = false; act.time = part * act.getClip().duration; }
    this.update(0);
  }

  update(dt: number, motion: SteedMotion = STILL): void {
    dt = Math.max(0, finite(dt));
    const { knobs } = this.coat, speed = Math.max(0, finite(motion.speed));
    knobs.clock.value += dt;
    if (speed >= GAITS.yuruyus.from) {
      if (!this.stride.active) {
        this.transition(FADE);
        if (this.clip in GAITS) this.stride.phase = this.phase;
      }
      this.clip = this.stride.step(dt, speed, this.actions);
    } else if (motion.speed !== undefined) this.play('dinlenme');
    this.mix(dt);
    if (this.change < 1) { this.change = Math.min(1, this.change + dt / CHANGE); this.paint(); }
    this.pose(dt, speed, finite(motion.turn));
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

  private pose(dt: number, speed: number, turn: number): void {
    if (this.stride.aligned) {
      this.life.restore();
      for (const leg of this.legs) leg.restore();
    }
    this.overlay = T.MathUtils.lerp(this.previousOverlay, Number(this.stride.active), this.blend);
    this.stride.aligned = this.overlay > 0;
    this.mixer.update(dt);
    const goal = T.MathUtils.clamp(turn * (LEAN + speed * LEAN_SPEED), -LEAN_MOST, LEAN_MOST);
    this.lean += (goal - this.lean) * (1 - Math.exp(-dt * LEAN_RATE));
    this.body.rotation.z = this.lean;
    this.body.position.y = 0;
    if (this.stride.aligned) {
      this.body.position.y = this.life.pose(dt, speed, turn, this.stride, this.overlay);
      for (const leg of this.legs) leg.plant(this.object, this.stride, this.overlay);
    } else this.life.reset();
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
