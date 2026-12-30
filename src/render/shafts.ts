/** Orman huzmeleri: güneş yönünde uzanan ışık perdeleri. Her köşe gölge haritasına bakar, yani huzme yalnız yaprak arasından sızan yerde görünür. */
import { AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Scene, ShaderMaterial, Vector2 } from 'three';
import type { GameContext } from '../contracts';
import { LIGHT, NOISE, SHADOW } from './glsl';
import { paintUniforms } from './uniforms';

/** Huzmeler dünyaya çakılı bir ızgarada durur: across² göz, göz boyu CELL metre. */
const ACROSS = 9, CELL = 8.5, LENGTH = 26, SEGMENTS = 14;

const VERTEX = /* glsl */`
attribute vec2 aCell; uniform vec2 uCell; uniform float uFloor, uTime;
varying vec2 vQ; varying float vA; varying float vSeed;
${NOISE}${LIGHT}${SHADOW}
void main(){
  vec2 c = uCell + aCell, h = hash22(c + 3.); float s = hash12(c + 11.);
  vec3 foot = vec3((c.x + h.x) * ${CELL.toFixed(1)}, uFloor - 1.5, (c.y + h.y) * ${CELL.toFixed(1)});
  vec3 dir = normalize(vec3(uSunDir.x, max(uSunDir.y, .35), uSunDir.z)), at = foot + dir * (position.y + .5) * ${LENGTH.toFixed(1)};
  vec3 side = normalize(cross(dir, cameraPosition - at));
  float dist = distance(cameraPosition, at), wide = .5 + 1.5 * s;
  at += side * position.x * wide * 2.;
  float open = 0.;
  if (dist < uCsmFar.z) for (int i = 0; i < 3; i++) open += sunShadowVertex(foot + dir * ((position.y + .5) * ${LENGTH.toFixed(1)}) + side * (float(i) - 1.) * wide * .5, dist) / 3.;
  vQ = vec2(position.x * 2., position.y + .5); vSeed = s;
  vA = open * smoothstep(3., 9., dist) * smoothstep(${((ACROSS * CELL) / 2).toFixed(1)}, ${((ACROSS * CELL) / 3).toFixed(1)}, distance(cameraPosition.xz, foot.xz)) * (.4 + .6 * h.y) * smoothstep(0., .12, vQ.y) * smoothstep(1., .55, vQ.y);
  vA *= .75 + .25 * sin(uTime * .35 + s * 30.);
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FRAGMENT = /* glsl */`
varying vec2 vQ; varying float vA; varying float vSeed; uniform sampler2D uBrush; uniform vec3 uSunColor; uniform float uAmount, uTime;
void main(){
  float b = texture2D(uBrush, vec2(vQ.y * .5 + vSeed, vQ.x * .18 + vSeed * 5.)).r;
  float a = pow(max(0., 1. - abs(vQ.x)), 1.4) * (.55 + .9 * (b - .25));
  gl_FragColor = vec4(uSunColor * max(0., a) * vA * uAmount * .052, 1.);
}`;

export class Shafts {
  private readonly cell = new Vector2();
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(private readonly ctx: GameContext, private readonly scene: Scene) {
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1, 2, SEGMENTS) as unknown as InstancedBufferGeometry), cells: number[] = [], half = (ACROSS - 1) / 2;
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) cells.push(i, j);
    g.setAttribute('aCell', new InstancedBufferAttribute(new Float32Array(cells), 2));
    g.instanceCount = ACROSS ** 2;
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      uniforms: { ...paintUniforms, uCell: { value: this.cell }, uFloor: { value: 0 }, uAmount: { value: 0 } },
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 42; this.mesh.visible = false;
    this.mesh.name = 'ışık demeti';
    scene.add(this.mesh);
  }

  update(amount: number): void {
    this.mesh.visible = amount > 0.02;
    if (!this.mesh.visible) return;
    const p = this.ctx.camera.position, u = this.mesh.material.uniforms;
    this.cell.set(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
    u.uFloor!.value = this.ctx.terrain.heightAt(p.x, p.z); u.uAmount!.value = amount;
  }

  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
