/** Koyun martıları: geniş halkalar çizen beyaz fırça darbeleri. */
import { BufferAttribute, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, type Scene, ShaderMaterial, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { FOG } from './glsl';
import { paintUniforms } from './uniforms';

const COUNT = 26, RANGE = 210;
/** Kanat: gövdeden uca dört kesit; x açıklık, z genişlik. */
const WING = [[0, 0.17], [0.34, 0.2], [0.72, 0.14], [1.12, 0.015]] as const;

function bird(): InstancedBufferGeometry {
  const pos: number[] = [], index: number[] = [];
  for (const s of [-1, 1]) {
    const base = pos.length / 3;
    WING.forEach(([x, w]) => { pos.push(s * x, 0, -w * 0.6 + x * 0.1, s * x, 0, w + x * 0.16); });
    for (let i = 0; i < WING.length - 1; i++) { const k = base + i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const body = pos.length / 3;
  pos.push(0, 0.05, -0.42, -0.08, 0, 0, 0.08, 0, 0, 0, 0.02, 0.5);
  index.push(body, body + 1, body + 2, body + 1, body + 3, body + 2);
  const g = new InstancedBufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setIndex(index);
  return g;
}

export class Gulls {
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly centre = new Vector3(NaN);

  constructor(private readonly ctx: GameContext, private readonly scene: Scene) {
    const rng = ctx.rng.fork('marti'), g = bird();
    g.instanceCount = COUNT;
    g.setAttribute('aRing', new InstancedBufferAttribute(Float32Array.from({ length: COUNT * 4 }, () => rng.next()), 4));
    this.mesh = new Mesh(g, new ShaderMaterial({
      side: DoubleSide, uniforms: { ...paintUniforms, uCentre: { value: this.centre }, uAmount: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec4 aRing; uniform vec3 uCentre; uniform float uTime, uAmount; varying vec3 vWorld; varying float vTip; varying float vUp;
        void main(){
          float way = aRing.w > .5 ? 1. : -1., turn = way * uTime * (.1 + .12 * aRing.x) + aRing.y * 6.283, r = 14. + 46. * aRing.z;
          vec2 home = (vec2(fract(aRing.x * 7.3), fract(aRing.y * 5.1)) - .5) * ${(RANGE * 1.3).toFixed(1)};
          float beat = sin(uTime * (5.5 + aRing.x * 2.) + aRing.z * 40.) * smoothstep(-.2, .6, sin(uTime * .5 + aRing.y * 30.));
          float s = abs(position.x), lift = s * (.22 + beat * .5) - max(0., s - .4) * (.35 + beat * .3);
          vec3 p = vec3(position.x, position.y + lift, position.z) * (.85 + aRing.x * .4);
          float bank = .35 * way; p.xy = mat2(cos(bank), sin(bank), -sin(bank), cos(bank)) * p.xy;
          vec2 f = vec2(-sin(turn), cos(turn)) * way, side = vec2(-f.y, f.x);
          vec3 at = uCentre + vec3(home.x + cos(turn) * r, 9. + 34. * aRing.w + 2. * sin(uTime * .4 + aRing.x * 20.), home.y + sin(turn) * r);
          at += vec3(side.x * p.x - f.x * p.z, p.y, side.y * p.x - f.y * p.z) * step(aRing.z, uAmount);
          vTip = s; vUp = beat; vWorld = at; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 vWorld; varying float vTip; varying float vUp; uniform vec3 uSunColor, uAmbientSky; ${FOG}
        void main(){
          vec3 albedo = mix(vec3(.95, .93, .9), vec3(.2, .2, .26), smoothstep(.85, 1., vTip)) * (.86 + .14 * vUp);
          gl_FragColor = vec4(paintFog(albedo * (uAmbientSky * .85 + uSunColor * .26), vWorld), 1.);
        }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.name = 'martı';
    scene.add(this.mesh);
  }

  update(amount: number): void {
    this.mesh.visible = amount > 0.02; this.mesh.material.uniforms.uAmount!.value = amount;
    if (!this.mesh.visible) return;
    const p = this.ctx.camera.position;
    // Sürü yerinde döner; oyuncu uzaklaşınca yeni yerine geçer.
    if (!(Math.hypot(p.x - this.centre.x, p.z - this.centre.z) < RANGE)) this.centre.set(p.x, Math.max(this.ctx.terrain.waterAt(p.x, p.z), p.y - 6), p.z);
  }

  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
