/** Kameraya dönük boyanmış ışıklar: bedenin ardındaki hale, silah ağzı, patlayan yıldız, açılan çiçek. */
import * as THREE from 'three';
import type { Part } from '../../fx/lanes';
import { NOISE2 } from '../../fx/particles/glsl';
import type { Act } from '../act';
import { HEAT, dye, toneOf, toneUniforms } from './palette';

/** `star` phase: 0..1 içe çöker, 1..2 patlar; `bloom` phase: 0..1 açılır, 1..2 dağılır; `well` phase: 0..1 çevresindeki akıntı hızlanır; `planet` phase: 0..1 doğar, 1..2 içine çöker; ötekilerde phase kullanılmaz. */
export type OrbKind = 'halo' | 'tip' | 'star' | 'bloom' | 'well' | 'planet';

/** Hepsi `r` (0..1), `way`, `h` (ısı), `cover` ve `ink` kullanır; `deep` mürekkebi karartır. */
const BODY: Record<OrbKind, string> = {
  halo: /* glsl */ `
  float ray = noise2(way * 7. + uSeed) * .6 + noise2(way * 19. - uSeed + r * 1.3) * .4, brush = fbm2(vec2(atan(q.y, q.x) * 5., r * 3. - uTime * .9) + uSeed);
  float fall = exp(-r * r * (3.2 + 5. * (1. - ray))) * smoothstep(1., .55, r);
  h = fall * (.42 + .75 * brush); cover = h * .32;`,
  tip: /* glsl */ `
  float a = atan(q.y, q.x) + uSpin, spike = pow(abs(cos(a * 2.)), 26.) * .8 + pow(abs(cos(a * 1.5 + 1.1)), 40.) * .55, ray = noise2(way * 11. + uSeed + floor(uTime * 14.));
  h = exp(-r * r * 60.) * 1.9 + exp(-r * 6.5) * (.3 + .6 * ray) + spike * exp(-r * 5.5) * 1.5; h *= smoothstep(1., .6, r); cover = min(h, 1.) * .5;`,
  star: /* glsl */ `
  float fold = min(uPhase, 1.), open = max(uPhase - 1., 0.), burst = 1. - exp(-open * 5.), a = atan(q.y, q.x) + uSpin + (1. - fold) * r * 3. + (1. - r) * .25 * fold;
  vec2 dir = vec2(cos(a), sin(a)); float limb = noise2(dir * 3.1 + uSeed), hair = noise2(dir * 17. + vec2(r * 1.2, uSeed)), thin = noise2(dir * 46. + r * 2.);
  float point = pow(abs(cos(a * 4.)), 5.) * .6 + pow(abs(cos(a * 2.5 + 1.)), 9.) * .5; // eşit olmayan uçlar
  float reach = mix(mix(.95, .3, fold), .42 + .58 * burst, step(1., uPhase)) * (.34 + .5 * point + .36 * limb), d = r / max(reach, .02);
  float body = smoothstep(1.05, .35, d + (hair - .5) * .75), rip = smoothstep(.22, .55, hair * .6 + thin * .4 + .42 * (1. - d) + .1 - open * .5);
  float core = exp(-r * r / (.004 + .03 * fold - .012 * burst)) * (1.6 - open), past = step(1., uPhase);
  float ringAt = burst * .8, ring = smoothstep(.03, .0, abs(r - ringAt - (limb - .5) * .12)) * smoothstep(.38, .6, noise2(dir * 4. + 7.)) * step(1., uPhase) * smoothstep(.4, .05, open) * (.5 + hair);
  h = body * rip * (1.25 - d * .85 - past * (.3 + (.5 - thin) * .9)) + core + ring * .8; cover = clamp(body * rip + core + ring, 0., 1.);
  ink = smoothstep(.62, .95, d) * body * rip * smoothstep(.45, .65, limb) * step(1., uPhase); float gone = 1. - smoothstep(.45, 1., open); h *= gone; cover *= gone;`,
  bloom: /* glsl */ `
  float open = min(uPhase, 1.), late = max(uPhase - 1., 0.), a = atan(q.y, q.x) + uSpin + r * .9;
  for (int i = 0; i < 2; i++) { // iki kat yaprak: arkada geniş ve turuncu, önde dar ve ak
    float f = float(i), n = 7. - f * 2., b = a * (1. - f * 2.) + f * 1.3, cell = floor(b * n / 6.28318), local = fract(b * n / 6.28318) - .5, grow = hash21(vec2(cell, uSeed + f));
    float L = open * (.62 + .36 * grow) * (1. - f * .42), along = r / max(L, .01), petal = .5 * pow(max(sin(3.14159 * clamp(pow(along, .8), 0., 1.)), 0.), .75), hair = noise2(vec2(local * 26. + cell * 5., along * 2.2 + uSeed));
    float in01 = smoothstep(petal, petal * .55, abs(local) + (hair - .5) * .16) * step(along, 1.), rip = smoothstep(.1 + late * .75, .34 + late * .75, hair + .3 * (1. - along)), part = in01 * rip;
    h = mix(h, .42 + f * .25 + (1. - along) * .55 + (hair - .5) * .7, part); cover = max(cover, part); ink = max(ink * (1. - part), part * smoothstep(petal * .62, petal * .95, abs(local)) * smoothstep(.5, .7, hair) * (1. - f));
  }
  float core = exp(-r * r * 55.) * (1.8 - late * 1.8); h = h * cover + core; cover = clamp(cover + core, 0., 1.); h *= 1. - smoothstep(.5, 1., late);cover *= 1. - smoothstep(.5, 1., late);`,
  well: /* glsl */ `
  float a = atan(q.y, q.x) + uSpin, coil = a + 2.6 * log(r + .08) + uTime * (3. + 4. * uPhase); vec2 dir = vec2(cos(coil), sin(coil));
  float arm = noise2(dir * 2.6 + uSeed), hair = noise2(dir * 11. + r * 3.), R = .36 + .02 * noise2(way * 5. + uTime * 2.), disc = smoothstep(R, R - .035, r), out1 = max(r - R, 0.);
  float rim = smoothstep(.075, 0., abs(r - R - .015)) * (.6 + .8 * hair), arms = exp(-out1 * 4.6) * smoothstep(.3, .62, arm * .7 + hair * .3) * step(R, r) * smoothstep(1., .7, r);
  vec2 t = mat2(.94, .34, -.34, .94) * q; float e = length(vec2(t.x, t.y * 4.4)), band = smoothstep(.16, 0., abs(e - .74)) * (.45 + .8 * hair) * mix(1. - disc, 1., step(t.y, 0.)); // karanlığın önünden geçen eğik kuşak
  h = rim * 1.05 + arms * (.5 + .4 * uPhase) + band * 1.1; ink = disc * (1. - min(band * 1.4, 1.)) * (1. - rim); deep = .92 - .75 * smoothstep(.45, .75, arm) * smoothstep(.1, 1., r / R); cover = clamp(disc + rim + arms * .75 + band, 0., 1.);`,
  planet: /* glsl */ `
  float grow = min(uPhase, 1.), late = max(uPhase - 1., 0.), size = .42 * grow * (1. - .8 * late * late), R = max(size, .01), px = fwidth(r) * 1.5; vec2 s = q / R; float l = length(s), disc = smoothstep(px, -px, r - R);
  vec3 n = vec3(s, sqrt(max(1. - l * l, 0.))); vec2 b = mat2(.91, .41, -.41, .91) * n.xy; float warp = noise2(vec2(b.x * 1.6 - uTime * .5, b.y * 3.) + uSeed), band = noise2(vec2(b.y * 7. + warp * 2.4, uSeed)), brush = noise2(vec2(b.x * 3. - uTime * .6, b.y * 17. + warp * 3.));
  float lam = clamp(dot(n, vec3(-.55, .62, .56)), 0., 1.), body = .16 + lam * (.35 + .75 * band) + (brush - .5) * .3 + smoothstep(.8, 1., l) * .35 * smoothstep(.1, .5, lam), crack = smoothstep(.12, 0., abs(noise2(s * 2.3 + uSeed) - .5)) * smoothstep(0., .4, late);
  vec2 t = mat2(.91, .41, -.41, .91) * q / R; float e = length(vec2(t.x, t.y / .3)), orbit = 1. - .5 * late, lane = noise2(vec2(e * 11., uSeed)) * .7 + noise2(vec2(e * 31., atan(t.y, t.x) * 1.5)) * .3, ring = smoothstep(1.34, 1.42, e / orbit) * smoothstep(2.16, 2.06, e / orbit) * (1. - .85 * smoothstep(.05, .02, abs(e / orbit - 1.82))) * smoothstep(.16, .36, lane) * mix(1. - disc, 1., step(t.y, 0.)); // alt yarısı önden geçer
  float air = exp(-max(r - R, 0.) * 9.) * (1. - disc) * .5 * smoothstep(1., .7, r); h = mix(body * disc + crack * disc * 1.4 + air, (.2 + .75 * lane) * (.75 + .5 * smoothstep(1.5, -1.5, t.x)), ring); ink = disc * (1. - ring) * smoothstep(.34, .02, lam) * (1. - crack) * .92; cover = clamp(disc + ring * .95 + air * .6, 0., 1.) * grow;`,
};
const frag = (kind: OrbKind): string => /* glsl */ `
uniform float uPhase, uPower, uSeed, uSpin, uTime; varying vec2 vQ;
${NOISE2}${HEAT}
void main() {
  vec2 q = vQ; float r = length(q), h = 0., cover = 0., ink = 0., deep = 0.; if (r > 1.) discard; vec2 way = q / max(r, .001);
  ${BODY[kind]}
  vec3 col = heat(clamp(h * .9, 0., 1.)) * min(h, 1.4); col = mix(col, uInk * cover * (1. - deep), clamp(ink, 0., 1.));
  gl_FragColor = vec4(col * uPower, clamp(cover * min(uPower, 1.), 0., 1.));
  #include <colorspace_fragment>
}`;
/** Göze doğru çekmek ekrandaki yerini ve boyunu değiştirmez, yalnız neyin önünde duracağını değiştirir. */
const VERT = /* glsl */ `
uniform float uSize, uPull; varying vec2 vQ;
void main() {
  vQ = position.xy; vec4 v = viewMatrix * vec4(modelMatrix[3].xyz, 1.); v.xy += position.xy * uSize; v.xyz *= 1. - uPull / max(length(v.xyz), .5);
  gl_Position = projectionMatrix * v;
}`;

