/** Kameranın vuruştan yediği itme. Sarsıntı titretir, bu bir yöne iter ve geri bırakır. Ayar kapalıysa ikisi de susar. */
import * as THREE from 'three';
import type { CameraFx, GameContext } from '../contracts';

/** İleri vuruşta görüntü bu payda aşağı dalar */
const DIP = 0.4;
/** Yay, `seconds` sonunda yüzde birin altına iner */
const SETTLE = 6.6;
/** Üst üste itmeler kadrajı bundan çok kaçırmaz, ekran boyunun payı */
const MOST = 0.035;
const FAINT = 1e-5;
const side = new THREE.Vector3();
const top = new THREE.Vector3();
const ahead = new THREE.Vector3();

export class Feel implements CameraFx {
  private readonly at = new THREE.Vector2();
  private readonly speed = new THREE.Vector2();
  private rate = 1;
  private readonly view = { enabled: false, fullWidth: 1, fullHeight: 1, offsetX: 0, offsetY: 0, width: 1, height: 1 };

  constructor(private readonly fx: CameraFx, private readonly camera: THREE.PerspectiveCamera) {}

  /** Ayarlardaki sarsıntı, 0..1; çekirdeğin kamerası bunu taşır. */
  private get strength(): number { return (this.fx as { intensity?: number }).intensity ?? 1; }
  shake(amount: number, seconds: number): void { this.fx.shake(amount, seconds); }
  slowmo(scale: number, seconds: number): void { this.fx.slowmo(scale, seconds); }
  desaturate(amount: number, seconds: number): void { this.fx.desaturate(amount, seconds); }
  punch(fovDelta: number, seconds: number): void { if (this.strength > 0) this.fx.punch(fovDelta * this.strength, seconds); }

  /** Dünyadaki `dir` yönüne iter; `amount` ekran boyunun payıdır. */
  kick(dir: THREE.Vector3, amount: number, seconds: number): void {
    if (this.strength <= 0) return;
    this.camera.matrixWorld.extractBasis(side, top, ahead); this.rate = SETTLE / seconds;
    const blow = amount * this.strength * this.rate * Math.E;
    this.speed.x += dir.dot(side) * blow; this.speed.y += (dir.dot(top) + dir.dot(ahead) * DIP) * blow;
  }
  /** Yaylı dönüş; izdüşümü kameranın kendisi yeniler. */
  update(dt: number): void {
    const { at, speed, view, rate } = this, fade = Math.exp(-rate * dt); if (this.strength <= 0) { at.set(0, 0); speed.set(0, 0); }
    for (const k of ['x', 'y'] as const) { const pull = (speed[k] + rate * at[k]) * dt, was = at[k]; at[k] = THREE.MathUtils.clamp((was + pull) * fade, -MOST, MOST); speed[k] = (speed[k] - rate * pull) * fade; }
    view.enabled = Math.abs(at.x) + Math.abs(at.y) > FAINT; view.offsetX = at.x; view.offsetY = -at.y; if (this.camera.view !== view) this.camera.view = view;
  }
  reset(): void { this.at.set(0, 0); this.speed.set(0, 0); this.view.enabled = false; }
}

const known = new WeakMap<CameraFx, Feel>();
export const feelOf = (ctx: GameContext): Feel => {
  if (ctx.cameraFx instanceof Feel) return ctx.cameraFx;
  let feel = known.get(ctx.cameraFx); if (!feel) known.set(ctx.cameraFx, feel = new Feel(ctx.cameraFx, ctx.camera as THREE.PerspectiveCamera)); return feel;
};
/** Aynı dünya, ayara uyan kamerayla: büyülerin hepsi bununla kurulur. */
export const softened = (ctx: GameContext): GameContext => Object.create(ctx, { cameraFx: { value: feelOf(ctx) } }) as GameContext;
