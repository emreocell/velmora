/** Rüzgârın görünür hâli: yere yakın savrulan kar, sis şeridi, bulut teli, duman. Uzun fırça darbeleri gibi çizilir. */
import { type Color, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Scene, ShaderMaterial, type Vector4 } from 'three';
import type { GameContext, Rng } from '../contracts';
import { FOG, NOISE } from './glsl';
import { paintUniforms } from './uniforms';

const COUNT = 30, SEGMENTS = 14, REACH = 62, NEAREST = 7, LIFE = 5.5, SPEED = 6.5;

const VERTEX = /* glsl */`
attribute vec4 aAt; attribute vec4 aLook;
uniform vec4 uWind; uniform float uTime;
varying vec2 vQ; varying float vA; varying vec3 vWorld; varying float vSeed;
${NOISE}
void main(){
  float age = aLook.x, s = aLook.y; vec2 d = uWind.xy, side = vec2(-d.y, d.x);
  float u = position.x, span = aAt.w;
  vec3 at = aAt.xyz; at.xz += d * u * span + side * sin(u * 4. + s * 40. + uTime * .5) * span * .06;
  at.y += sin(u * 5.1 + s * 63. + uTime * .7) * span * .035 + (u + .5) * span * .05;
  vec3 back = normalize(cameraPosition - at), up = normalize(cross(back, vec3(d.x, .05, d.y)));
  if (up.y < 0.) up = -up;
  float taper = sqrt(max(0., 1. - 4. * u * u));
  at += up * position.y * span * aLook.z * (.35 + .65 * taper);
  vQ = vec2(u + .5, position.y + .5); vSeed = s; vWorld = at;
  vA = smoothstep(0., .25, age) * smoothstep(1., .6, age) * smoothstep(3., 11., distance(cameraPosition, at));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FRAGMENT = /* glsl */`
varying vec2 vQ; varying float vA; varying vec3 vWorld; varying float vSeed;
uniform sampler2D uBrush; uniform vec3 uWisp; uniform float uAmount, uTime; uniform vec3 uSunColor, uAmbientSky, uSunDir;
${FOG}
void main(){
  // Kıl izi akış boyunca uzanır; uçlar kuru fırça gibi dağılır.
  vec2 q = vec2(vQ.x * .55 - uTime * .035 + vSeed * 7., vQ.y * .5 + vSeed * 3.);
  vec3 b = texture2D(uBrush, q).rgb; float soft = texture2D(uBrush, q * .5 + .3).g;
  float edge = 1. - abs(vQ.y * 2. - 1.), ends = smoothstep(0., .3, vQ.x) * smoothstep(1., .5, vQ.x);
  float a = smoothstep(.25, .95, edge * .95 + (b.r - .5) * .7 + (soft - .5) * .5) * ends;
  vec3 v = normalize(vWorld - cameraPosition); float back = pow(max(0., dot(v, uSunDir) * .5 + .5), 5.);
  vec3 c = uWisp * (uAmbientSky * 1.15 + uSunColor * (.17 + .3 * back)) * (.9 + .3 * b.g);
  gl_FragColor = vec4(paintFog(c, vWorld), a * vA * uAmount * .72);
}`;

export class Wisps {
  private readonly at = new Float32Array(COUNT * 4);
  private readonly look = new Float32Array(COUNT * 4);
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly rng: Rng;

  constructor(private readonly ctx: GameContext, private readonly scene: Scene, color: Color) {
    this.rng = ctx.rng.fork('ruzgar-teli');
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1, SEGMENTS, 1) as unknown as InstancedBufferGeometry);
    g.setAttribute('aAt', new InstancedBufferAttribute(this.at, 4)); g.setAttribute('aLook', new InstancedBufferAttribute(this.look, 4));
    g.instanceCount = COUNT;
    this.mesh = new Mesh(g, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, uniforms: { ...paintUniforms, uWisp: { value: color }, uAmount: { value: 0 } } }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 45; this.mesh.visible = false;
    this.mesh.name = 'rüzgâr izi';
    scene.add(this.mesh);
    this.reset();
  }

  /** lift: yerden yükseklik (m); büyüdükçe darbe de büyür. */
  update(amount: number, lift: number, wind: Vector4, dt: number): void {
    this.mesh.visible = amount > 0.02; this.mesh.material.uniforms.uAmount!.value = Math.min(1, amount);
    if (!this.mesh.visible) return;
    const speed = SPEED * (0.3 + wind.z) * dt;
    for (let i = 0; i < COUNT; i++) {
      const k = i * 4;
      this.look[k]! += dt / LIFE;
      if (this.look[k]! >= 1) this.spawn(k, lift);
      this.at[k]! += wind.x * speed; this.at[k + 2]! += wind.y * speed;
    }
    this.mesh.geometry.getAttribute('aAt').needsUpdate = this.mesh.geometry.getAttribute('aLook').needsUpdate = true;
  }

  private spawn(k: number, lift: number): void {
    const { rng } = this, cam = this.ctx.camera.position, a = rng.range(0, Math.PI * 2), r = NEAREST + (REACH - NEAREST) * Math.sqrt(rng.next()), x = cam.x + Math.cos(a) * r, z = cam.z + Math.sin(a) * r;
    const span = rng.range(5, 13) * (0.55 + 0.45 * lift), ground = this.ctx.terrain.heightAt(x, z);
    this.at.set([x, Math.max(ground, this.ctx.terrain.waterAt(x, z)) + lift * rng.range(0.35, 1.5), z, span], k);
    this.look.set([0, rng.next(), rng.range(0.05, 0.13), 0], k);
  }

  /** Yaşlar dağıtılır ki hepsi birden doğup sönmesin. */
  reset(): void { for (let i = 0; i < COUNT; i++) { this.spawn(i * 4, 1); this.look[i * 4] = this.rng.next(); } }
  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
