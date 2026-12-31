/** Havada süzülenler: polen, taç yaprağı, yaprak, spor, kar, kül, kor. Kamerayla dönen bir kutuda yaşarlar, sayıları havadan gelir. */
import { Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Scene, ShaderMaterial, Vector3, Vector4 } from 'three';
import type { Quality, Rng } from '../contracts';
import { FOG, LIGHT, NOISE } from './glsl';
import { MOTE_KINDS, type MoteKind } from './mood';
import { paintUniforms } from './uniforms';

/** shape 0 yumuşak nokta, 1 yaprak, 2 kırık pul. drift rüzgâr payı, swirl savrulma (m), glow kendi ışığı. */
interface Kind { count: number; box: number; size: readonly [number, number]; fall: number; drift: number; swirl: number; shape: 0 | 1 | 2; glow: number; colors: readonly [string, string] }
const KINDS: Record<MoteKind, Kind> = {
  fluff: { count: 130, box: 26, size: [0.012, 0.03], fall: 0.05, drift: 0.5, swirl: 0.5, shape: 0, glow: 0.12, colors: ['#ffe9b8', '#fff6de'] },
  petal: { count: 150, box: 24, size: [0.03, 0.055], fall: 0.45, drift: 0.8, swirl: 0.7, shape: 1, glow: 0, colors: ['#e77fb0', '#ffd9e4'] },
  leaf: { count: 230, box: 34, size: [0.05, 0.12], fall: 0.4, drift: 2.4, swirl: 1.5, shape: 1, glow: 0, colors: ['#5f7a34', '#d9b85c'] },
  spore: { count: 340, box: 30, size: [0.016, 0.045], fall: -0.07, drift: 0.12, swirl: 0.9, shape: 0, glow: 3.4, colors: ['#8dff6a', '#d8ff9a'] },
  snow: { count: 4600, box: 26, size: [0.018, 0.06], fall: 1.1, drift: 1.9, swirl: 0.6, shape: 0, glow: 0.16, colors: ['#e8f0ff', '#ffffff'] },
  ash: { count: 620, box: 28, size: [0.018, 0.05], fall: 0.38, drift: 0.7, swirl: 0.8, shape: 2, glow: 0, colors: ['#4a4450', '#c9bdb8'] },
  ember: { count: 170, box: 26, size: [0.012, 0.034], fall: -0.55, drift: 0.9, swirl: 1.1, shape: 2, glow: 9, colors: ['#ff5a1c', '#ffb040'] },
};
const SHARE: Record<Quality, number> = { low: 0.22, mid: 0.7, high: 1, ultra: 1 };

