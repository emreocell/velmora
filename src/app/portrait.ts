/** Final afişinin fotoğrafı. Kahraman kendi giysisi ve silahıyla hep aynı buğday tepesine, hep aynı güzel saate konur; resim çekilince oyun olduğu gibi geri gelir. Hepsi perde arkasında, bir kez. */
import { type Color, type PerspectiveCamera, type Quaternion, type Texture, Vector2, Vector3, type WebGLRenderer } from 'three';
import type { Weapon } from '../contracts';
import type { Game } from '../core/game';
import { AnimMachine } from '../player/anim';
import type { BodyView } from '../player/figure';
import type { HeroFigure } from '../player/hero/body';
import { Pass } from '../render/fullscreen';
import { paintUniforms as U } from '../render/uniforms';
import { POSTER_H, POSTER_W, type Portrait } from '../ui/poster';
import type { Lens } from './lens';
import type { Stage } from './stage';
import type { World } from './world';

/** Tepe, saat ve bulutların o anki dizilişi; güneş kahramanın karşısındadır. */
const SPOT = { x: 232, z: 453, hour: 17.5, clouds: 0 };
/** Kahramana göre kamera: yönü, uzaklığı, yüksekliği (m), görüş açısı (derece), yukarı ve yana bakışı (rad). Daha alçakta başaklar önü kapatır. */
const EYE = { turn: 1, away: 3.4, up: 1.2, fov: 54, pitch: 0.22, pan: 0.02 };
/** Kahramanın kameraya göre dönüşü (rad): pelerini görünür, güneşe bakar. */
const FACING = -0.6;
const BREEZE = new Vector3(4.6, 0, 2), CALM = { mode: 'ground', flatSpeed: 0, vy: 0, dashing: false, rolling: false } as const;
/** Yayın nişan noktası okun ucundan bu kadar öndedir, m. */
const ARROW = 0.38;
/** Arkadaki bulutlar erimesin diye mercek kısılır. */
const OPEN = 0.5;
/** Pelerin ve kol bu kadar oturur; bir karede en çok bu kadar adım işlenir. */
const SETTLE = 2.2, TICK = 1 / 60, TICKS = 8;
/** Ekin bir karede en çok bu kadar kez ve bu kadar süre doldurulur (ms). */
const FILLS = 8, FILL_MS = 40;
/** Ekin dolmasa da bu süreden sonra çekilir, sn. */
const PATIENCE = 4, /** Ölçülen kare aralığı duraklama sayılsın diye en az bu kadar beklenir, sn. */ LEAST = 0.3;

/** Hiçbir şeyin çizilmediği derinlik gökyüzüdür. */
const SKY = /* glsl */`
uniform sampler2D uDepth;
void main(){
  vec2 t = 1. / vec2(textureSize(uDepth, 0)); float s = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += step(.99999, texture(uDepth, vUv + vec2(i, j) * t).r);
  outColor = vec4(vec3(s / 9.), 1.);
}`;

const size = new Vector2(), tip = new Vector3();
const copy = (from: HTMLCanvasElement): HTMLCanvasElement => {
  const to = document.createElement('canvas');
  to.width = POSTER_W; to.height = POSTER_H; to.getContext('2d')!.drawImage(from, 0, 0);
  return to;
};

/** Çekimden önceki oyun. */
interface Before { weapon: Weapon; position: Vector3; turn: Quaternion; fov: number; focus: Vector3; hour: number; darken: number; gather: number; flash: number; rain: number; tint: Color; clouds: number; wet: number; lens: number; seen: boolean; ring: boolean; fume: boolean; play: BodyView; done(picture: Portrait | null): void }

export class PortraitStudio {
  private before: Before | null = null;
  private age = 0; private ticks = 0;
  private mask: Pass<{ uDepth: { value: Texture | null } }> | null = null;
  private readonly view: BodyView = {
    anim: new AnimMachine(), position: new Vector3(SPOT.x, 0, SPOT.z), velocity: new Vector3(), wind: BREEZE.clone(), yaw: EYE.turn + FACING, pitch: 0, roll: 0, speed: 0, time: 0, tumble: 0, spin: 0, spinSide: 1,
    ground: (x, z) => this.game.ctx.terrain.heightAt(x, z), gaze: { yaw: EYE.turn + FACING, pitch: 0.15 }, glow: 1, aside: true,
  };

  constructor(private readonly game: Pick<Game, 'ctx' | 'air' | 'focus' | 'marks'>, private readonly hero: HeroFigure, private readonly world: Pick<World, 'snap' | 'grown'>, private readonly stage: Pick<Stage, 'update' | 'late' | 'painter'>, private readonly lens: Lens) {}

  /** Kahraman ve kamera tepede; oyun onları sürmez. */ get holds(): boolean { return this.before !== null; }

  /** `play` oyundaki duruşudur. `done` bir kez, oyun geri geldikten sonra çağrılır; resim çekilemediyse null alır. */
  begin(weapon: Weapon, play: BodyView, done: (picture: Portrait | null) => void): void {
    if (this.before) return;
    const { hero, view, game: { ctx, air, focus } } = this, camera = ctx.camera as PerspectiveCamera, { crown } = hero.hero.weapons;
    this.before = {
      weapon, position: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, focus: focus.clone(), hour: air.hour, darken: air.darken, gather: air.gather.amount, flash: air.flash, rain: air.rain, tint: air.tint.clone(),
      clouds: U.uWind.value.w, wet: U.uWet.value, lens: this.lens.focus, seen: hero.object.visible, ring: crown.float.visible, fume: crown.fume.mesh.visible, play, done,
    };
    this.age = this.ticks = 0;
    this.guard(() => {
      view.anim.reset(); view.time = 0; view.position.y = ctx.terrain.heightAt(SPOT.x, SPOT.z);
      hero.fade(0); hero.show(true); hero.settle(view); hero.present(weapon); hero.object.visible = true;
      // Asanın ayrılan başı, asa seçili değilken yanda süzülür; resimde anlaşılmaz.
      crown.fume.mesh.visible = false; if (weapon !== 'staff') crown.float.visible = false;
      this.aim(); this.world.snap(); this.stage.painter.reset();
    });
  }