const ORDER: Record<OrbKind, number> = { halo: 5, tip: 20, star: 19, bloom: 19, well: 19, planet: 19 };
const DYING = 14;

export class Orb implements Part {
  readonly object: THREE.Mesh;
  private fresh = false;
  private power = 0;
  readonly material: THREE.ShaderMaterial;

  constructor(kind: OrbKind) {
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: frag(kind), transparent: true, premultipliedAlpha: true, depthWrite: false,
      uniforms: { uSize: { value: 1 }, uPull: { value: 0 }, uPhase: { value: 0 }, uPower: { value: 0 }, uSeed: { value: 0 }, uSpin: { value: 0 }, uTime: { value: 0 }, ...toneUniforms() },
    });
    this.object = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material); this.object.frustumCulled = false; this.object.renderOrder = ORDER[kind]; this.object.visible = false;
  }

  seed(seed: number): void { this.material.uniforms.uSeed!.value = seed % 53; }
  /** `size` yarıçap, m. `pull` göze yaklaşma, m; eksi ise bedenin ardına geçer. */
  show(at: THREE.Vector3, size: number, power: number, { phase = 0, spin = 0, pull = 0 } = {}): void {
    const u = this.material.uniforms; this.object.position.copy(at); u.uSize!.value = size; u.uPhase!.value = phase; u.uSpin!.value = spin; u.uPull!.value = pull; this.power = power; this.fresh = true;
  }
  update(dt: number): void {
    if (!this.fresh) this.power *= Math.exp(-dt * DYING); this.fresh = false; const u = this.material.uniforms; u.uPower!.value = this.power; u.uTime!.value += dt; this.object.visible = this.power > 0.01;
  }
  clear(): void { this.power = 0; this.fresh = this.object.visible = false; this.material.uniforms.uTime!.value = 0; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
export const orb = (a: Act, kind: OrbKind): Orb => { const o = a.take(`orb-${kind}`, () => new Orb(kind)); dye(o.material.uniforms, toneOf(a)); o.seed(a.cast.seed); return o; };
