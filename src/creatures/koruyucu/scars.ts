import * as T from 'three';
import type { Terrain } from '../../contracts';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const GRID = 18, POOL = 10, LIFT = 0.05;
/** Çatlağın açılması, durması ve kapanması, sn. */
const TIME = { open: 0.22, stay: 9, close: 3 };

const VERTEX = /* glsl */ `
  attribute vec2 disc; varying vec2 at; varying vec3 world;
  void main() { at = disc; world = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z -= .0006 * gl_Position.w; }`;
/** Kırık zemin: hücre sınırından geçen, dışa doğru incelen yarıklar; kenarı güneş alır, dibi koyudur. */
const FRAGMENT = /* glsl */ `
  uniform float age, life, seed; uniform vec3 deep, lip, heat; uniform float glow;
  varying vec2 at; varying vec3 world;
  ${NOISE}${LIGHT}${SHADOW}${FOG}
  float shards(vec2 p) {
    vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = hash22(i + g + seed); float d = length(g + o - f); if (d < a) { b = a; a = d; } else b = min(b, d); }
    return b - a;
  }
  void main() {
    float r = length(at), turn = atan(at.y, at.x), rag = .16 * vnoise(vec2(turn * 2.2 + seed, seed)) + .1 * vnoise(vec2(turn * 7., seed));
    float reach = min(1., age / ${TIME.open}) * (.98 - rag), open = smoothstep(reach, reach * .25, r);
    vec2 polar = vec2(turn * 1.9 + .25 * vnoise(at * 5. + seed), log(max(r, .03)) * 1.9);
    float gap = min(shards(polar), shards(at * 3.6 + seed) * 1.5);
    // Uzakta çatlak piksele sığmaz: örtüsüne göre solar, benek olmaz.
    float width = mix(.015, .17, open), px = max(fwidth(at.x), fwidth(at.y)) * 3.2, keep = clamp(width / (width + px * 1.6), 0., 1.);
    float crack = smoothstep(width + px, width * .45 - px * .5, gap) * smoothstep(0., .05, open) * keep;
    float edge = smoothstep(width * 2.4 + px, width, gap) * (1. - crack) * smoothstep(.05, .5, open) * keep, dust = .5 * open * smoothstep(.25, .8, vnoise(at * 7. + seed));
    float shade = sunShadow(world, vec3(0., 1., 0.), length(cameraPosition - world), vec2(0.), 0.);
    vec3 lit = lip * (uAmbientSky * .9 + uSunColor * shade * .42), c = mix(lit * 1.25, deep * (uAmbientSky + .2), crack);
    float a = max(crack * .93, max(edge * .8, dust * .4)) * life;
    c += heat * glow * crack * smoothstep(.2, 1., open) * life;
    gl_FragColor = vec4(paintFog(c, world), a);
    #include <colorspace_fragment>
  }`;

interface Scar { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; age: number }

/** Vuruşun yerde bıraktığı yarık. Arazinin eğimine oturur, bir süre sonra kapanır: dövüşten iz kalmaz. */
export class Scars {
  private readonly pool: Scar[];
  private next = 0;
  constructor(parent: T.Object3D, private readonly terrain: Terrain, look: { deep: string; lip: string; heat?: string; glow?: number }) {
    const plane = new T.PlaneGeometry(2, 2, GRID, GRID), flat = plane.getAttribute('position');
    const disc = new Float32Array(flat.count * 2);
    for (let i = 0; i < flat.count; i++) { disc[i * 2] = flat.getX(i); disc[i * 2 + 1] = flat.getY(i); }
    this.pool = Array.from({ length: POOL }, (_, i) => {
      const g = new T.BufferGeometry().setIndex(plane.index!.clone()).setAttribute('position', new T.BufferAttribute(new Float32Array(flat.count * 3), 3)).setAttribute('disc', new T.BufferAttribute(disc, 2));
      const material = new T.ShaderMaterial({
        vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: T.DoubleSide,
        uniforms: { ...paintUniforms, age: { value: 0 }, life: { value: 0 }, seed: { value: i * 7.3 }, deep: { value: new T.Color(look.deep) }, lip: { value: new T.Color(look.lip) }, heat: { value: new T.Color(look.heat ?? '#000') }, glow: { value: look.glow ?? 0 } },
      });
      const mesh = new T.Mesh(g, material);
      mesh.visible = mesh.frustumCulled = false;
      mesh.renderOrder = 2;
      parent.add(mesh);
      return { mesh, age: 0 };
    });
    plane.dispose();
  }
  add(x: number, z: number, radius: number): void {
    const s = this.pool[this.next]!, g = s.mesh.geometry, p = g.getAttribute('position') as T.BufferAttribute, d = g.getAttribute('disc');
    this.next = (this.next + 1) % POOL;
    for (let i = 0; i < p.count; i++) { const px = x + d.getX(i) * radius, pz = z + d.getY(i) * radius; p.setXYZ(i, px, this.terrain.heightAt(px, pz) + LIFT, pz); }
    p.needsUpdate = true;
    s.age = 0;
    s.mesh.visible = true;
    s.mesh.material.uniforms.seed!.value += 3.7;
  }
  update(dt: number): void {
    for (const s of this.pool) {
      if (!s.mesh.visible) continue;
      s.age += dt;
      const { age, life } = s.mesh.material.uniforms;
      age!.value = s.age;
      life!.value = 1 - T.MathUtils.smoothstep(s.age, TIME.stay, TIME.stay + TIME.close);
      if (life!.value <= 0) s.mesh.visible = false;
    }
  }
  clear(): void { this.next = 0; for (const [i, s] of this.pool.entries()) { s.mesh.visible = false; s.mesh.material.uniforms.seed!.value = i * 7.3; } }
  dispose(): void { for (const { mesh } of this.pool) { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); } }
}