  /** Bekleme sürerken her karede. Ekin dolunca resmi çeker ve oyunu geri verir. */
  update(dt: number): void {
    if (!this.before) return;
    this.age += dt;
    this.guard(() => {
      const { hero, view, ticks } = this, until = Math.min(SETTLE / TICK, ticks + TICKS);
      for (; this.ticks < until; this.ticks++) { view.time += TICK; view.anim.update(TICK, CALM); hero.update(TICK, view); }
      this.aim();
      // Perde kapalıyken karenin akıcılığı önemsizdir: ekin arka arkaya dolar.
      const start = performance.now();
      for (let i = 0; i < FILLS; i++) { this.late(i || !ticks ? 0 : TICK); if (this.world.grown || performance.now() - start > FILL_MS) break; }
      const ready = this.ticks >= SETTLE / TICK && this.age >= LEAST && this.world.grown;
      if (ready || this.age > PATIENCE) this.finish(this.shoot());
    });
  }
  dispose(): void { this.mask?.dispose(); }

  /** Bir adım bozulsa da oyun geri gelir ve afiş açılır. */
  private guard(work: () => void): void { try { work(); } catch (error) { console.error(error); this.finish(null); } }

  /** Kamera, hava ve saat. Pencere boyu bu arada değişebilir; her karede yeniden kurulur. */
  private aim(): void {
    const { game: { ctx, air, focus }, view: { position: at } } = this, camera = ctx.camera as PerspectiveCamera;
    camera.position.set(at.x + Math.sin(EYE.turn) * EYE.away, at.y + EYE.up, at.z + Math.cos(EYE.turn) * EYE.away);
    camera.rotation.set(EYE.pitch, EYE.turn + EYE.pan, 0, 'YXZ');
    camera.fov = EYE.fov; camera.aspect = POSTER_W / POSTER_H; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    focus.copy(at);
    air.hour = SPOT.hour; air.darken = air.gather.amount = air.flash = air.rain = 0; air.tint.setRGB(1, 1, 1);
  }
  private late(dt: number): void { this.stage.update(dt, this.view.time); this.stage.late(); U.uWind.value.w = SPOT.clouds; }

  /** Tuval yalnız bu görev boyunca afişin boyundadır; tarayıcı arayı göstermez. */
  private shoot(): Portrait {
    const { game: { ctx, marks }, stage: { painter }, lens, hero, view: { position: at, yaw } } = this, renderer: WebGLRenderer = ctx.renderer, camera = ctx.camera as PerspectiveCamera, { pace } = painter;
    const ratio = renderer.getPixelRatio(), { cap, scale } = pace, { x, y } = renderer.getSize(size);
    try {
      renderer.setDrawingBufferSize(POSTER_W, POSTER_H, 1);
      this.late(0); marks.flush(renderer, at.x, at.z);
      pace.cap = 0; pace.scale = 1; painter.render();
      lens.focus = 0.5; lens.open = OPEN; lens.follow(camera, at, Infinity); lens.draw(renderer, camera, painter.depth);
      const picture = copy(renderer.domElement);
      this.mask ??= new Pass('afis-gok', { uDepth: { value: null as Texture | null } }, SKY);
      this.mask.uniforms.uDepth.value = painter.depth; this.mask.draw(renderer, null);
      const sky = copy(renderer.domElement);
      hero.tip(tip);
      if (this.before?.weapon === 'bow') { tip.x += Math.sin(yaw) * ARROW; tip.z += Math.cos(yaw) * ARROW; }
      tip.project(camera);
      return { picture, sky, tip: { x: tip.x / 2 + 0.5, y: 0.5 - tip.y / 2 } };
    } finally {
      Object.assign(pace, { cap, scale }); lens.open = 1;
      renderer.setRenderTarget(null); renderer.setDrawingBufferSize(x, y, ratio);
    }
  }

  private finish(picture: Portrait | null): void {
    const { before, hero, game: { ctx, air, focus } } = this, camera = ctx.camera as PerspectiveCamera, { crown } = hero.hero.weapons;
    if (!before) return;
    this.before = null;
    const { x, y } = ctx.renderer.getSize(size);
    camera.position.copy(before.position); camera.quaternion.copy(before.turn);
    camera.fov = before.fov; camera.aspect = x / y; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    focus.copy(before.focus); this.lens.focus = before.lens;
    air.hour = before.hour; air.darken = before.darken; air.gather.amount = before.gather; air.flash = before.flash; air.rain = before.rain; air.tint.copy(before.tint);
    try {
      hero.present(null); hero.show(false); hero.settle(before.play);
      hero.object.visible = before.seen; crown.float.visible = before.ring; crown.fume.mesh.visible = before.fume;
      this.stage.painter.reset(); this.world.snap();
      U.uWind.value.w = before.clouds; U.uWet.value = before.wet;
    } catch (error) { console.error(error); }
    before.done(picture);
  }
}
