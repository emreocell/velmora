/** Çantanın kendi ışığı: çizim süresince boyalı malzemelerin ortak değerleri takas edilir, sonra dünyanınkiler geri gelir. */
import { AdditiveBlending, Color, CustomBlending, DepthFormat, DepthTexture, DoubleSide, LessEqualCompare, LinearFilter, Matrix4, Mesh, MeshBasicMaterial, OneFactor, OrthographicCamera, SrcAlphaFactor, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget, ZeroFactor, type Camera, type Material, type Object3D, type Scene, type WebGLRenderer } from 'three';
import { paintUniforms as U, type PaintUniforms } from '../../render/uniforms';

const MAP = 1024, /** Gölge kutusunun yarı boyu ve ışığın uzaklığı, m. */ REACH = 1.5, AWAY = 6;
const MIDDLE = new Vector3(0, 0.95, 0), CLEAR = 1e5;
/** Işık solda, önde ve yukarıdadır; sıcak anahtar, mavimor dolgu. */
const TOWARD = new Vector3(-0.62, 0.62, 0.5).normalize();
const BIAS = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5 - 0.0012, 0, 0, 0, 1);

type Values = { [K in keyof PaintUniforms]?: PaintUniforms[K]['value'] };
const kept = new Color();
/** Işık toplayan malzeme renge aynı katkıyı yapar ama örtü yazmaz; yoksa saydam zeminde kara kare bırakır. */
function lucid(m: Material | Material[] | undefined): void {
  if (Array.isArray(m)) { m.forEach(lucid); return; }
  if (m?.blending !== AdditiveBlending) return;
  m.blending = CustomBlending; m.blendSrc = m.premultipliedAlpha ? OneFactor : SrcAlphaFactor; m.blendDst = OneFactor; m.blendSrcAlpha = ZeroFactor; m.blendDstAlpha = OneFactor;
}

export class Rig {
  private readonly shadow = new WebGLRenderTarget(MAP, MAP);
  private readonly sun = new OrthographicCamera(-REACH, REACH, REACH, -REACH, 1, AWAY * 2);
  private readonly solid = new MeshBasicMaterial({ colorWrite: false, side: DoubleSide });
  private readonly matrix = new Matrix4();
  private readonly far = new Vector3(100, 100, 100);
  private readonly hidden: Object3D[] = [];
  private readonly ours: Values;

  constructor() {
    const depth = new DepthTexture(MAP, MAP, UnsignedIntType);
    depth.format = DepthFormat; depth.compareFunction = LessEqualCompare; depth.minFilter = depth.magFilter = LinearFilter;
    this.shadow.depthTexture = depth;
    this.sun.position.copy(MIDDLE).addScaledVector(TOWARD, AWAY); this.sun.lookAt(MIDDLE); this.sun.updateMatrixWorld();
    this.matrix.copy(BIAS).multiply(this.sun.projectionMatrix).multiply(this.sun.matrixWorldInverse);
    const texel = (2 * REACH) / MAP, uv = 1 / (2 * REACH);
    this.ours = {
      uTime: 0, uSunDir: TOWARD.clone(), uSunDisc: TOWARD.clone(), uSunColor: new Color(3.1, 2.62, 1.92), uAmbientSky: new Color(0.42, 0.47, 0.74), uAmbientGround: new Color(0.36, 0.27, 0.26), uShadowTint: new Color('#3a3f74'),
      uFogShape: new Vector4(0, 0.016, 0, 0), uFogFar: new Vector3(CLEAR, CLEAR * 2, 0), uCloudTop: -CLEAR, uCloudShade: new Vector3(), uLandShadeAt: new Vector3(), uFlash: new Vector4(0.8, 0.75, 1, 0), uWet: 0,
      uCsm: [depth, depth, depth], uCsmMatrix: [this.matrix, this.matrix, this.matrix], uCsmFar: this.far, uCsmTexel: new Vector3(texel, texel, texel), uCsmUv: new Vector3(uv, uv, uv),
    };
  }

  /** `scene`i bu ışıkla, saydam zemine çizer. `shaded` kendi gölgesini de düşürür. */
  draw(renderer: WebGLRenderer, scene: Scene, camera: Camera, target: WebGLRenderTarget, time: number, shaded: boolean): void {
    const alpha = renderer.getClearAlpha(); renderer.getClearColor(kept);
    this.ours.uTime = time; this.far.setScalar(shaded ? 100 : 0);
    renderer.setClearColor(0, 0);
    if (shaded) this.cast(renderer, scene);
    this.swap();
    renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(null);
    this.swap();
    renderer.setClearColor(kept, alpha);
  }
  dispose(): void { this.shadow.depthTexture?.dispose(); this.shadow.dispose(); this.solid.dispose(); }

  private cast(renderer: WebGLRenderer, scene: Scene): void {
    const { hidden } = this;
    scene.traverseVisible((o) => { if (o instanceof Mesh && !o.castShadow) hidden.push(o); lucid((o as Mesh).material as Material | Material[] | undefined); });
    // Çizgi ve parlama gölge düşürmez; altındaki ağ varsa o da çizgidir.
    for (const o of hidden) o.visible = false;
    scene.overrideMaterial = this.solid;
    renderer.setRenderTarget(this.shadow); renderer.clear(); renderer.render(scene, this.sun);
    scene.overrideMaterial = null;
    for (const o of hidden) o.visible = true;
    hidden.length = 0;
  }
  private swap(): void {
    const { ours } = this;
    for (const key in ours) { const k = key as keyof PaintUniforms, slot = U[k] as { value: unknown }, theirs = slot.value; slot.value = ours[k]; (ours as Record<string, unknown>)[k] = theirs; }
  }
}
