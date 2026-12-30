/** Yere düşen ışık: tebeşir halkaları, dışa yayılan ateşli halka ve ışıklı yarık. Araziye oturan tek disk. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';
import { GroundDisc, discMesh } from '../../fx/bolt/ground-disc';
import type { Part } from '../../fx/lanes';
import { NOISE2 } from '../../fx/particles/glsl';
import type { Act } from '../act';
import { GROUND_ART, type GroundArt } from './ground-art';
import { HEAT, dye, toneOf, toneUniforms } from './palette';

/** `chalk` phase: halkaların açıklığı 0..1; `blaze` phase: halkanın yarıçapı, m; `cleft` phase: yarığın çizilen payı 0..1. Yarık yerel x boyunca uzanır. */
export type SigilKind = 'chalk' | 'blaze' | 'cleft' | GroundArt;

const BODY: Record<SigilKind, string> = {
  ...GROUND_ART,
  chalk: /* glsl */ `
  float open = uPhase * uEdge * .8, ring = 0., dirt = noise2(vP * 5.) * .6 + noise2(vP * 13.) * .4;
  for (int i = 0; i < 6; i++) { // her çizgi ayrı merkezli bir elips: kendi yerinde kopar, kalınlaşır, kurur
    float f = float(i), g = hash21(vec2(f, uSeed)), turn = uTime * (g - .35) * 1.3 + f * 2.1; vec2 c = vP - (vec2(hash21(vec2(f, uSeed + 3.)), hash21(vec2(f, uSeed + 7.))) - .5) * open * .3; float l = length(c); vec2 w = c / max(l, .001), s = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * w;
    float R = open * (1. - f * .13) * (.92 + .16 * noise2(s * 1.4 + f * 5.)), torn = noise2(s * 1.9 + f * 13.), wide = .012 + .1 * torn * torn, d = abs(l - R + (noise2(s * 9. + f) - .5) * .1);
    ring += smoothstep(wide, wide * .2, d + (dirt - .5) * .17) * smoothstep(.36, .62, torn) * (1. - f * .07) + smoothstep(.45, 0., d) * .07;
  }
  float pool = exp(-r * r / (open * open * .4 + .05)), rays = noise2(way * 15. + uSeed) * noise2(way * 34. + r * .5);
  float h = ring * (.35 + .8 * dirt) + pool * (.08 + rays * .5);
  col = heat(clamp(h * .8, 0., 1.)) * min(h * 1.1, 1.); cover = min(ring, 1.) * .6 + pool * .16; col *= smoothstep(uEdge, uEdge * .82, r); cover *= smoothstep(uEdge, uEdge * .82, r);`,
  blaze: /* glsl */ `
  float wob = (noise2(way * 2.1 + uSeed) - .5) * (.5 + uPhase * .16) + (noise2(way * 6. + uSeed) - .5) * .3, d = uPhase + wob - r; // d > 0 halkanın içi
  float curl = r * .75 - uPhase * .5; vec2 swirl = mat2(cos(curl), -sin(curl), sin(curl), cos(curl)) * way; // kıllar halkanın yönünde akar, dışa kıvrılarak kopar
  float along = noise2(way * 2.6 + vec2(r * 2.3, uSeed)), hair = noise2(way * 5. + vec2(uSeed, r * 7.)), lick = along * .45 + noise2(swirl * 9. + uSeed) * .55, thin = smoothstep(.22, .72, hair * .45 + noise2(way * 9. + vec2(r * 17., uSeed)) * .25 + noise2(swirl * 24. + r * .8) * .3), wide = .4 + uPhase * .13;
  float tongue = smoothstep(-.9 * wide * lick * 1.6, .06, d) * exp(-max(d, 0.) / (wide * (.45 + lick * 1.1)));
  float inner = 0.; for (int i = 1; i < 4; i++) { float R = uPhase * (1. - float(i) * .25), e = abs(r - R - wob * .7); inner += smoothstep(.16 + .1 * lick, .02, e + (thin - .5) * .14) * smoothstep(.34, .6, noise2(way * 3.4 + float(i) * 7.)); }
  float wake = smoothstep(0., .5, d) * exp(-max(d, 0.) * .34) * lick * thin * 1.7, heart = exp(-r * r / (.25 + uPhase * .12));
  float h = tongue * (.35 + .95 * thin) + inner * .5 + wake * .5 + heart * uPower * .6;
  col = heat(clamp(h * .62, 0., 1.)) * min(h, 1.15); cover = clamp(tongue * .95 + inner * .5 + wake * .4, 0., 1.);
  float soot = smoothstep(wide * 1.2, wide * 2.6, d) * exp(-max(d, 0.) * .5) * smoothstep(.42, .7, lick) * .5; col = mix(col, uInk, soot * (1. - min(h, 1.))); cover = max(cover, soot);
  float brim = smoothstep(uEdge, uEdge * .86, r); col *= brim; cover *= brim;`,
  cleft: /* glsl */ `
  float x = vP.x / uEdge * .5 + .5, front = uPhase * 1.04, along = smoothstep(front, front - .03, x) * smoothstep(0., .05, x), taper = sin(3.14159 * clamp(x, 0., 1.));
  float bend = (noise2(vec2(vP.x * .7, uSeed)) - .5) * .7 + (abs(fract(vP.x * .42 + noise2(vec2(vP.x * 1.3, uSeed + 4.)) * .7) - .5) - .25) * .5, y = abs(vP.y - bend);
  float wide = (.1 + .34 * taper) * (.6 + .8 * noise2(vec2(vP.x * 2.3, uSeed + 9.)));
  float side = noise2(vec2(vP.x * 2.6 + vP.y * .9 * sign(vP.y - bend), uSeed + 2.)), limb = noise2(vec2(vP.x * 7. + vP.y * 1.5, uSeed));
  float gash = smoothstep(wide, wide * .35, y), burn = exp(-max(y - wide, 0.) / (.18 + 1.1 * side * side)) * (.45 + limb * .9), lit = exp(-y * .9) * .3;
  float h = gash * .62 + smoothstep(wide * .4, 0., y) * .75 + burn * .6 * (1. - gash * .6) + lit; col = heat(clamp(h * .86, 0., 1.)) * min(h, 1.35); cover = clamp(gash + burn * .7 + lit * .4, 0., 1.);
  float rim = smoothstep(.1, .0, abs(y - wide * 1.9 - side * .3)) * smoothstep(.45, .7, limb) * .9; col = mix(col, uInk, rim); cover = max(cover, rim);
  col *= along; cover *= along;`,
};
const frag = (kind: SigilKind): string => /* glsl */ `
uniform float uPhase, uPower, uSeed, uEdge, uTime; varying vec2 vP;
${NOISE2}${HEAT}
void main() {
  float r = length(vP), cover = 0.; vec2 way = vP / max(r, .001); vec3 col = vec3(0.); float grain = fbm2(vP * 6. + uSeed);
  ${BODY[kind]}
  gl_FragColor = vec4(col * uPower, clamp(cover * min(uPower, 1.), 0., 1.));
  #include <colorspace_fragment>
}`;