const VERTEX = /* glsl */`
attribute vec4 aSeed;
uniform float uTime, uBox, uSwirl; uniform vec2 uSize; uniform vec4 uWind; uniform vec3 uTravel;
varying vec2 vQ; varying float vA; varying vec4 vS; varying float vFace; varying vec3 vWorld;
void main(){
  float t = uTime * (.7 + aSeed.w * .6);
  vec3 p = aSeed.xyz * uBox + uTravel * (.75 + aSeed.w * .5);
  p += vec3(sin(t * .9 + aSeed.x * 40.), sin(t * .63 + aSeed.y * 50.) * .5, cos(t * .77 + aSeed.z * 45.)) * uSwirl;
  p = mod(p - cameraPosition + uBox * .5, uBox) - uBox * .5;
  float near = length(p), size = mix(uSize.x, uSize.y, aSeed.w * aSeed.w);
  // Örtme dört köşede de sıfırsa düzlemi hiç açma.
  if (near <= .35 || near >= uBox * .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  size = max(size, near * .0016);
  float spin = t * (1.4 + aSeed.y * 2.) + aSeed.x * 6.283, flip = cos(t * 1.9 + aSeed.z * 6.283);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  #if SHAPE > 0
    vec2 q = position.xy * vec2(1., .3 + .7 * abs(flip));
  #else
    vec2 q = position.xy * 2.2;
  #endif
  q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * q * size * 2.;
  vWorld = cameraPosition + p + right * q.x + up * q.y;
  vQ = position.xy * 2.; vS = aSeed; vFace = flip;
  vA = smoothstep(.35, 1.4, near) * smoothstep(uBox * .5, uBox * .36, near);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;
const FRAGMENT = /* glsl */`
varying vec2 vQ; varying float vA; varying vec4 vS; varying float vFace; varying vec3 vWorld;
uniform vec3 uColorA, uColorB; uniform float uGlow, uAmount, uTime;
${LIGHT}${FOG}${NOISE}
void main(){
  float a;
  #if SHAPE == 0
    float r = length(vQ); a = smoothstep(.5, .2, r) + exp(-r * r * 5.) * .35 * step(1., uGlow); a *= smoothstep(1., .8, r);
  #elif SHAPE == 1
    float w = .46 * sqrt(max(0., 1. - vQ.x * vQ.x)) * (1. + .25 * vQ.x); a = smoothstep(w, w - .12, abs(vQ.y));
  #else
    float r = length(vQ), e = .55 + .35 * vnoise(vec2(atan(vQ.y, vQ.x) * 1.6 + vS.x * 30., vS.y * 20.)); a = smoothstep(e, e - .2, r);
  #endif
  if (a <= 0.) discard;
  vec3 albedo = mix(uColorA, uColorB, vS.z), v = normalize(cameraPosition - vWorld);
  #if SHAPE == 1
    albedo *= .8 + .35 * smoothstep(.0, .3, abs(vQ.y)) + .2 * vFace;
  #endif
  float back = pow(max(0., dot(-v, uSunDir) * .5 + .5), 6.);
  vec3 c = albedo * (uAmbientSky * .9 + uAmbientGround * .4 + uSunColor * (.16 + .5 * back + .12 * abs(vFace)));
  float flicker = .55 + .45 * sin(uTime * (2. + vS.x * 5.) + vS.y * 40.);
  c = paintFog(c, vWorld) + albedo * uGlow * flicker;
  gl_FragColor = vec4(c, a * vA * smoothstep(0., .05, uAmount));
}`;

interface Cloud { kind: Kind; mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>; travel: Vector3; amount: { value: number } }

export class Motes {
  private readonly clouds: Record<MoteKind, Cloud>;
  private share: number;

  constructor(private readonly scene: Scene, rng: Rng, quality: Quality) {
    this.share = SHARE[quality];
    this.clouds = Object.fromEntries(MOTE_KINDS.map((k) => [k, this.make(KINDS[k], rng.fork(k))])) as Record<MoteKind, Cloud>;
  }

  private make(kind: Kind, rng: Rng): Cloud {
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1) as unknown as InstancedBufferGeometry), travel = new Vector3(), amount = { value: 0 };
    g.setAttribute('aSeed', new InstancedBufferAttribute(Float32Array.from({ length: kind.count * 4 }, () => rng.next()), 4));
    const mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, defines: { SHAPE: kind.shape },
      uniforms: {
        ...paintUniforms, uTravel: { value: travel }, uAmount: amount, uBox: { value: kind.box }, uSize: { value: kind.size }, uSwirl: { value: kind.swirl },
        uGlow: { value: kind.glow }, uColorA: { value: new Color(kind.colors[0]) }, uColorB: { value: new Color(kind.colors[1]) },
      },
    }));
    mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 40;
    mesh.name = 'tanecik';
    this.scene.add(mesh);
    return { kind, mesh, travel, amount };
  }

  setQuality(q: Quality): void { this.share = SHARE[q]; }

  /** wind: xy yön, z şiddet. */
  update(amounts: Record<MoteKind, number>, wind: Vector4, dt: number): void {
    for (const key of MOTE_KINDS) {
      const c = this.clouds[key], a = Math.min(1, amounts[key]), blow = (0.25 + wind.z) * c.kind.drift * dt;
      c.travel.x += wind.x * blow; c.travel.z += wind.y * blow; c.travel.y -= c.kind.fall * dt;
      c.amount.value = a; c.mesh.visible = a > 0.02;
      c.mesh.geometry.instanceCount = Math.ceil(c.kind.count * a * this.share);
    }
  }

  reset(): void { for (const key of MOTE_KINDS) this.clouds[key].travel.set(0, 0, 0); }
  dispose(): void { for (const key of MOTE_KINDS) { const { mesh } = this.clouds[key]; this.scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); } }
}
