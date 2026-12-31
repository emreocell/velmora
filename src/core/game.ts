import * as THREE from 'three';
import type { GameContext, Lang, Quality, Terrain } from '../contracts';
import { ActionState } from './actions';
import { Assets } from './assets';
import { AirState } from './atmosphere';
import { silentAudio } from './audio';
import { ScreenFx } from './cameraFx';
import { CombatField } from './combat';
import { createEvents } from './events';
import { FixedClock, MAX_FRAME, STEP } from './loop';
import { GpuMarks } from './marks';
import { STILL, type Nature } from './nature';
import { createRng } from './rng';
import { browserStorage, createSave, type Save } from './save';
import { Solids } from './solids';
import { Systems } from './systems';
import { HillTerrain } from './terrain';

export interface GameOptions {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  seed?: number; quality?: Quality; lang?: Lang; save?: Save;
  /** Hazır zemin; verilmezse yer tutucu tepeler hesaplanır. */ terrain?: Terrain;
}
type Swappable = 'terrain' | 'atmosphere' | 'audio' | 'quality' | 'lang';

/** Gerçek `GameContext` ve kare akışı. Ekranı bilmez: ne zaman ilerleyeceğini `frame` çağıran söyler. */
export class Game {
  readonly ctx: GameContext;
  readonly input = new ActionState();
  readonly solids = new Solids();
  readonly fx = new ScreenFx();
  readonly clock = new FixedClock();
  readonly combat = new CombatField();
  readonly marks = new GpuMarks();
  readonly air = new AirState();
  readonly systems: Systems;
  readonly save: Save;
  /** Akım ve bulut; dünyayı kuran verir. */ nature: Nature = STILL;
  /** Bir yerin çevresinde görüşü kesen yapılar; dünyayı kuran verir. */ walls: ((centre: THREE.Vector3, reach: number) => { open(from: THREE.Vector3, to: THREE.Vector3): boolean }) | null = null;
  /** Aynı yapılar, karelere bölünerek toplanır; dövüş kamerası sorar. */ scan: ((centre: THREE.Vector3, reach: number) => Iterator<void, { narrow(centre: THREE.Vector3, reach: number): void; reach(from: THREE.Vector3, dir: THREE.Vector3, max: number, wide?: number): number }, void>) | null = null;
  /** Fotoğrafta dünya durur, kamera ve ekran yaşar. */ frozen = false;
  /** Çizimi `render/` devralabilir. */
  draw: () => void;
  /** Ayrıntı katmanlarının izlediği nokta; oyuncu günceller. */
  readonly focus = new THREE.Vector3();
  private readonly assets: Assets;

  constructor(o: GameOptions) {
    const { renderer, scene, camera } = o;
    this.assets = new Assets(renderer, o.quality === 'low', o.quality);
    this.save = o.save ?? createSave(browserStorage());
    const seed = o.seed ?? 1;
    this.ctx = {
      scene, camera, renderer, quality: o.quality ?? 'high', lang: o.lang ?? 'tr', rng: createRng(seed), events: createEvents(),
      terrain: o.terrain ?? new HillTerrain(seed), marks: this.marks, atmosphere: this.air, cameraFx: this.fx, combat: this.combat, audio: silentAudio, solids: this.solids,
      loadModel: this.assets.loadModel, loadTexture: this.assets.loadTexture,
    };
    this.systems = new Systems(this.ctx);
    this.draw = () => renderer.render(scene, camera);
  }

  /** Yer tutucu uygulamayı gerçeğiyle değiştirir. Sistemler bu alanları saklamaz, her kullanımda `ctx`ten okur. */
  provide<K extends Swappable>(key: K, value: GameContext[K]): void {
    (this.ctx as { -readonly [P in Swappable]: GameContext[P] })[key] = value;
    if (key === 'quality') { this.assets.setQuality(this.ctx.quality); this.systems.setQuality(this.ctx.quality); }
  }

  /** Bir kare: girdi, sabit dünya adımları, kare güncellemesi, kamera. */
  advance(realDt: number): void {
    const real = Math.min(realDt, MAX_FRAME);
    this.fx.tick(real);
    const dt = this.frozen ? 0 : real * this.fx.timeScale;
    this.systems.early(real);
    this.clock.advance(dt, (step, time) => { this.systems.fixed(step, time); this.combat.refresh(); });
    this.air.tick(dt);
    this.systems.update(dt, this.clock.time + (this.clock.alpha - 1) * STEP);
    this.systems.late(real);
    this.input.endFrame();
  }

  /** Dünya saatini ve geçici etkileri başa alır; aynı girdi yeniden aynı kareleri verir. */
  rewind(): void {
    this.clock.reset();
    this.fx.reset();
    this.air.calm();
    this.input.endFrame();
  }

  render(): void {
    this.marks.flush(this.ctx.renderer, this.focus.x, this.focus.z);
    this.draw();
  }

  dispose(): void { this.systems.dispose(); this.marks.dispose(); this.assets.dispose(); }
}
