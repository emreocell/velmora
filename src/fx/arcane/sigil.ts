/** Yere fırçayla çizilen büyük mühür. Ateş: iç içe halkalar, dönen çiçek, dışa savrulan kuyruklar. Buz: altı kollu dallanan kırağı. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';
import { GroundDisc, discMesh } from '../bolt/ground-disc';
import type { Part } from '../lanes';
import { NOISE2 } from '../particles/glsl';
import { FIRE_RAMP, ICE_RAMP } from './leaf-paint';

export type SigilKind = 'fire' | 'ice';

/** `line` bir çizgiyi kıllı fırçaya çevirir: d uzaklık, run boyunca yer, w yarı en. Sonuç 0..1 ton. */
const HEAD = /* glsl */ `
uniform float uRadius, uTime, uDraw, uPower, uSeed; varying vec2 vP; ${NOISE2}
const float TAU = 6.28318;
float line(float d, float run, float w, float s) {
  float press = .45 + .85 * noise2(vec2(run * 1.6 + s, s)), x = d / (w * press), hair = noise2(vec2(run * .9 + s, x * 4.5 + s)) * .7 + noise2(vec2(run * 2.2 + s, x * 11.)) * .3;
  return smoothstep(1., .7, abs(x) + (hair - .5) * 1.2) * (.42 + .62 * smoothstep(.7, .05, abs(x + .3) + (hair - .5) * .5)) * smoothstep(.12, .3, press - .35 + hair * .35);
}
/** Halka: a0'dan başlayıp uDraw ile döner, ucu incelir */
float ring(vec2 p, vec2 off, float R, float w, float a0, float span, float s) {
  vec2 q = p - off; float a = atan(q.y, q.x), k = fract((a - a0) / TAU) * TAU, end = span * smoothstep(0., 1., uDraw); float thin = smoothstep(0., .9, k) * smoothstep(end + .02, end - .7, k);
  return line(length(q) - R, k * R * 14., w * (.25 + .75 * thin), s) * step(k, end);
}`;

