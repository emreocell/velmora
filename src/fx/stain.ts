/** Yere yayılan boya: kırağı, yanık, kesik, eriyik. Kalıcı iz `marks` içindedir; bu, oluş anını gösterir. */
import * as THREE from 'three';
import type { Terrain } from '../contracts';
import { GroundDisc, discMesh } from './bolt/ground-disc';
import type { Air, Part } from './lanes';
import { NOISE2 } from './particles/glsl';

export type StainKind = 'frost' | 'scorch' | 'cut' | 'melt' | 'sear' | 'trail';

/** Her biri `tone` (renk), `heat` (kendi ışığı) ve `a` (örtü) üretir. p metre, r yarıçapa oran, uGrow yayılma. */
const PAINT: Record<StainKind, string> = {
  frost: /* glsl */ `
    float ang = atan(p.y, p.x), arms = noise2(vec2(ang * 3.2 + uSeed, 1.)) * .5 + noise2(vec2(ang * 9. + uSeed, r * 2.)) * .3;
    float fern = 1. - abs(noise2(vec2(ang * 17. + r * 5. + uSeed, r * 7.)) * 2. - 1.), barb = 1. - abs(noise2(p * 5. + fern * 1.5) * 2. - 1.);
    float edge = uGrow * (.55 + arms * .75) - r; a = smoothstep(0., .1, edge + (barb - .6) * .22 * r) * (.55 + .45 * smoothstep(.3, .85, fern * .6 + barb * .5));
    float pool = fbm2(p * .7 + uSeed); tone = mix(mix(vec3(.10, .16, .36), vec3(.16, .36, .50), pool), vec3(.50, .58, .70), smoothstep(.45, 1.1, fern * .55 + barb * .6 + smoothstep(.16, 0., edge) * .5)); a *= .92;
    heat = uGlow * vec3(.35, .75, 1.) * smoothstep(.1, 0., abs(edge)) * .7;`,
  scorch: /* glsl */ `
    float n = fbm2(p * 1.6 + uSeed), edge = uGrow * (.62 + .5 * n) - r; a = smoothstep(0., .26, edge) * (.62 + .4 * n);
    tone = mix(vec3(.05, .032, .05), vec3(.17, .10, .08), n); vec2 q = p * 2.6 + n * 2.; float vein = 1. - abs(noise2(q + uSeed) * 2. - 1.);
    heat = uGlow * (vec3(2.6, .72, .12) * smoothstep(.80, .98, vein) + vec3(3., 1.1, .25) * smoothstep(.09, .0, abs(edge - .02)) * noise2(p * 7.)) * a;`,
  sear: /* glsl */ ` // önünde yarım ay; +x bakış yönü
    float ang = atan(p.y, p.x), n = noise2(vec2(ang * 5. + uSeed, r * 9.)) * .6 + noise2(vec2(ang * 17., r * 22. + uSeed)) * .4, along = 1. - abs(ang) / 1.75, band = .17 * smoothstep(0., .5, along) * (.55 + .9 * n);
    float mid = abs(r - .76 - .06 * n), run = step(ang / 3.5 + .5, uGrow * 1.02); a = smoothstep(band, band * .45, mid) * run * step(0., along) * (.6 + .5 * n);
    tone = mix(vec3(.045, .028, .045), vec3(.20, .11, .08), n); float vein = smoothstep(.52, .75, noise2(vec2(ang * 24. + uSeed, r * 14.)));
    heat = uGlow * a * (vec3(2.4, .62, .10) * vein + vec3(3., 1.2, .3) * smoothstep(band * .3, 0., mid) * vein);`,
  trail: /* glsl */ ` // +x boyunca uzanan kırağı yolu
    float x = p.x / uRadius, n = noise2(vec2(p.x * 1.3, uSeed)) * .5 + noise2(p * 3.1 + uSeed) * .5, barb = 1. - abs(noise2(vec2(p.x * 3.4 - abs(p.y) * 3.2, p.y * 2.2) + uSeed) * 2. - 1.), w = (.95 + .5 * x) * (.35 + 1.1 * n);
    float edge = w - abs(p.y) + (barb - .6) * .55, run = step(x, uGrow * 2. - 1.) * smoothstep(-1., -.86, x); a = smoothstep(0., .16, edge) * run * (.5 + .5 * smoothstep(.35, .8, barb)) * .95;
    tone = mix(vec3(.20, .38, .55), vec3(.90, .96, 1.), smoothstep(.45, 1., barb * .8 + smoothstep(.4, 0., edge) * .4)); heat = uGlow * vec3(.35, .75, 1.) * smoothstep(.14, 0., abs(x - uGrow * 2. + 1.)) * .8 * a;`,
  cut: /* glsl */ `
    float x = p.x / uRadius, w = .055 * (1. - x * x) * (.7 + .6 * noise2(vec2(p.x * 3., uSeed))), d = abs(p.y / uRadius + .012 * sin(x * 3. + uSeed)); float run = step(x, uGrow * 2. - 1.);
    float groove = smoothstep(w, w * .45, d), lip = smoothstep(w * 3.4, w, d + (noise2(p * 8.) - .5) * w * 2.); a = max(groove, lip * .75) * run;
    tone = mix(mix(vec3(.33, .22, .14), vec3(.52, .37, .22), noise2(p * vec2(4., 14.))), vec3(.06, .04, .06), groove); heat = uGlow * uTint * smoothstep(w * (.08 + .3 * noise2(vec2(p.x * 4., uSeed))), 0., d) * 1.6 * run;`,
  melt: /* glsl */ `
    float n = fbm2(p * 1.1 + uSeed), edge = uGrow * (.66 + .5 * n) - r; a = smoothstep(0., .07, edge);
    vec2 f = p * 1.5 + (n - .5) * 1.4 + vec2(uTime * .12, -uTime * .07) * uGlow; float swirl = fbm2(f * 1.4 + fbm2(f * 2.3) * 1.6), crust = smoothstep(.42, .62, swirl + (1. - uGlow) * .55 - smoothstep(.3, 0., edge) * .1);
    tone = mix(vec3(.05, .13, .15), vec3(.03, .035, .08), n) + vec3(.10, .26, .26) * pow(noise2(p * 3.1 + 5.), 4.);
    heat = mix(mix(vec3(.9, .16, .03), vec3(3.2, 1.35, .32), smoothstep(.5, .25, swirl)), vec3(3.4, 2.6, 1.3), smoothstep(.32, .2, swirl)) * (1. - crust) * uGlow + vec3(1.4, .3, .05) * crust * uGlow * .16;`,
};

