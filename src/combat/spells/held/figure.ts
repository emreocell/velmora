/** Üst yeteneklerin tek parça dev şekli: kendi geometrisi, boyalı ateş ya da buz yüzeyi, doğuş ve ufalanma. */
import * as THREE from 'three';
import type { Air, Part } from '../../../fx/lanes';
import { CRACK, FIRE_RAMP, ICE_RAMP } from '../../../fx/arcane/leaf-paint';
import { NOISE2 } from '../../../fx/particles/glsl';

export interface FigureLook {
  paint: 'fire' | 'ice';
  /** Köşe hesabı: `p` ve `n` değiştirilebilir; `g` doğuş, `aRun` = boy, en, tohum, gecikme */ shape?: string;
  /** Yüzey: `t` (renk basamağı) ve `a` (örtü) yazar; `s`, `v`, `seed`, `near`, `n`, `vLocal` hazırdır */ skin: string;
  order: number;
  /** Kendi arkasını örten şekil derinlik yazar */ solid: boolean;
}

const vert = (shape: string): string => /* glsl */ `
attribute vec4 aRun; uniform float uTime, uGrow, uGone; varying vec4 vRun; varying vec3 vWorld, vNormal, vLocal;
${NOISE2}
void main() {
  vec3 p = position, n = normal; float g = clamp((uGrow - aRun.w) / max(1. - aRun.w, .05), 0., 1.); ${shape}
  vRun = aRun; vLocal = p; vec4 w = modelMatrix * vec4(p, 1.); vWorld = w.xyz; vNormal = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w;
}`;

/** Ufalanma tepeden ve lekelerden başlar; kenarı ışır. Göze giren parça söner. */
const frag = ({ paint, skin }: FigureLook): string => /* glsl */ `
uniform float uTime, uGrow, uGone, uFlash, uPower, uPhase; uniform vec3 uSun, uSky, uSunDir; varying vec4 vRun; varying vec3 vWorld, vNormal, vLocal;
${NOISE2}${CRACK}${paint === 'fire' ? FIRE_RAMP : ICE_RAMP}
void main() {
  float s = vRun.x, v = vRun.y, seed = vRun.z, t = .5, a = 1.; vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld); if (dot(n, eye) < 0.) n = -n; float near = dot(n, eye), rim = pow(1. - near, 3.);
  ${skin}
  if (uGone > .001) { float hole = noise2(vWorld.xy * .9 + seed) * .5 + noise2(vWorld.zy * 2.3 + seed * 3.) * .3 + noise2(vWorld.xz * 6.) * .2, eaten = uGone * 1.25 - hole; if (eaten > .1) discard; t += smoothstep(-.09, .08, eaten) * .7; }
  float day = clamp(dot(uSky, vec3(.33)) * 1.2, .5, 1.), glint = pow(max(dot(reflect(-eye, n), uSunDir), 0.), 22.), through = pow(max(dot(-eye, uSunDir), 0.), 2.);
  ${paint === 'fire'
    ? 'vec3 c = fireRamp(clamp(t + uFlash * .25, 0., 1.12));'
    : 'float lit = smoothstep(-.7, .8, dot(n, uSunDir)); vec3 c = iceRamp(clamp(t - .16 * (1. - lit), .02, 1.1)) * day * mix(vec3(.62, .58, .98), vec3(1.24, .96, .98), lit) + iceRamp(.95) * uFlash * (.12 + .6 * smoothstep(.45, .9, t)) + uSun * (glint * .5 + through * .14) * vec3(1.1, .74, .64);'}
  a *= uPower * smoothstep(1.2, 4., distance(vWorld, cameraPosition)); if (a < .01) discard; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

export class Figure implements Part {
  readonly object: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** 0..1 */ grow = 0; gone = 0; flash = 0; power = 1;
  /** Şeklin kendi evresi; anlamını yüzeyi (`uPhase`) verir */ phase = 0;

  constructor(geometry: THREE.BufferGeometry, look: FigureLook) {
    const num = (value = 0): THREE.IUniform => ({ value });
    this.object = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      vertexShader: vert(look.shape ?? ''), fragmentShader: frag(look), transparent: true, premultipliedAlpha: true, depthWrite: look.solid, side: THREE.DoubleSide,
      uniforms: { uTime: num(), uGrow: num(), uGone: num(), uFlash: num(), uPower: num(1), uPhase: num(), uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    }));
    this.object.frustumCulled = false; this.object.visible = false; this.object.renderOrder = look.order;
  }
  light(a: Air): void { const u = this.object.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void {
    const u = this.object.material.uniforms; u.uTime!.value += dt; u.uGrow!.value = this.grow; u.uGone!.value = this.gone; u.uFlash!.value = this.flash; u.uPower!.value = this.power; u.uPhase!.value = this.phase;
    this.object.visible = this.grow > 0.001 && this.gone < 0.995 && this.power > 0.005;
  }
  clear(): void { this.grow = this.gone = this.flash = this.phase = 0; this.power = 1; this.object.material.uniforms.uTime!.value = 0; this.object.visible = false; this.object.position.set(0, 0, 0); this.object.rotation.set(0, 0, 0); this.object.scale.setScalar(1); }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.object.material.dispose(); }
}

/** Elde kurulan yüzey: köşe köşe yazılır, normali yumuşak hesaplanır. */
export class Sheet {
  private readonly pos: number[] = [];
  private readonly run: number[] = [];
  private readonly idx: number[] = [];
  private base = 0;

  /** Izgara: `at` boy ve ene göre yeri verir. Kapanan halkada son sütun ilkinin üstüne gelir. */
  grid(rows: number, columns: number, seed: number, delay: number | ((s: number) => number), at: (s: number, v: number, out: THREE.Vector3) => void): this {
    const p = new THREE.Vector3();
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      const s = i / rows, v = (j / columns) * 2 - 1; at(s, v, p); this.pos.push(p.x, p.y, p.z); this.run.push(s, v, seed, typeof delay === 'number' ? delay : delay(s));
      if (i < rows && j < columns) { const o = this.base + i * (columns + 1) + j, q = o + columns + 1; this.idx.push(o, o + 1, q, q, o + 1, q + 1); }
    }
    this.base += (rows + 1) * (columns + 1); return this;
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(this.run, 4)); g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}