/** Ot diplerinin üstünde kalsın diye yerden yükseklik, m */
const LIFT: Record<SigilKind, number> = { night: 0.14, chalk: 0.16, seal: 0.18, blaze: 0.22, cleft: 0.24, rays: 0.24 };
const RINGS = 24;
const SPOKES = 56;
/** Kare yazılmazsa (iptal) ışığın sönme hızı, 1/sn */
const DYING = 14;

export class Sigil implements Part {
  readonly object: THREE.Mesh;
  phase = 0;
  power = 0;
  private fresh = false;
  private readonly disc: GroundDisc;
  readonly material: THREE.ShaderMaterial;

  constructor(readonly kind: SigilKind, readonly radius: number) {
    this.disc = new GroundDisc(radius, RINGS, SPOKES);
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'uniform float uTurn; varying vec2 vP; void main() { float c = cos(uTurn), s = sin(uTurn); vP = vec2(c * position.x + s * position.z, c * position.z - s * position.x); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: frag(kind),
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { uPhase: { value: 0 }, uPower: { value: 0 }, uSeed: { value: 0 }, uTurn: { value: 0 }, uEdge: { value: radius }, uTime: { value: 0 }, ...toneUniforms() },
    });
    this.object = discMesh(this.disc, this.material, 4);
  }

  /** `turn`: yerel x ekseninin yöneldiği açı */
  place(terrain: Terrain, x: number, z: number, seed: number, turn = 0): void { this.disc.fit(terrain, x, z, LIFT[this.kind]); this.object.position.set(x, 0, z); this.material.uniforms.uSeed!.value = seed % 61; this.material.uniforms.uTurn!.value = turn; }
  show(phase: number, power: number): void { this.phase = phase; this.power = power; this.fresh = true; }
  update(dt: number): void {
    if (!this.fresh) this.power *= Math.exp(-dt * DYING); this.fresh = false;
    const u = this.material.uniforms; u.uPhase!.value = this.phase; u.uPower!.value = this.power; u.uTime!.value += dt; this.object.visible = this.power > 0.01;
  }
  clear(): void { this.phase = this.power = 0; this.fresh = this.object.visible = false; this.material.uniforms.uTime!.value = 0; }
  dispose(): void { this.object.removeFromParent(); this.disc.dispose(); this.material.dispose(); }
}
/** `most`: yarıçap vuruşa göre değişiyorsa alabileceği en büyük değer; disk onunla kurulur ki havuz oyunda büyümesin. */
export const sigil = (a: Act, kind: SigilKind, radius: number, most = radius): Sigil => { const s = a.take(`sigil-${kind}-${most}`, () => new Sigil(kind, most)); s.material.uniforms.uEdge!.value = radius; dye(s.material.uniforms, toneOf(a)); return s; };