const frag = (kind: StainKind): string => /* glsl */ `
uniform float uRadius, uGrow, uFade, uGlow, uSeed, uTurn, uTime; uniform vec3 uSun, uSky, uSunDir, uTint; varying vec2 vP; varying vec3 vWorld;
${NOISE2}
void main() {
  float cs = cos(uTurn), sn = sin(uTurn); vec2 p = mat2(cs, -sn, sn, cs) * vP; float r = length(p) / uRadius, a = 0.; vec3 tone = vec3(0.), heat = vec3(0.);
  ${PAINT[kind]}
  vec3 light = uSky * 1.1 + uSun * (.18 + .75 * max(uSunDir.y, 0.)); vec3 c = tone * light;
  ${kind === 'frost' || kind === 'melt' ? 'vec3 eye = normalize(vWorld - cameraPosition), face = normalize(vec3(noise2(p * 6.) - .5, 2.2, noise2(p * 6. + 9.) - .5)); c += uSun * pow(max(dot(reflect(eye, face), uSunDir), 0.), 24.) * .5;' : ''}
  a *= smoothstep(1., .9, r) * uFade; gl_FragColor = vec4((c + heat) * a, a);
  #include <colorspace_fragment>
}`;

const LIFT = 0.06;

export class Stain implements Part {
  readonly object: THREE.Mesh;
  /** 0..1 yayılma, görünürlük, kor */
  grow = 0; fade = 1; glow = 0;
  private readonly disc: GroundDisc;
  private readonly material: THREE.ShaderMaterial;

  constructor(readonly kind: StainKind, readonly radius: number, tint: THREE.ColorRepresentation = '#ff9c45') {
    this.disc = new GroundDisc(radius, 16, 48); const num = (value = 0): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({
      fragmentShader: frag(kind), vertexShader: 'varying vec2 vP; varying vec3 vWorld; void main() { vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { uRadius: num(radius), uGrow: num(), uFade: num(), uGlow: num(), uSeed: num(), uTurn: num(), uTime: num(), uTint: { value: new THREE.Color(tint) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) } },
    });
    this.object = discMesh(this.disc, this.material, 1);
  }

  place(terrain: Terrain, x: number, z: number, seed: number, turn = 0): void {
    this.disc.fit(terrain, x, z, LIFT); this.object.position.set(x, 0, z); const u = this.material.uniforms; u.uSeed!.value = (seed * 7.31) % 61; u.uTurn!.value = turn;
  }

  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void {
    const u = this.material.uniforms; this.object.visible = this.grow > 0.001 && this.fade > 0.002;
    u.uGrow!.value = this.grow; u.uFade!.value = this.fade; u.uGlow!.value = this.glow; u.uTime!.value += dt;
  }
  clear(): void { this.grow = this.glow = 0; this.fade = 1; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.disc.dispose(); this.material.dispose(); }
}
