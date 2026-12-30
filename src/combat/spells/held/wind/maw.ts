/** Göğün ağzı: bulut dudaklar iç içe kıvrılıp altın bir boğaza iner. Nefes alırken katlar içeri, verirken dışarı akar. */
import * as THREE from 'three';
import type { Air, Part } from '../../../../fx/lanes';
import { NOISE2 } from '../../../../fx/particles/glsl';

const SHARED = /* glsl */ `
uniform float uTime, uOpen, uFade, uSeed, uBreath, uDeep; varying vec3 vAt; varying vec3 vRim; varying float vLip;
${NOISE2}
float hashAt(vec2 c, float per) { return hash21(vec2(mod(c.x, per) + uSeed, c.y)); }
/* x'te per hücrede bir kapanan gürültü: çember boyunca dikişsiz */
float ring(vec2 p, float per) { vec2 c = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hashAt(c, per), hashAt(c + vec2(1., 0.), per), f.x), mix(hashAt(c + vec2(0., 1.), per), hashAt(c + vec2(1., 1.), per), f.x), f.y); }
float throat() { return mix(.05, .36, uOpen); }
/* Dudağın kabarığı: u boğazdan kenara, katlar nefesle kayar */
float lip(float turn, float u) { float s = u * 3.4 + uBreath + (ring(vec2(turn * 5. + u * 1.5, u * 2.), 5.) - .5) * 1.1, w = fract(s); return pow(w, 1.4) * smoothstep(1., .6, w); }`;
const VERT = /* glsl */ `
attribute vec2 aCell;
${SHARED}
vec3 shape(float turn, float u) {
  float a = turn * 6.28318, lobe = (ring(vec2(turn * 7. + uTime * .12, 3.), 7.) - .5) * .34 + (ring(vec2(turn * 17. - uTime * .2, 8.), 17.) - .5) * .12, r = mix(throat(), mix(.72, 1., uOpen) + lobe * u, u), z = -uDeep * pow(1. - u, 1.7) + lip(turn, u) * .13 * (1. - .4 * u);
  return vec3(cos(a) * r, sin(a) * r, z);
}
void main() {
  float turn = aCell.x, u = aCell.y; vec3 p = shape(turn, u), pu = shape(turn, u + .012) - p, pt = shape(turn + .004, u) - p; vRim = normalize(normalMatrix * cross(pt, pu)); vLip = lip(turn, u);
  vAt = vec3(turn, u, length(pu)); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
const FRAG = /* glsl */ `
uniform vec3 uSky, uSun;
${SHARED}
void main() {
  float turn = vAt.x, u = vAt.y, swirl = turn + u * .42 - uTime * .05, flow = u * 3.4 + uBreath, puff = ring(vec2(swirl * 13., flow * 2.6), 13.) - .5, curd = ring(vec2(swirl * 31., flow * 7.), 31.) - .5, hair = ring(vec2(swirl * 22., flow * 13.), 22.), fine = ring(vec2(swirl * 48., flow * 34.), 48.);
  float s = flow + (ring(vec2(turn * 5. + u * 1.5, u * 2.), 5.) - .5) * 1.1 + puff * .75 + curd * .3, w = fract(s), fold = smoothstep(0., .2, w) * smoothstep(1., .96, w), crest = pow(w, 1.5) * smoothstep(1., .88, w); // kat kat bulut: dibi gölge, sırtı ışık
  float paint = hair * .6 + fine * .4, near = exp(-u * 2.7), edge = crest * 1.05 + (paint - .5) * .7 + puff * .3;
  vec3 deep = mix(mix(vec3(.17, .09, .27), vec3(.36, .13, .22), smoothstep(.02, .3, near)), vec3(.72, .24, .10), smoothstep(.25, .8, near)), mid_ = mix(mix(vec3(.50, .36, .62), vec3(.92, .46, .40), smoothstep(.03, .3, near)), vec3(1.15, .54, .16), smoothstep(.25, .7, near)), light_ = mix(vec3(1.08, .82, .74), vec3(1.4, 1.02, .48), smoothstep(.05, .6, near));
  vec3 c = mix(deep, mid_, smoothstep(.02, .32, edge)); c = mix(c, light_, smoothstep(.44, .7, edge)); c *= mix(vec3(.5, .4, .6), vec3(1.), fold);
  c = mix(c, vec3(1.5, 1.2, .7), smoothstep(.62, .9, near + (hair - .5) * .5)); c += vec3(1., .5, .15) * near * (.15 + .3 * crest); // boğazın ışığı katların sırtına vurur
  float worn = u + puff * .3 + curd * .16 + (paint - .5) * .22, a = smoothstep(.98, .8, worn) * uFade * smoothstep(0., .25, uOpen + .1);
  gl_FragColor = vec4(c * a, a * .97);
  #include <colorspace_fragment>
}`;
const CORE = /* glsl */ `
${SHARED}
void main() {
  vec2 p = vAt.xy; float r = length(p), turn = atan(p.y, p.x) / 6.28318 + .5, rays = ring(vec2(turn * 16. + r * 2., r * 3. - uTime * 2.), 16.) * .6 + ring(vec2(turn * 40., r * 5. - uTime * 3.), 40.) * .4;
  vec3 c = mix(vec3(1.55, 1.42, 1.08), vec3(1.4, .82, .3), smoothstep(.1, .8, r + (rays - .5) * .5)); float a = smoothstep(1., .72, r) * uFade * smoothstep(.02, .3, uOpen); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
const CORE_VERT = /* glsl */ `
${SHARED}
void main() { vAt = vec3(position.xy, 0.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * throat() * 1.12, -uDeep * .96, 1.); }`;

export class Maw implements Part {
  readonly object = new THREE.Group();
  /** 0 kapalı dudak, 1 sonuna dek açık; `breath` artarsa hava içeri çekilir */
  open = 0; fade = 1; breath = 0;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly meshes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly front = new THREE.Vector3();
  constructor(turns: number, rows: number) {
    const u = (value: unknown): THREE.IUniform => ({ value }), g = new THREE.BufferGeometry(), cells: number[] = [], idx: number[] = [];
    for (let c = 0; c <= turns; c++) for (let r = 0; r <= rows; r++) { cells.push(c / turns, r / rows); if (c < turns && r < rows) { const o = c * (rows + 1) + r; idx.push(o, o + rows + 1, o + 1, o + 1, o + rows + 1, o + rows + 2); } }
    g.setAttribute('aCell', new THREE.Float32BufferAttribute(cells, 2)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cells.length / 2 * 3), 3)); g.setIndex(idx);
    this.uniforms = { uTime: u(0), uOpen: u(0), uFade: u(1), uSeed: u(0), uBreath: u(0), uDeep: u(0.42), uSky: u(new THREE.Color()), uSun: u(new THREE.Color()) };
    const mesh = (geometry: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, order: number): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> => { const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uniforms })); m.renderOrder = order; m.frustumCulled = false; this.object.add(m); return m; };
    this.meshes = [mesh(new THREE.CircleGeometry(1, 40), CORE_VERT, CORE, 6), mesh(g, VERT, FRAG, 7)]; this.object.visible = false;
  }
  /** Merkezi `at`te, ağzı `face` yönüne bakar; `radius` dış dudak, m. */
  place(at: THREE.Vector3, face: THREE.Vector3, radius: number, seed: number): void { this.object.position.copy(at); this.object.lookAt(this.front.copy(at).add(face)); this.object.scale.setScalar(radius); this.uniforms.uSeed!.value = (seed * 1.71) % 19; this.uniforms.uTime!.value = 0; this.object.visible = true; }
  light(a: Air): void { this.uniforms.uSky!.value.copy(a.sky); this.uniforms.uSun!.value.copy(a.sun); }
  update(dt: number): void { const u = this.uniforms; u.uTime!.value += dt; u.uOpen!.value = this.open; u.uFade!.value = this.fade; u.uBreath!.value = this.breath; }
  clear(): void { this.object.visible = false; this.open = this.breath = 0; this.fade = 1; }
  dispose(): void { this.object.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); } }
}
