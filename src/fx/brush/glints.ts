/** Dört köşeli yıldız ışıltıları: durur, süzülür ya da düşer; ekran kartında yaşar. */
import * as THREE from 'three';
import { Lanes, template, type Part } from '../lanes';

export interface GlintSpec { at: THREE.Vector3; velocity: THREE.Vector3; size: number; /** Dikey kolun yataya oranı */ tall: number; roll: number; life: number; delay: number; /** Doğuş ve sönüş payı 0..0.5 */ ease: number; tint: THREE.Color }
export const glintSpec = (o: Partial<GlintSpec>): GlintSpec => template({ at: new THREE.Vector3(), velocity: new THREE.Vector3(), size: 0.5, tall: 1.5, roll: 0, life: 1, delay: 0, ease: 0.3, tint: new THREE.Color(1.9, 1.35, 0.55), ...o });

const VERT = /* glsl */ `
attribute vec4 aAt, aGo, aShape, aTint; uniform float uTime, uHeight; varying vec2 vP; varying vec4 vTint;
void main() {
  float age = uTime - aAt.w, k = age / aGo.w; if (age < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float show = smoothstep(0., aTint.w, k) * smoothstep(1., 1. - aTint.w, k), beat = .8 + .2 * sin(age * 17. + aAt.x * 9.); vec4 mv = modelViewMatrix * vec4(aAt.xyz + aGo.xyz * age, 1.);
  float c = cos(aShape.z), s = sin(aShape.z), size = aShape.x * show * beat, pixel = -mv.z * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(size, pixel * 3. * step(.001, size)); vec2 p = position.xy * vec2(1., aShape.y) * drawn;
  mv.xy += mat2(c, s, -s, c) * p; vP = position.xy; vTint = vec4(aTint.rgb, min(1., size / max(drawn, 1e-5)) * smoothstep(.8, 2.5, -mv.z)); gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec4 vTint;
void main() {
  vec2 q = abs(vP); float arms = pow(q.x, .5) + pow(q.y, .5), star = smoothstep(1., .82, arms), core = smoothstep(.72, .35, arms), halo = pow(max(0., 1. - length(vP)), 3.) * .35, a = max(star, halo) * vTint.a;
  if (a < .004) discard; vec3 c = mix(vTint.rgb, vec3(2.1, 1.95, 1.6), core); gl_FragColor = vec4(c * a, star * vTint.a * .85);
  #include <colorspace_fragment>
}`;
const ORDER = 19;

export class Glints implements Part {
  readonly object: THREE.Mesh;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;
  constructor(capacity: number) {
    const quad = new THREE.PlaneGeometry(2, 2); this.lanes = new Lanes(quad, ['aAt', 'aGo', 'aShape', 'aTint'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 }, uHeight: { value: 720 } } });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER;
    this.object.onBeforeRender = (r) => { this.material.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
  }
  add(s: GlintSpec): void {
    this.lanes.span.add(this.time + s.delay, s.life);
    const l = this.lanes, i = l.next(); l.put(0, i, s.at.x, s.at.y, s.at.z, this.time + s.delay); l.put(1, i, s.velocity.x, s.velocity.y, s.velocity.z, s.life);
    l.put(2, i, s.size, s.tall, s.roll, 0); l.put(3, i, s.tint.r, s.tint.g, s.tint.b, s.ease);
  }
  update(dt: number): void { this.time += dt; this.object.visible = this.lanes.span.active(this.time); this.material.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.lanes.clear(); this.object.position.set(0, 0, 0); this.object.quaternion.identity(); this.object.scale.setScalar(1); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); }
}
