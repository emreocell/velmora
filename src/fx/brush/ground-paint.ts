/** Yere sürülen büyük izler: dönerek yatmış ot, yıldız biçimli kor yarık, iç içe ışık halkası. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';
import { GroundDisc, discMesh } from '../bolt/ground-disc';
import type { Air, Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';

export type GroundKind = 'swirl' | 'mown' | 'star' | 'halo';

/** Her biri `tone`, `heat` ve `a` üretir. p metre, r yarıçapa oran, ring(s,k) dikişsiz açısal gürültü. */
const PAINT: Record<GroundKind, string> = {
  swirl: /* glsl */ `
    float s = ang - log(r + .06) * 2.2 + uSeed, rib = ring(s, 13., r * 3.) * .55 + ring(s * 1., 34., r * 7.) * .45, edge = uGrow * (.86 + .3 * ring(s, 3., 0.)) - r;
    a = smoothstep(0., .22, edge) * smoothstep(.30, .52, rib + .12) * .8 * smoothstep(.02, .1, r); tone = mix(vec3(.13, .085, .06), vec3(.80, .66, .36), smoothstep(.42, .66, rib));
    heat = uGlow * uTint * smoothstep(.62, .75, rib) * smoothstep(.8, .1, r) * a;`,
  mown: /* glsl */ `
    float m = r * uRadius, wob = ring(ang, 5., 0.) * .9, lap = (m + wob) / 1.5 - ang / 6.2831853, band = abs(fract(lap) - .5) * 2., thin = ring(ang, 16., m * 14. + wob * 4.), blade = ring(ang - m * .4, 70., m * 52.) * .6 + ring(ang + m * .3, 40., m * 34.) * .4, tuft = noise2(p * 2.1 + uSeed);
    float edge = uGrow * (.8 + .4 * ring(ang, 7., 3.)) - r, lane = smoothstep(.75, .25, band + (thin - .5) * .7), grain = thin * .3 + blade * .7;
    a = smoothstep(0., .16, edge) * smoothstep(1., .62, r + (tuft - .5) * .3) * mix(.12, .88, lane) * smoothstep(.2, .5, grain + lane * .3); tone = mix(vec3(.13, .13, .04), vec3(.40, .42, .12), smoothstep(.36, .55, grain)); tone = mix(tone, vec3(.60, .55, .22), smoothstep(.54, .66, grain) * lane);
    tone = mix(tone, vec3(.30, .20, .11) * (.7 + .6 * blade), smoothstep(.8, 1., lane) * smoothstep(.6, .4, tuft) * .7); heat = uGlow * uTint * a * smoothstep(.5, .75, grain);`,
  star: /* glsl */ `
    float wob = (noise2(p * 1.4 + uSeed) - .5) * .5 + (noise2(p * 4.7) - .5) * .16, k = (ang + wob * .6 / (.35 + r)) * uArms / 6.2831853 + uSeed, cell = floor(k), off = abs(fract(k) - .5), len = uGrow * (.5 + .5 * hash21(vec2(mod(cell, uArms), uSeed)));
    float far = off * 6.2831853 / uArms * r * uRadius, w = .34 * (1. - r / max(len, .01)) * (.5 + .9 * noise2(p * 2.6 + uSeed)); float crack = smoothstep(w, w * .5, far) * step(r, len), hub = smoothstep(.22, .05, r + wob * .3) * smoothstep(0., .2, uGrow);
    float twig = smoothstep(.09, .02, abs(noise2(p * 1.1 + uSeed * 3.) - .5)) * smoothstep(len, len * .5, r) * smoothstep(1.6, .2, far), hot = max(max(crack, hub), twig * .7), char_ = smoothstep(w * 3.4 + .25, w * .6, far + wob) * smoothstep(len * 1.1, len * .8, r);
    a = max(hot, max(char_, hub) * .82); tone = mix(vec3(.10, .07, .10), vec3(.025, .015, .035), crack); float beat = .75 + .5 * noise2(p * 1.8 - uTime * 1.4);
    heat = uGlow * beat * (uTint * smoothstep(0., .7, hot) + vec3(1.6, 1.3, .8) * smoothstep(.55, 1., hot) * smoothstep(w * .5, 0., far - hub));`,
  halo: /* glsl */ `
    float turn = uTime * .9, d1 = abs(r - .92 * uGrow), d2 = abs(r - .70 * uGrow), d3 = abs(r - .42 * uGrow), n = ring(ang + turn, 12., r * 9.), m = ring(ang - turn * 1.4, 30., r * 14.);
    float wide1 = .2 + .8 * ring(ang + turn, 5., 1.), wide2 = .2 + .8 * ring(ang - turn, 7., 4.), kil = ring(ang + turn, 14., r * 90.) * .6 + ring(ang - turn, 40., r * 160.) * .4; // fırça kılları halka boyunca kopar
    float line = smoothstep(.10 * wide1, .01, d1) * smoothstep(.36, .56, kil + wide1 * .25) + smoothstep(.06 * wide2, .005, d2) * smoothstep(.34, .5, kil + wide2 * .2) + smoothstep(.075 * wide1, .01, d3) * smoothstep(.40, .56, kil + m * .2);
    a = clamp(line, 0., 1.) * (.5 + .5 * smoothstep(.2, .5, n)); tone = uTint * vec3(.5, .24, .1); heat = uGlow * a * mix(uTint * vec3(.7, .42, .2), uTint * vec3(1.2, 1.05, .8), smoothstep(.45, .7, kil)) + uGlow * uTint * vec3(.2, .11, .04) * smoothstep(1., .1, r) * smoothstep(.0, .5, uGrow);`,
};
const frag = (kind: GroundKind): string => /* glsl */ `
uniform float uRadius, uGrow, uFade, uGlow, uSeed, uTime, uArms; uniform vec3 uSun, uSky, uSunDir, uTint; varying vec2 vP;
${NOISE2}
float ring(float s, float k, float y) { return noise2(vec2(cos(s), sin(s)) * k * .5 + vec2(y, uSeed + y * .3)); }
void main() {
  vec2 p = vP; float r = length(p) / uRadius, ang = atan(p.y, p.x), a = 0.; vec3 tone = vec3(0.), heat = vec3(0.);
  ${PAINT[kind]}
  vec3 light = uSky * 1.1 + uSun * (.18 + .75 * max(uSunDir.y, 0.)); float rim = smoothstep(1., .88, r) * uFade; a *= rim;
  gl_FragColor = vec4(tone * light * a + heat * rim, a);
  #include <colorspace_fragment>
}`;
const LIFT = 0.07;

export class GroundPaint implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yayılma, görünürlük; ışık */
  grow = 0; fade = 1; glow = 0;
  private readonly disc: GroundDisc;
  private readonly material: THREE.ShaderMaterial;

  constructor(kind: GroundKind, radius: number, tint: THREE.ColorRepresentation, heat = 1, arms = 9) {
    this.disc = new GroundDisc(radius, 18, 56); const num = (value = 0): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({
      fragmentShader: frag(kind), vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uRadius: num(radius), uGrow: num(), uFade: num(), uGlow: num(), uSeed: num(), uTime: num(), uArms: num(arms), uTint: { value: new THREE.Color(tint).multiplyScalar(heat) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = discMesh(this.disc, this.material, 1);
  }
  place(terrain: Terrain, x: number, z: number, seed: number): void { this.disc.fit(terrain, x, z, LIFT); this.object.position.set(x, 0, z); this.material.uniforms.uSeed!.value = (seed * 7.31) % 61; }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.fade > 0.002; u.uGrow!.value = this.grow; u.uFade!.value = this.fade; u.uGlow!.value = this.glow; u.uTime!.value += dt; }
  clear(): void { this.grow = this.glow = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.disc.dispose(); this.material.dispose(); }
}