const PAINT: Record<SigilKind, string> = {
  fire: /* glsl */ `${FIRE_RAMP}
float petals(vec2 p, float n, float R, float swirl, float w, float s) {
  float r = length(p), a = atan(p.y, p.x) + r * swirl, k = abs(cos(a * n * .5)), shape = R * pow(k, .55), slope = R * .55 * pow(k, -.45) * n * .5 * sin(a * n * .5);
  return line((r - shape) / sqrt(1. + min(slope * slope / max(r * r, .002), 30.)), r * 20. + floor(a * n / TAU), w * (.45 + 1.7 * sin(min(r / R, 1.) * 2.9)), s) * step(.03, r);
}
void main() {
  vec2 p = vP / uRadius; float r = length(p), a = atan(p.y, p.x), t = 0., turn = uTime * .22, cs = cos(turn), sn = sin(turn); vec2 q = mat2(cs, -sn, sn, cs) * p;
  t = max(t, ring(p, vec2(.0), .70, .034, .3, 6.1, uSeed)); t = max(t, ring(p, vec2(.012, -.008), .64, .016, 2.4, 5.9, uSeed + 3.)); t = max(t, .8 * ring(p, vec2(-.01, .012), .755, .010, 4.4, 4.6, uSeed + 5.));
  t = max(t, ring(p, vec2(.07 * cs, .07 * sn), .46, .026, 1. - turn, 5., uSeed + 7.)); t = max(t, .85 * ring(p, vec2(-.05 * sn, .05 * cs), .235, .016, 3. + turn, 5.6, uSeed + 9.));
  float bloom = smoothstep(.35, .95, uDraw), inner = smoothstep(bloom * .5 + .02, bloom * .5 - .05, r); t = max(t, petals(q, 8., .39, 2.2, .011, uSeed + 11.) * inner); t = max(t, .9 * petals(q, 5., .17, -4., .008, uSeed + 13.) * inner);
  float cell = TAU / 8., b = mod(a + turn * .5, cell) - cell * .5; vec2 g = vec2(r - .57, b * .57); float gem = abs(g.x) * .55 + abs(g.y); t = max(t, line(gem - .026, a * 9., .010, uSeed + 17.) * step(.3, uDraw)); // baklavalar
  float arms = 9., lap = a * arms / TAU - (r - .7) * 7. - uTime * .35, id = floor(lap), wob = noise2(vec2(r * 9. - uTime * 2.2, id * 7.)), arc = abs(fract(lap) - .5 + (wob - .5) * .35), reach = .77 + .22 * hash21(vec2(id, uSeed)), out_ = (r - .69) / (reach - .69); // dışa savrulan alev kuyrukları
  float tail = smoothstep(.3, .05, arc / max(1. - out_, .05) + (noise2(vec2(a * 40., r * 16. - uTime * 3.)) - .5) * .5) * step(.69, r) * step(out_, 1.) * smoothstep(.5, 1., uDraw); t = max(t, tail * (.95 - .55 * out_));
  float core = exp(-r * 17.) * 1.5 * smoothstep(0., .3, uDraw); t = max(t, core + exp(-r * 6.) * noise2(vec2(a * 9., r * 9. - uTime * 2.)) * .5 * bloom);
  float seam = 1. - abs(noise2(vP * 1.9 + uSeed) * 2. - 1.), floor_ = smoothstep(.74, .5, r) * smoothstep(0., .5, uDraw); float show = min(uPower * 1.4, 1.); vec3 c = fireRamp(min(t, 1.15) * (.6 + .4 * show)) * smoothstep(.02, .3, t) * show * (.75 + .25 * uPower);
  float around = noise2(vP * 1.3 + uSeed) * .4 + .6; vec3 bed = vec3(.055, .016, .010) + vec3(.62, .12, .015) * (smoothstep(.84, .99, seam) * .8 + .16 * around) * uPower; float shade = floor_ * .68 * around * min(uPower * 1.5, 1.), lit = clamp(t * 1.5, 0., 1.) * min(uPower * 1.4, 1.);
  gl_FragColor = vec4(c * min(t * 1.6, 1.) + bed * shade * (1. - lit), max(shade * (1. - lit), lit * .82)) * smoothstep(1., .94, r);`,
  ice: /* glsl */ `${ICE_RAMP}
void main() {
  vec2 p = vP / uRadius; float r = length(p), a = atan(p.y, p.x) + uSeed, cell = TAU / 6., id = floor(a / cell), b = abs(mod(a, cell) - cell * .5), t = 0., go = uDraw * 1.02; vec2 q = vec2(cos(b), sin(b)) * r; // q.x kol boyunca
  float open = smoothstep(go, go - .05, r); t = max(t, line(q.y, q.x * 12. + id, .013 * (1.1 - r), uSeed) * step(q.x, .93));
  for (int i = 0; i < 6; i++) { float at = .14 + float(i) * .13, size = .19 * (1. - at * .55) * (i == 2 || i == 4 ? 1.25 : .7); vec2 d = q - vec2(at, 0.); float along = dot(d, vec2(.5, .866)), off = dot(d, vec2(-.866, .5)); t = max(t, line(off, along * 16. + float(i) + id, .0085 * (1.1 - along / size * .7), uSeed + float(i)) * step(0., along) * step(along, size));
    vec2 e = d - vec2(.5, .866) * size * .55; float al = e.x, of = e.y; t = max(t, .8 * line(of, al * 18., .005, uSeed + 9.) * step(0., al) * step(al, size * .5)); }
  float hex = r * cos(b); t = max(t, line(q.x - .235, q.y * 14. + id, .009, uSeed + 20.) * .9); t = max(t, line(q.x - .5, q.y * 12. + id, .007, uSeed + 23.) * step(.05, q.y)); t = max(t, .8 * line(q.x * .9 + q.y * .5 - .72, q.y * 12. + id, .007, uSeed + 26.));
  float fern = 1. - abs(noise2(vec2(a * 9. + r * 4., r * 9.)) * 2. - 1.), barb = 1. - abs(noise2(vP * 2.2 + fern) * 2. - 1.), veil = smoothstep(.55, 1., fern * .5 + barb * .6); t = max(t * open, veil * .42 * open) ; t += exp(-r * 13.) * 1.2 * smoothstep(0., .2, uDraw);
  float front = smoothstep(.07, 0., abs(r - go)) * step(r, 1.) * (1. - smoothstep(.85, 1., uDraw)); t += front * (.4 + .6 * barb);
  float bed = open * smoothstep(1., .6, r) * .62 * (.6 + .4 * noise2(vP * 1.1)), lit = clamp(t * 1.4, 0., 1.), show = min(uPower * 1.4, 1.); vec3 c = iceRamp(min(t, 1.1)) * (.35 + .65 * uPower);
  gl_FragColor = vec4(c * lit * show + iceRamp(.27) * .8 * bed * (1. - lit) * show, max(bed * (1. - lit), lit * .85) * show) * smoothstep(1., .93, r);`,
};

const LIFT = 0.07;

export class Sigil implements Part {
  readonly object: THREE.Mesh;
  /** Çizilme 0..1 ve parlaklık */
  draw = 0; power = 0;
  private readonly disc: GroundDisc;
  private readonly material: THREE.ShaderMaterial;

  constructor(kind: SigilKind, readonly radius: number) {
    this.disc = new GroundDisc(radius, 18, 60); const num = (value = 0): THREE.IUniform => ({ value });
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${HEAD}${PAINT[kind]}
  #include <colorspace_fragment>
}`,
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, uniforms: { uRadius: num(radius), uTime: num(), uDraw: num(), uPower: num(), uSeed: num() },
    });
    this.object = discMesh(this.disc, this.material, 4);
  }
  place(terrain: Terrain, x: number, z: number, seed: number): void { this.disc.fit(terrain, x, z, LIFT); this.object.position.set(x, 0, z); this.material.uniforms.uSeed!.value = (seed * 3.7) % 17; }
  update(dt: number): void { const u = this.material.uniforms; u.uTime!.value += dt; u.uDraw!.value = this.draw; u.uPower!.value = this.power; this.object.visible = this.power > 0.004 && this.draw > 0; }
  clear(): void { this.draw = this.power = 0; this.material.uniforms.uTime!.value = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.disc.dispose(); this.material.dispose(); }
}
