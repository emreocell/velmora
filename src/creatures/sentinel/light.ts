import * as T from 'three';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const RIM = 72, WALLS = 5;
const WAVE_VERTEX = /* glsl */ `varying vec2 st; varying float round; void main() { st = uv; round = position.x + position.z; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
/** Tozdan ve kordan alçak duvar: üstü yırtık, dibi sıcak. */
const WAVE = /* glsl */ `
  uniform float life, clock, heat; uniform vec3 dust, uAmbientSky, uSunColor; varying vec2 st; varying float round; ${NOISE}
  void main() {
    float torn = vnoise(vec2(st.x * 46., clock * 1.6)) * .6 + vnoise(vec2(st.x * 120., st.y * 2.5 - clock * 4.)) * .4, d = (1. - st.y) * 1.25 - torn * .85 - (1. - life) * .8;
    float a = smoothstep(.0, .16, d) * (.55 + .45 * smoothstep(.0, .5, d));
    if (a < .02) discard;
    vec3 c = dust * (uAmbientSky + uSunColor * .4) * (.75 + .5 * torn);
    c = mix(c, mix(vec3(1.7, .45, .06), vec3(3., 1.6, .5), smoothstep(.45, .8, d)), smoothstep(.2, .62, d + .2 * (torn - .5)) * heat);
    gl_FragColor = vec4(c, a * smoothstep(0., .25, life));
    #include <colorspace_fragment>
  }`;
interface Wave { readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; readonly at: T.Vector3; r: number; was: number; far: number; speed: number; damage: number; tall: number; on: boolean; hit: boolean }

/** Yerde açılan halka dalgalar: üstünden zıplanır. */
export class Waves {
  private readonly pool: Wave[];
  private next = 0;
  constructor(parent: T.Object3D, private readonly heightAt: (x: number, z: number) => number, dust: T.Color, private readonly pass: (w: { r: number; was: number; at: T.Vector3; damage: number; tall: number }) => boolean) {
    const uv: number[] = [], index: number[] = [];
    for (let i = 0; i <= RIM; i++) { uv.push(i / RIM, 0, i / RIM, 1); if (i < RIM) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    this.pool = Array.from({ length: WALLS }, () => {
      const g = new T.BufferGeometry().setIndex(index);
      g.setAttribute('position', new T.BufferAttribute(new Float32Array((RIM + 1) * 6), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: WAVE_VERTEX, fragmentShader: WAVE, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...paintUniforms, life: { value: 0 }, clock: { value: 0 }, heat: { value: 1 }, dust: { value: dust } } }));
      mesh.frustumCulled = mesh.visible = false;
      mesh.renderOrder = 3;
      parent.add(mesh);
      return { mesh, at: new T.Vector3(), r: 0, was: 0, far: 1, speed: 1, damage: 0, tall: 1, on: false, hit: false };
    });
  }
  send(at: T.Vector3, from: number, far: number, speed: number, damage: number, tall: number, heat: number): void {
    const w = this.pool[this.next]!;
    this.next = (this.next + 1) % WALLS;
    w.at.copy(at);
    Object.assign(w, { r: from, was: from, far, speed, damage, tall, on: true, hit: false });
    w.mesh.material.uniforms.heat!.value = heat;
  }
  update(dt: number, clock: number): void {
    for (const w of this.pool) {
      if (!w.on) continue;
      w.was = w.r; w.r += w.speed * dt;
      const u = w.mesh.material.uniforms, p = w.mesh.geometry.getAttribute('position') as T.BufferAttribute;
      for (let i = 0; i <= RIM; i++) {
        const a = i / RIM * Math.PI * 2, x = w.at.x + Math.sin(a) * w.r, z = w.at.z + Math.cos(a) * w.r, y = this.heightAt(x, z) - 0.1;
        p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, x + Math.sin(a) * 0.5, y + w.tall, z + Math.cos(a) * 0.5);
      }
      p.needsUpdate = true;
      u.life!.value = Math.min(1, (w.far - w.r) / (w.far * 0.35)); u.clock!.value = clock;
      w.mesh.visible = true;
      if (!w.hit && w.damage) w.hit = this.pass(w);
      if (w.r >= w.far) this.stop(w);
    }
  }
  /** Zararsızca söner. */
  hush(): void { for (const w of this.pool) w.damage = 0; }
  clear(): void { for (const w of this.pool) this.stop(w); this.next = 0; }
  dispose(): void { for (const w of this.pool) { w.mesh.removeFromParent(); w.mesh.geometry.dispose(); w.mesh.material.dispose(); } }
  private stop(w: Wave): void { w.on = w.mesh.visible = false; }
}
