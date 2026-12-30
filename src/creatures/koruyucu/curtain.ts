/** Uyarı halkasının kenarından yükselen kısa alev perdesi: uzun otun, buğdayın içinde de vuruşun yeri görülür. */
import { CylinderGeometry, DoubleSide, InstancedMesh, InstancedBufferAttribute, ShaderMaterial, type Matrix4, type Object3D } from 'three';

/** Perdenin yarıçapı halkanın payı; boyu ve toprağa gömülen kısmı, m. */
export const CURTAIN = { edge: 0.9, high: 1.95, sunk: 0.35 };
const AROUND = 56, ROWS = 3;
const VERTEX = /* glsl */ `attribute vec2 state; varying vec2 vAt; varying vec2 vState;
void main() { vAt = vec2(atan(position.x, position.z), uv.y); vState = state; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }`;
const FRAGMENT = /* glsl */ `uniform float clock; varying vec2 vAt; varying vec2 vState;
void main() {
  float turn = vAt.x, h = vAt.y, k = vState.x, wide = vState.y;
  float n = floor(6. + wide * 5.), lick = .5 + .5 * sin(turn * n + 1.7 * sin(turn * 3. + clock * 2.) + clock * 5.), fine = .5 + .5 * sin(turn * n * 2.6 - clock * 7. + h * 5.);
  float top = (.42 + .33 * lick + .2 * fine) * mix(.6, 1., k), a = smoothstep(top, top * .35, h);
  a *= mix(.35, .72, k); if (a < .02) discard;
  vec3 c = mix(vec3(1., .5, .07), vec3(.86, .05, .03), smoothstep(.12, .62, h / top));
  gl_FragColor = vec4(c * (1. + .35 * k), a);
  #include <colorspace_fragment>
}`;

export class Curtain {
  readonly mesh: InstancedMesh<CylinderGeometry, ShaderMaterial>;
  private readonly state: InstancedBufferAttribute;
  private n = 0;
  constructor(parent: Object3D, room: number) {
    const g = new CylinderGeometry(CURTAIN.edge, CURTAIN.edge, 1, AROUND, ROWS, true).translate(0, 0.5, 0);
    this.state = new InstancedBufferAttribute(new Float32Array(room * 2), 2);
    g.setAttribute('state', this.state);
    this.mesh = new InstancedMesh(g, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { clock: { value: 0 } } }), room);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.count = 0;
    parent.add(this.mesh);
  }
  begin(clock: number): void { this.n = 0; this.mesh.material.uniforms.clock!.value = clock; }
  /** `at` halkanın dönüşümüdür; `k` dolum, `r` yarıçap. */
  add(at: Matrix4, r: number, k: number): void {
    if (this.n >= this.state.count) return;
    this.mesh.setMatrixAt(this.n, at); this.state.setXY(this.n++, k, r);
  }
  end(): void { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = this.state.needsUpdate = true; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
