/** Suyun üstünde koşan nalın açtığı ışıklı halkalar: fırçayla çizilmiş, açıldıkça incelir ve kopar. */
import * as T from 'three';
import { Lanes } from '../lanes';
import { BRISTLE, FINISH } from '../flight/brush';

const CAPACITY = 40, LIFE = 1.5, LIFT = 0.05, ORDER = 6;
const VERT = /* glsl */ `
attribute vec4 aAt, aShape; uniform float uTime; varying vec2 vP; varying vec3 vK;
void main() {
  float k = (uTime - aAt.w) / ${LIFE.toFixed(2)};
  if (k < 0. || k >= 1. || aShape.x <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float grow = 1. - pow(1. - k, 2.2); vP = position.xy; vK = vec3(k, aShape.y, aShape.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + vec3(position.x, 0., position.y) * aShape.x * (.25 + .75 * grow), 1.);
}`;
const FRAG = /* glsl */ `
varying vec2 vP; varying vec3 vK;
${BRISTLE}
void main() {
  float r = length(vP), turn = atan(vP.y, vP.x), wob = (noise(vec2(turn * 2. + vK.y * 9., vK.y)) - .5) * .07, k = vK.x;
  float outer = 1. - smoothstep(.0, mix(.13, .045, k), abs(r + wob - .86)), inner = (1. - smoothstep(0., mix(.09, .03, k), abs(r - wob - .52))) * .7;
  float dry = bristle(turn * 5. + vK.y * 20., r * 6., mix(.12, .72, k)), a = max(outer, inner) * dry * smoothstep(1., .5, k) + .5 * smoothstep(.4, 0., r) * smoothstep(.4, 0., k);
  if (a < .01) discard;
  vec3 c = mix(vec3(.42, .86, .92), vec3(1.15, 1.08, .82), smoothstep(.35, .8, noise(vec2(turn * 1.3 + vK.y * 5., r * 3.))) + vK.z * .4);
  gl_FragColor = vec4(c, a * .85);
  ${FINISH}
}`;

export class WaterRings {
  readonly mesh: T.Mesh;
  private time = 0;
  private left = 0;
  private readonly lanes = new Lanes(new T.PlaneGeometry(2, 2), ['aAt', 'aShape'], CAPACITY);
  private readonly paint = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { uTime: { value: 0 } } });

  constructor() {
    this.mesh = new T.Mesh(this.lanes.geometry, this.paint);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = ORDER; this.mesh.visible = false;
  }
  /** `warm` 0..1 altına çalar. */
  open(x: number, y: number, z: number, size: number, seed: number, warm: number): void {
    const { lanes } = this, i = lanes.next();
    lanes.put(0, i, x, y + LIFT, z, this.time); lanes.put(1, i, size, seed, warm, 0);
    this.left = LIFE;
  }
  update(dt: number): void { this.time += dt; this.left -= dt; this.mesh.visible = this.left > 0; this.paint.uniforms.uTime!.value = this.time; this.lanes.flush(); }
  clear(): void { this.left = 0; this.lanes.clear(); this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.lanes.geometry.dispose(); this.paint.dispose(); }
}
