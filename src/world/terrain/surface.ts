/** Yükseklikten ekran kartında türetilen iki doku: yüzey (normal, kıvrım, yükseklik) ve güneş gölgesi. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { CELL, CELLS, EXTENT, type HeightField } from './field';

const VERTEX = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
/** Güneş bu kadar dönmeden gölge yeniden hesaplanmaz (radyan). */
const SUN_STEP = 0.006;

export function makeHeightTexture(field: HeightField): THREE.DataTexture {
  const t = new THREE.DataTexture(field.heights as Float32Array<ArrayBuffer>, field.n, field.n, THREE.RedFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

const target = (n: number, format: THREE.PixelFormat, mips: boolean): THREE.WebGLRenderTarget =>
  new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, format, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, anisotropy: mips ? 4 : 1 });

export class SurfaceMaps {
  /** RG normal xz, B kıvrım (artı: sırt), A yükseklik */
  surface: THREE.WebGLRenderTarget;
  /** R gölge tavanı, G gölgeyi atan yere uzaklık */
  readonly sun: THREE.WebGLRenderTarget;
  private readonly castScene = new THREE.Scene();
  private readonly castTarget: THREE.WebGLRenderTarget;
  private readonly castCamera = new THREE.Camera();
  /** Yukarıdan bakıp en yüksek noktayı yazar. */
  private readonly castMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY); }',
    vertexShader: /* glsl */ `varying float vY; void main() { vec4 w = vec4(position, 1.);
      #ifdef USE_INSTANCING
      w = instanceMatrix * w;
      #endif
      w = modelMatrix * w; vY = w.y; gl_Position = vec4(w.xz / ${(EXTENT / 2).toFixed(1)}, .5 - w.y / 1200., 1.); }`,
  });
  private readonly surfaceQuad: FullScreenQuad;
  private readonly sunQuad: FullScreenQuad;
  private readonly lastSun = new THREE.Vector3();

  constructor(private readonly renderer: THREE.WebGLRenderer, readonly heights: THREE.DataTexture, low: boolean) {
    this.surface = target(low ? 1025 : CELLS + 1, THREE.RGBAFormat, true); this.sun = target(low ? 512 : 1024, THREE.RGFormat, false);
    this.castTarget = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RedFormat });
    this.surfaceQuad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERTEX, uniforms: { uHeights: { value: heights }, uStep: { value: low ? 2 : 1 } }, fragmentShader: /* glsl */ `
      uniform highp sampler2D uHeights; uniform int uStep;
      float h(ivec2 c) { return texelFetch(uHeights, clamp(c, ivec2(0), ivec2(${CELLS})), 0).r; }
      void main() {
        ivec2 c = ivec2(gl_FragCoord.xy) * uStep, x = ivec2(uStep, 0), y = ivec2(0, uStep); float m = h(c);
        vec3 n = normalize(vec3(h(c - x) - h(c + x), 2. * ${CELL.toFixed(2)} * float(uStep), h(c - y) - h(c + y)));
        float bend = (4. * m - h(c - x * 3) - h(c + x * 3) - h(c - y * 3) - h(c + y * 3)) / (12. * float(uStep));
        gl_FragColor = vec4(n.x, n.z, bend, m);
      }` }));
    this.sunQuad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERTEX, uniforms: { uSurface: { value: this.surface.texture }, uCast: { value: this.castTarget.texture }, uDir: { value: new THREE.Vector3() } }, fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D uSurface, uCast; uniform vec3 uDir;
      void main() {
        vec2 way = normalize(uDir.xz); float rise = uDir.y / length(uDir.xz), top = -99., far = 0., t = 5.;
        for (int i = 0; i < 84; i++) {
          vec2 q = vUv + way * t / ${EXTENT.toFixed(1)}; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1.) break;
          float h = max(textureLod(uSurface, q, log2(1. + t * .012)).a, texture2D(uCast, vec2(q.x, q.y)).r) - t * rise; if (h > top) { top = h; far = t; }
          t += 3. + t * .045;
        }
        gl_FragColor = vec4(top, far, 0., 0.);
      }` }));
    this.castScene.overrideMaterial = this.castMaterial;
    this.draw(this.surfaceQuad, this.surface);
  }

  private draw(quad: FullScreenQuad, to: THREE.WebGLRenderTarget): void {
    const before = this.renderer.getRenderTarget(); this.renderer.setRenderTarget(to); quad.render(this.renderer); this.renderer.setRenderTarget(before);
  }

  /** Ayrı kaya kütleleri de gölge atsın. */
  cast(meshes: readonly THREE.Mesh[]): void {
    for (const m of meshes) this.castScene.add(m.clone());
    const before = this.renderer.getRenderTarget(), color = this.renderer.getClearColor(new THREE.Color()), alpha = this.renderer.getClearAlpha();
    this.renderer.setRenderTarget(this.castTarget); this.renderer.setClearColor(0x000000, 0); this.renderer.clear(); this.renderer.render(this.castScene, this.castCamera); this.renderer.setRenderTarget(before); this.renderer.setClearColor(color, alpha);
    this.castScene.clear(); this.lastSun.set(0, 0, 0);
  }

  update(sun: THREE.Vector3): void {
    if (this.lastSun.distanceTo(sun) < SUN_STEP) return;
    this.lastSun.copy(sun); (this.sunQuad.material as THREE.ShaderMaterial).uniforms.uDir!.value.copy(sun); this.draw(this.sunQuad, this.sun);
  }

  dispose(): void {
    for (const t of [this.surface, this.sun, this.castTarget]) t.dispose();
    for (const q of [this.surfaceQuad, this.sunQuad]) { (q.material as THREE.Material).dispose(); q.dispose(); }
    this.castMaterial.dispose(); this.heights.dispose();
  }
}
