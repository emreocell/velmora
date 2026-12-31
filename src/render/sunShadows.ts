/** Güneşin üç kademeli gölgesi. Uzak kademeler seyrek yenilenir. */
import { type Color, DepthFormat, DepthTexture, DirectionalLight, LessEqualCompare, LinearFilter, Matrix4, type OrthographicCamera, PerspectiveCamera, RedFormat, type Scene, UnsignedIntType, Vector3, WebGLRenderTarget } from 'three';
import type { Quality } from '../contracts';
import { shadowCards } from './shadowCards';
import { CASCADES, paintUniforms } from './uniforms';

const FAR: Record<Quality, readonly [number, number, number]> = { low: [16, 50, 130], mid: [18, 60, 180], high: [20, 70, 240], ultra: [24, 95, 460] };
const SIZE: Record<Quality, readonly [number, number, number]> = { low: [1024, 512, 512], mid: [1536, 1024, 1024], high: [2048, 2048, 1024], ultra: [4096, 4096, 4096] };
/** Kaç karede bir çizilir. */
const EVERY = [1, 2, 4] as const;
/** Orta ve uzak kademelerin işi ayrı karelerde. Kesmede üçü de hemen yenilenir. */
const PHASE = [0, 0, 3] as const;
/** Işık kamerasının merkezden uzaklığı; bu kadar yukarıdaki ağaç da gölge düşürür. */
const REACH = 260;
const UP = new Vector3(0, 1, 0), ORIGIN = new Vector3();
const forward = new Vector3(), center = new Vector3(), right = new Vector3(), up = new Vector3(), basis = new Matrix4();

const shadowTarget = (size: number): WebGLRenderTarget => {
  // Yalnız derinliği okuyoruz. Renk ekinin üç kanalını ayırma.
  const t = new WebGLRenderTarget(size, size, { format: RedFormat }), d = new DepthTexture(size, size, UnsignedIntType);
  d.format = DepthFormat; d.compareFunction = LessEqualCompare; d.minFilter = d.magFilter = LinearFilter;
  t.depthTexture = d;
  return t;
};

export class SunShadows {
  readonly lights = Array.from({ length: CASCADES }, () => new DirectionalLight('#ffffff', 0));
  private readonly radius = [1, 1, 1];
  private frame = 0;
  private releaseCards?: () => void;
  private readonly detached = (): void => { this.releaseCards = undefined; };
  private quality: Quality;

  constructor(private readonly scene: Scene, quality: Quality) {
    this.quality = quality;
    for (const [i, l] of this.lights.entries()) {
      l.shadow.camera.name = `gölge ${i}`; l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.bias = -0.0004;
      scene.add(l, l.target);
    }
    this.setQuality(quality);
  }

  setQuality(q: Quality): void {
    this.quality = q; this.frame = 0;
    this.lights.forEach((l, i) => {
      l.shadow.map?.depthTexture?.dispose(); l.shadow.map?.dispose();
      l.shadow.mapSize.setScalar(SIZE[q][i]!);
      l.shadow.map = shadowTarget(SIZE[q][i]!);
      paintUniforms.uCsm.value[i] = l.shadow.map.depthTexture!;
      paintUniforms.uCsmMatrix.value[i] = l.shadow.matrix;
    });
    paintUniforms.uCsmFar.value.fromArray(FAR[q]);
  }

  /** Sonraki çizimde bütün kademeler yenilenir. */
  refresh(): void { this.frame = 0; }

  /** Işığın rengi yalnız çevrilmemiş standart malzemeler içindir; boyalı malzeme uSunColor okur. */
  update(camera: PerspectiveCamera, dir: Vector3, color: Color, power: number): void {
    if (!this.frame) this.releaseCards ??= shadowCards(this.scene, this.lights, this.detached);
    const far = FAR[this.quality], tan = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, diag = tan * Math.hypot(1, camera.aspect);
    this.lights[0]!.color.copy(color); this.lights[0]!.intensity = power;
    camera.getWorldDirection(forward);
    basis.lookAt(dir, ORIGIN, UP).extractBasis(right, up, center);
    this.lights.forEach((l, i) => {
      if (this.frame && this.frame % EVERY[i]! !== PHASE[i]) return;
      const near = i ? far[i - 1]! * 0.8 : 0, end = far[i]!;
      // Görüş diliminin çevrel küresi: kamera dönünce boyu değişmez, gölge kenarı titremez.
      const mid = Math.min(end, ((near + end) / 2) * (1 + diag * diag)), radius = Math.ceil(Math.hypot(end - mid, end * diag));
      const cam: OrthographicCamera = l.shadow.camera, texel = (2 * radius) / l.shadow.mapSize.x;
      if (this.radius[i] !== radius) {
        this.radius[i] = radius;
        cam.left = cam.bottom = -radius; cam.right = cam.top = radius; cam.near = 1; cam.far = REACH + radius * 2;
        cam.updateProjectionMatrix();
        paintUniforms.uCsmTexel.value.setComponent(i, texel);
        paintUniforms.uCsmUv.value.setComponent(i, 1 / (2 * radius));
      }
      center.copy(camera.position).addScaledVector(forward, mid);
      const x = center.dot(right), y = center.dot(up);
      center.addScaledVector(right, Math.round(x / texel) * texel - x).addScaledVector(up, Math.round(y / texel) * texel - y);
      l.target.position.copy(center);
      l.position.copy(center).addScaledVector(dir, REACH);
      l.shadow.needsUpdate = true;
    });
    this.frame++;
  }

  dispose(): void {
    this.releaseCards?.();
    for (const l of this.lights) { this.scene.remove(l, l.target); l.shadow.map?.depthTexture?.dispose(); l.dispose(); }
  }
}
