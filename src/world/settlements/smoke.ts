/** Baca dumanı: her bacadan yükselen, rüzgârla yatan fırçalı bulutçuklar. Hepsi tek çizim. */
import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import { paintUniforms } from '../../render';
import { FOG, LIGHT } from '../../render/glsl';

const PUFFS = 9, RISE_SECONDS = 11;

const VERTEX = /* glsl */`
attribute vec4 aAt; attribute float aPhase; uniform float uTime; uniform vec4 uWind; varying vec2 vUv; varying vec3 vWorld; varying vec2 vAge;
void main() {
  float age = fract(uTime / ${RISE_SECONDS.toFixed(1)} + aPhase), seed = fract(aPhase * 7.31 + aAt.x * .13); vec3 p = aAt.xyz;
  p.y += age * 6.5 * aAt.w; p.xz += uWind.xy * (.4 + uWind.z) * age * age * 6. + vec2(sin(age * 7. + seed * 9.), cos(age * 6. + seed * 5.)) * .28 * age;
  float size = aAt.w * mix(.3, 1.9, sqrt(age)), a = seed * 6.28 + age * 1.3; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * position.xy * 2.;
  vec4 view = viewMatrix * vec4(p, 1.); view.xy += q * size; vUv = position.xy * 2.; vWorld = p; vAge = vec2(age, seed); gl_Position = projectionMatrix * view;
}`;
const FRAGMENT = /* glsl */`
varying vec2 vUv; varying vec3 vWorld; varying vec2 vAge; uniform sampler2D uBrush; ${LIGHT}${FOG}
void main() {
  vec3 stroke = texture2D(uBrush, vUv * .23 + vAge.y).rgb - .5; float r = length(vUv + stroke.xy * .7);
  float a = smoothstep(1., .25, r) * smoothstep(0., .08, vAge.x) * pow(1. - vAge.x, 1.4) * .42;
  if (a < .004) discard;
  vec3 c = vec3(.74, .7, .72) * (uAmbientSky * .9 + uSunColor * .2 * (1. + vUv.y * .4 + stroke.y)); gl_FragColor = vec4(paintFog(c, vWorld), a);
}`;

export function makeSmoke(sources: readonly { x: number; y: number; z: number; size: number }[]): Mesh<InstancedBufferGeometry, ShaderMaterial> {
  const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1), n = sources.length * PUFFS, at = new Float32Array(n * 4), phase = new Float32Array(n);
  sources.forEach((s, i) => { for (let k = 0; k < PUFFS; k++) { at.set([s.x, s.y, s.z, s.size], (i * PUFFS + k) * 4); phase[i * PUFFS + k] = k / PUFFS + (i * 0.618) % 1; } });
  g.setAttribute('position', quad.getAttribute('position')); g.setIndex(quad.index); g.setAttribute('aAt', new InstancedBufferAttribute(at, 4)); g.setAttribute('aPhase', new InstancedBufferAttribute(phase, 1)); g.instanceCount = n;
  const mesh = new Mesh(g, new ShaderMaterial({ uniforms: { ...paintUniforms }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.name = 'dumanlar';
  return mesh;
}
