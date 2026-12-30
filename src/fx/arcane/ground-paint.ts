/** Büyünün yerde bıraktığı boya: `char` yaprak yaprak kavrulmuş toprak ve sönen kor, `lake` çatlaklı donmuş göl. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';
import { GroundDisc, discMesh } from '../bolt/ground-disc';
import type { Air, Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { CRACK, FIRE_RAMP, ICE_RAMP } from './leaf-paint';

export type GroundKind = 'char' | 'lake' | 'furrow';
/** Yarığın yayı: yarıçap payı, bakış yönüne göre başladığı açı ve süpürdüğü açı */
export const FURROW = { ring: 0.74, from: -2.3, sweep: 3.3 } as const;

/** Her biri tone (güneş alan renk), heat (kendi ışığı) ve a (örtü) yazar. */
const PAINT: Record<GroundKind, string> = {
  char: /* glsl */ `
  vec2 rim = vec2(cos(a), sin(a)); float lobe = noise2(rim * 3.1 + uSeed) * .6 + noise2(rim * 9. + uSeed) * .4, fiber = noise2(vec2(a * 11. + noise2(p * 1.2) * 1.6, r * 2.2 + uSeed)) * .6 + noise2(vec2(a * 31. + noise2(p * 2.) * 2., r * 4.)) * .4;
  fiber = mix(fiber, noise2(p * 3.) * .6 + noise2(p * 7.) * .4, max(smoothstep(2.9, 3.14, abs(a)), smoothstep(.62, .2, r))); // açı dikişi ve göbekteki ışınlar örtülür
  float reach = uGrow * (.52 + .5 * lobe), edge = reach - r + (fiber - .5) * .3; cover = smoothstep(.0, .3, edge) * (.72 + .28 * fiber);
  float ash = smoothstep(.5, .8, noise2(p * 1.7 + 4.) * .6 + fiber * .4) * smoothstep(.0, .5, edge); tone = mix(vec3(.022, .017, .020), vec3(.088, .064, .050), fiber); tone = mix(tone, vec3(.24, .20, .21), ash * .7);
  float beat = .65 + .35 * noise2(p * .8 + uTime * .7), grain = noise2(p * 9. + uSeed) * noise2(p * 4.3), coal = smoothstep(.34, .62, grain) * smoothstep(.9, .3, r / max(reach, .1)), lip = smoothstep(.09, .0, abs(edge - .1)) * smoothstep(.45, .75, noise2(p * 3.3 + uTime * .2));
  float seam = smoothstep(.93, 1., 1. - abs(noise2(p * vec2(1.3, 1.3) + fiber * .7) * 2. - 1.)) * smoothstep(.55, .1, r); heat = fireRamp(clamp((coal * .8 + lip * .9 + seam * .75) * beat * min(uGlow * 1.2, 1.1), 0., 1.05)) * smoothstep(.0, .3, uGlow * (coal + lip + seam)) * uGlow * 1.3;
  heat += vec3(.50, .12, .012) * exp(-r * 4.) * uGlow * uGlow * uGlow;`,
  lake: /* glsl */ `
  float lobe = noise2(vec2(cos(a), sin(a)) * 2.3 + uSeed) * .6 + noise2(p * 2.4 + uSeed) * .4, edge = uGrow * (.62 + .5 * lobe) - r; cover = smoothstep(.0, .12, edge + (noise2(p * 6.) - .5) * .1);
  vec2 q = p * .62 + uSeed; q += (noise2(p * 1.4) - .5) * .35; float split = crack(q), fine = crack(q * 2.6 + 3.), deep = fbm2(p * .55 + uSeed);
  float press = noise2(p * .85 + 11.), nib = noise2(p * 4.2); // çatlak kalem gibi incelip kalınlaşır, yer yer kopar
  float vein = smoothstep(.015 + .17 * press * press, .0, split) * smoothstep(.22, .5, press + (nib - .5) * .35) + .45 * smoothstep(.055, .0, fine) * smoothstep(.5, .72, noise2(p * .5) * .7 + nib * .3), rime = smoothstep(.22, .0, edge + (noise2(p * 5.) - .5) * .22), dust = smoothstep(.52, .8, fbm2(p * vec2(1.1, 2.6)));
  tone = mix(vec3(.055, .15, .36), vec3(.24, .46, .70), deep); tone = mix(tone, vec3(.62, .76, .98), clamp(rime * .8 + dust * .45 + vein * .5, 0., 1.)); heat = iceRamp(.95) * vein * uGlow * .9 + vec3(.10, .30, .62) * uGlow * smoothstep(.8, .0, r) * .6; cover *= .74 + .26 * clamp(rime + vein + dust, 0., 1.);`,
  furrow: /* glsl */ `
  float turn = mod(a - uTurn + 3.14159 - ${FURROW.from.toFixed(2)}, 6.28318) - 3.14159, along = turn / ${FURROW.sweep.toFixed(2)}, m = uRadius * ${FURROW.ring.toFixed(2)}, run = turn * m; vec2 k = vec2(run, r * uRadius - m);
  float bend = (noise2(vec2(run * .45, uSeed)) - .5) * .7, clod = noise2(p * 2.6 + uSeed) * .6 + noise2(p * 7.) * .4, d = abs(k.y - bend), wide = .75 * smoothstep(-.02, .25, along) * smoothstep(1.03, .75, along) * smoothstep(along, along + .06, uGrow * 1.07);
  float inside = wide - d + (clod - .5) * .55, scorch = wide * 2.1 - d + (noise2(p * 1.7 + 3.) - .5) * 1.1; cover = max(smoothstep(.0, .14, inside), smoothstep(.0, .9, scorch) * .62) * step(.01, wide);
  float split = crack(p * 1.5 + clod * .5), lip = smoothstep(.16, .02, abs(inside - .08)), grit = noise2(p * 11.); tone = mix(vec3(.030, .017, .015), vec3(.20, .10, .062), clod * grit * 1.6); tone = mix(tone, vec3(.30, .19, .12), lip * smoothstep(.5, .75, clod) * .8);
  float beat = .6 + .4 * noise2(p * .9 + uTime * .8), lava = smoothstep(.17, .02, split) * smoothstep(.05, .4, inside) + .55 * smoothstep(.5, .72, grit * clod * 1.9) * smoothstep(.0, .3, inside); heat = fireRamp(clamp(lava * beat * min(uGlow * 1.3, 1.1), 0., 1.05)) * smoothstep(.0, .25, lava * uGlow) * uGlow * 1.4;`,
};

