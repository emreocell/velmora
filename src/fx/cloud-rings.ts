/** Halka halka açılan bulut tabanı: her halka sırayla dışa itilir, aradan yıldızlı koyu gök görünür. Tek düzlem, tek çağrı. */
import * as THREE from 'three';
import type { Air, Part } from './lanes';
import { NOISE2 } from './particles/glsl';

/** Halkaların dış yarıçapları, bütünün oranı */
export const RING_EDGES = [0.1, 0.21, 0.35, 0.52] as const;

const FRAG = /* glsl */ `
uniform float uTime, uFade, uStar; uniform vec4 uOpen; uniform vec3 uSun, uSky, uSunDir; uniform vec2 uSunSide; varying vec2 vP; varying vec3 vWorld;
${NOISE2}
float puff(vec2 p) { return fbm2(p) * .68 + noise2(p * 7.3 + 3.) * .2 + noise2(p * 17.) * .12; }
void main() {
  float r = length(vP), ang = atan(vP.y, vP.x); if (r > 1.) discard;
  float turn = uTime * .05 * (1.4 - r); vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * vP, warp = vec2(fbm2(q * 5. + 2.), fbm2(q * 5. + 7.)) - .5;
  vec2 flow = q * vec2(5.2) + warp * 1.5; float n = puff(flow), low = puff(flow + uSunSide * .34), curl = fbm2(q * 17. + warp * 5.);
  float wob = (noise2(vec2(cos(ang), sin(ang)) * 1.7 + 5.) - .5) * .07 + (n - .5) * .13 + (curl - .5) * .07, hole = 0., lip = 0., rr = r + wob * (.22 + r); // dudaklar yumru yumru
  float prev = 0.; float edges[4]; edges[0] = ${RING_EDGES[0]}; edges[1] = ${RING_EDGES[1]}; edges[2] = ${RING_EDGES[2]}; edges[3] = ${RING_EDGES[3]};
  for (int i = 0; i < 4; i++) { // her halkanın içi oyulur, dışında kabarık bir bulut dudağı kalır
    float open = uOpen[i], e = edges[i], w = (e - prev) * .66 * open, mid = mix(prev + .015, e, .42), d = i == 0 ? rr - e * .7 * open : abs(rr - mid) - w * .5;
    hole = max(hole, smoothstep(.008, -.008, d) * step(.01, open)); lip = max(lip, exp(-abs(d) * mix(60., 24., e * 2.)) * open); prev = e;
  }
  float dense = smoothstep(.22, .46, n + lip * .3 - hole * 1.6 + .16);
  float lit = clamp((n - low) * 1.7 + .30 + lip * .36 + (curl - .5) * .5, 0., 1.), brush = noise2(vec2(ang * 40. * r + n * 3., r * 60. + warp.x * 6.));
  vec3 body = mix(vec3(.085, .065, .19), vec3(.30, .20, .40), smoothstep(.05, .5, lit + (brush - .5) * .16)); body = mix(body, vec3(.66, .42, .47), smoothstep(.42, .74, lit + (brush - .5) * .2)); body = mix(body, vec3(1.05, .74, .46), smoothstep(.7, 1.02, lit + (brush - .5) * .2)); // mordan güle, gülden sıcağa boya
  vec3 c = body * (uSky * .7 + uSun * .34);
  vec2 cell = floor(vP * 120.), at = fract(vP * 120.) - .5; float seed = hash21(cell), big = pow(fract(seed * 91.), 4.); at += (vec2(fract(seed * 37.), fract(seed * 53.)) - .5) * .6; float star = step(.90, seed) * smoothstep(.07 + .2 * big, .0, length(at)) * (.35 + .9 * big) * (.7 + .3 * sin(uTime * 3. + seed * 90.));
  float milk = smoothstep(.45, .8, fbm2(q * 6. + 11.) * (1.1 - r * .5)); vec3 deep = mix(vec3(.004, .005, .028), vec3(.022, .018, .085), smoothstep(.0, .55, r)) + vec3(.05, .035, .12) * milk + vec3(.8, .85, 1.) * star * 1.5; // aradan görünen gece
  float heart = uStar * (exp(-r * 95.) * 2.4 + exp(-r * 16.) * .22); deep += vec3(1., .82, .5) * heart; c += vec3(1., .75, .42) * uStar * lip * .3 * exp(-r * 5.);
  float in_ = hole * (1. - dense), rim = smoothstep(1., .55, r + (n - .5) * .5) , a = max(dense * rim, in_ * .94) * uFade;
  gl_FragColor = vec4(mix(deep, c, dense) * a, a);
  #include <colorspace_fragment>
}`;

export class CloudRings implements Part {
  readonly object: THREE.Mesh;
  /** Her halkanın açıklığı, 0..1 */
  readonly open = new THREE.Vector4();
  /** Görünürlük ve ortadaki yıldız */
  fade = 0; star = 0;
  private readonly material: THREE.ShaderMaterial;

  constructor(radius: number) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vP; varying vec3 vWorld; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uFade: { value: 0 }, uStar: { value: 0 }, uOpen: { value: this.open }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunSide: { value: new THREE.Vector2(1, 0) } },
    });
    this.object = new THREE.Mesh(new THREE.CircleGeometry(1, 48), this.material); this.object.scale.setScalar(radius); this.object.rotation.x = Math.PI / 2; this.object.frustumCulled = false; this.object.renderOrder = -1;
  }

  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); u.uSunSide!.value.set(a.sunDir.x, a.sunDir.z).normalize(); }
  update(dt: number): void { const u = this.material.uniforms; u.uTime!.value += dt; u.uFade!.value = this.fade; u.uStar!.value = this.star; this.object.visible = this.fade > 0.003; }
  clear(): void { this.fade = this.star = 0; this.open.set(0, 0, 0, 0); this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
