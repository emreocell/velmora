/** Silahların küçük resimleri: gerçek kademe modelleri çantanın ışığında bir kez çizilir, sonra tuvalde durur. */
import { Group, HalfFloatType, OrthographicCamera, Scene, type Texture, WebGLRenderTarget } from 'three';
import type { GameContext, Weapon } from '../../contracts';
import { Arsenal } from '../../player/hero/arsenal';
import { ARMS_DIR } from '../../player/hero';
import { Pass } from '../../render/fullscreen';
import type { GearTier } from '../../story/rewards';
import { TONE } from './paint';
import type { Rig } from './rig';

export const THUMB = { w: 232, h: 600 };
/** Kadraja giren boyun ortası ve yarısı (m), en iyi yüzü ve yatıklığı. */
const POSE: Record<Weapon, { middle: number; half: number; turn: number; lean: number }> = {
  sword: { middle: 0.375, half: 0.59, turn: 0.35, lean: -0.3 }, staff: { middle: -0.13, half: 0.96, turn: 0.3, lean: -0.1 }, bow: { middle: 0.02, half: 0.76, turn: Math.PI / 2 + 0.12, lean: -0.05 },
};
/** Süzülen parçaların yakalandığı an, sn. */
const MOMENT = 1.3, DEPTH = 6;

export class Thumbs {
  private readonly made = new Map<string, Promise<HTMLCanvasElement>>();
  private readonly arsenal: Arsenal;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly target = new WebGLRenderTarget(THUMB.w, THUMB.h, { type: HalfFloatType, samples: 4 });
  private readonly flat = new WebGLRenderTarget(THUMB.w, THUMB.h);
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, DEPTH * 2);
  private readonly finish = new Pass('küçük resim', { uSource: { value: null as Texture | null } }, `uniform sampler2D uSource;\n${TONE}\nvoid main(){ outColor = toned(texture(uSource, vec2(vUv.x, 1. - vUv.y))); }`);

  constructor(private readonly ctx: GameContext, private readonly rig: Rig) { this.arsenal = new Arsenal(ctx, ARMS_DIR); this.camera.position.z = DEPTH; }

  /** Resimler sırayla çizilir; hepsi aynı karede üst üste binmez. */
  get(w: Weapon, tier: GearTier): Promise<HTMLCanvasElement> {
    const key = `${w}${tier}`; let picture = this.made.get(key);
    if (!picture) {
      const next = this.queue.then(() => this.draw(w, tier));
      this.queue = next.catch(() => this.made.delete(key));
      this.made.set(key, picture = next);
    }
    return picture;
  }
  dispose(): void { this.arsenal.dispose(); this.target.dispose(); this.flat.dispose(); this.finish.dispose(); }

  private async draw(w: Weapon, tier: GearTier): Promise<HTMLCanvasElement> {
    const relic = await this.arsenal.get(w, tier), room = new Scene(), holder = new Group(), { middle, half, turn, lean } = POSE[w];
    holder.add(relic.root); holder.rotation.set(0.06, turn, 0); room.rotation.z = lean; relic.root.position.y = -middle; room.add(holder);
    relic.reset(); relic.update(1 / 60, MOMENT, 0);
    await new Promise(requestAnimationFrame);
    const picture = this.shoot(room, 0, half, false);
    // Model bir daha gerekmez; kahraman kendi kopyasını taşır.
    relic.dispose();
    return picture;
  }
  /** Sahnenin `middle` yüksekliğini ortalayan, `half` yarı boylu resmi. */
  shoot(room: Scene, middle: number, half: number, shaded: boolean): HTMLCanvasElement {
    const { camera, ctx: { renderer } } = this, wide = (half * THUMB.w) / THUMB.h;
    camera.left = -wide; camera.right = wide; camera.top = half; camera.bottom = -half; camera.position.y = middle; camera.updateProjectionMatrix();
    this.rig.draw(renderer, room, camera, this.target, MOMENT, shaded);
    this.finish.uniforms.uSource.value = this.target.texture; this.finish.draw(renderer, this.flat);
    const picture = document.createElement('canvas'), pixels = new Uint8ClampedArray(THUMB.w * THUMB.h * 4);
    renderer.readRenderTargetPixels(this.flat, 0, 0, THUMB.w, THUMB.h, pixels); renderer.setRenderTarget(null);
    picture.width = THUMB.w; picture.height = THUMB.h;
    picture.getContext('2d')!.putImageData(new ImageData(pixels, THUMB.w, THUMB.h), 0, 0);
    return picture;
  }
}
