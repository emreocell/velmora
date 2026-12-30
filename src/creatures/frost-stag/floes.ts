import * as T from 'three';
import type { Terrain } from '../../contracts';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const GRID = 48, LIFT = 0.07;
const VERTEX = /* glsl */ `
  attribute vec2 disc; varying vec2 at; varying vec3 world;
  void main() { at = disc; world = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); gl_Position.z -= .0004 * gl_Position.w; }`;
/** Yüzen buz levhaları: levhanın üstü karlı, kesik kenarı camgöbeği; arası, gök ışığını yansıtan koyu su. */
const FRAGMENT = /* glsl */ `
  uniform float open, clock, radius, glow; varying vec2 at; varying vec3 world;
  ${NOISE}${LIGHT}${SHADOW}${FOG}
  vec3 plate(vec2 p, out vec2 id) {   // kenara uzaklık, hücre
    vec2 i = floor(p), f = fract(p), best = vec2(0.); float a = 9.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = g + .5 + .40 * (hash22(i + g + 3.1) - .5) * 2. - f; float d = dot(o, o); if (d < a) { a = d; best = o; id = i + g; } }
    float edge = 9.;
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = vec2(x, y), o = g + .5 + .40 * (hash22(i + g + 3.1) - .5) * 2. - f; if (dot(o - best, o - best) > 1e-4) edge = min(edge, dot(.5 * (best + o), normalize(o - best))); }
    return vec3(edge, best);
  }
  void main() {
    vec2 p = at * radius, id, low;
    float r = length(at), rag = .10 * vnoise(p * .23), grown = open * 1.15 - r - rag, near = smoothstep(0., .22, grown);
    vec3 v = normalize(cameraPosition - world);
    vec2 bob = .035 * vec2(sin(clock * .7 + p.x * .11), cos(clock * .6 + p.y * .13)), q = p / 4.6 + bob + .10 * (vec2(vnoise(p * .45), vnoise(p * .45 + 7.)) - .5);
    float gap = mix(.0, .085, near), top = plate(q, id).x - gap * (.7 + .9 * hash12(id));
    // Levhanın kalınlığı: aynı desen göze doğru kaydırılınca kesik yüz görünür.
    vec2 lean = v.xz / max(v.y, .22) * .052 * near;
    float under = plate(q - lean, low).x - gap * (.7 + .9 * hash12(low)), px = fwidth(q.x) + fwidth(q.y);
    float ice = smoothstep(-px, px, top), side = smoothstep(-px, px, under) * (1. - ice);
    float shade = sunShadow(world, vec3(0., 1., 0.), length(cameraPosition - world), vec2(0.), 0.);
    vec3 light = uAmbientSky * .95 + uSunColor * shade * .42;
    float snow = smoothstep(.35, .75, vnoise(p * .7 + id * 3.) * .7 + .3 * vnoise(p * 3.)), streak = vnoise(vec2(p.x + p.y * .4, p.y * .25 - p.x) * 2.2);
    vec3 face = mix(vec3(.44, .66, .80), vec3(.80, .87, .94), snow) * (.90 + .16 * streak) * (.9 + .2 * hash12(id + 5.)) * light;
    face += smoothstep(.09, .0, top) * vec3(.16, .22, .24) * light;
    vec3 cut = mix(vec3(.12, .42, .52), vec3(.38, .74, .80), smoothstep(.0, .1, under)) * (.75 + .4 * streak) * light;
    float wave = vnoise(p * 1.1 + clock * .35) + .5 * vnoise(p * 2.7 - clock * .5), ring = smoothstep(.05, .0, abs(fract(under * 9. + clock * .22) - .5) - .02) * smoothstep(-.14, -.02, under);
    vec3 r2 = reflect(-v, normalize(vec3((wave - .75) * .16, 1., (wave - .7) * .12)));
    float veil = pow(max(0., sin(r2.x * 5. + r2.z * 3. + wave * 1.4 + clock * .15)), 3.);
    vec3 water = vec3(.010, .070, .105) + uAmbientSky * vec3(.05, .13, .16) + glow * veil * mix(vec3(.05, .55, .28), vec3(.50, .14, .36), smoothstep(-.3, .5, sin(p.x * .13 + p.y * .08)));
    water += (ring * .35 + smoothstep(1.02, 1.2, wave) * .12) * vec3(.55, .8, .9);
    vec3 c = mix(mix(water, cut, side), face, ice);
    float a = near * smoothstep(1., .93, r + rag * .4) * mix(1., mix(.0, .9, smoothstep(.05, .5, near)), ice * smoothstep(.6, 1., r));
    gl_FragColor = vec4(paintFog(c, world), a);
    #include <colorspace_fragment>
  }`;

/** İkinci aşamada göl levhalara bölünür; dövüş bitince yeniden donar. Yalnız görünüştür, zemin aynı yerde durur. */
export class Floes {
  readonly mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>;
  target = 0;
  constructor(parent: T.Object3D, private readonly terrain: Terrain, private readonly radius: number) {
    const g = new T.PlaneGeometry(2, 2, GRID, GRID), p = g.getAttribute('position'), disc = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { disc[i * 2] = p.getX(i); disc[i * 2 + 1] = p.getY(i); }
    g.setAttribute('disc', new T.BufferAttribute(disc, 2));
    this.mesh = new T.Mesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { ...paintUniforms, open: { value: 0 }, clock: { value: 0 }, radius: { value: radius }, glow: { value: 1 } } }));
    this.mesh.visible = this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    parent.add(this.mesh);
  }
  lay(x: number, z: number): void {
    const p = this.mesh.geometry.getAttribute('position') as T.BufferAttribute, d = this.mesh.geometry.getAttribute('disc');
    for (let i = 0; i < p.count; i++) { const px = x + d.getX(i) * this.radius, pz = z + d.getY(i) * this.radius; p.setXYZ(i, px, this.terrain.heightAt(px, pz) + LIFT, pz); }
    p.needsUpdate = true;
  }
  update(dt: number): void {
    const { open, clock } = this.mesh.material.uniforms;
    open!.value = T.MathUtils.damp(open!.value as number, this.target, this.target ? 2.2 : 0.9, dt);
    clock!.value += dt;
    this.mesh.visible = open!.value > 0.01;
  }
  clear(): void { this.target = 0; this.mesh.material.uniforms.open!.value = 0; this.mesh.visible = false; }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