const frag = (kind: GroundKind): string => /* glsl */ `
uniform float uRadius, uGrow, uFade, uGlow, uSeed, uTime, uTurn; uniform vec3 uSun, uSky, uSunDir; varying vec2 vP; varying vec3 vWorld;
${NOISE2}${kind === 'lake' ? ICE_RAMP : FIRE_RAMP}${CRACK}
void main() {
  vec2 p = vP; float r = length(p) / uRadius, a = atan(p.y, p.x), cover = 0.; vec3 tone = vec3(0.), heat = vec3(0.);
  ${PAINT[kind]}
  vec3 c = tone * (uSky * 1.1 + uSun * (.18 + .75 * max(uSunDir.y, 0.)));
  ${kind === 'lake' ? 'vec3 eye = normalize(vWorld - cameraPosition), face = normalize(vec3(noise2(p * 2.) - .5, 5., noise2(p * 2. + 9.) - .5)); c += uSun * pow(max(dot(reflect(eye, face), uSunDir), 0.), 60.) * .4 * noise2(p * vec2(1.3, 5.)) + uSky * vec3(.05, .13, .26) * pow(1. - abs(eye.y), 4.);' : ''}
  cover *= smoothstep(1., .92, r) * uFade; gl_FragColor = vec4((c + heat) * cover, cover);
  #include <colorspace_fragment>
}`;

const LIFT = 0.065;

export class GroundPaint implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yayılma, görünürlük, kendi ışığı */
  grow = 0; fade = 1; glow = 0;
  private readonly disc: GroundDisc;
  private readonly material: THREE.ShaderMaterial;

  constructor(kind: GroundKind, radius: number) {
    this.disc = new GroundDisc(radius, 16, 48); const num = (value = 0): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({
      fragmentShader: frag(kind), vertexShader: 'varying vec2 vP; varying vec3 vWorld; void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uRadius: num(radius), uGrow: num(), uFade: num(1), uGlow: num(), uSeed: num(), uTime: num(), uTurn: num(), uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = discMesh(this.disc, this.material, 1);
  }
  /** `turn`: yarığın baktığı yön, xz düzleminde rad */
  place(terrain: Terrain, x: number, z: number, seed: number, turn = 0): void {
    this.disc.fit(terrain, x, z, LIFT); this.object.position.set(x, 0, z); this.material.uniforms.uTurn!.value = turn; this.material.uniforms.uSeed!.value = (seed * 7.31) % 61;
  }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void {
    const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.fade > 0.002; u.uGrow!.value = this.grow; u.uFade!.value = this.fade; u.uGlow!.value = this.glow; u.uTime!.value += dt;
  }
  clear(): void { this.grow = this.glow = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.disc.dispose(); this.material.dispose(); }
}
