/** Ayak altında çizgi çizgi çizilen ışık. Geometri özgündür: açık bir yay, ona yaslanan kaçık daire, teğet kirişler ve eksik çentikler. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';
import { GroundDisc, discMesh } from './ground-disc';

const FRAG = /* glsl */ `
uniform float uRadius, uDraw, uPower, uTurn, uTime; uniform vec3 uLight, uEdge;
varying vec2 vP;
const float TAU = 6.2831853;
float ink, aura, nib;
float at(float a, float b) { return clamp((uDraw - a) / (b - a), 0., 1.); }
void put(float d, float width, float on) {
  float aa = fwidth(d) + 1e-5; width *= .55;
  ink += on * smoothstep(width + aa, width - aa, d) * min(1., .35 + width * 2. / aa);
  aura += on * exp(-d * 34.);
}
void head(vec2 p, vec2 h, float t) { if (t > 0. && t < 1.) nib += exp(-dot(p - h, p - h) * 900.); }
void arc(vec2 p, vec2 c, float r, float from, float sweep, float w, float t) {
  vec2 q = p - c; float a = mod(atan(q.y, q.x) - from, TAU);
  put(abs(length(q) - r), w, step(a, sweep * t) * step(.0001, t));
  float h = from + sweep * t; head(p, c + r * vec2(cos(h), sin(h)), t);
}
void chord(vec2 p, vec2 a, vec2 b, float w, float t) {
  vec2 e = mix(a, b, t), d = e - a; float s = clamp(dot(p - a, d) / max(dot(d, d), 1e-5), 0., 1.);
  put(length(p - a - d * s), w, step(.0001, t)); head(p, e, t);
}
void main() {
  float c = cos(uTurn), s = sin(uTurn); vec2 p = mat2(c, s, -s, c) * vP / uRadius;
  ink = aura = nib = 0.;
  const vec2 OFF = vec2(.15, -.07);
  arc(p, vec2(0.), .95, .34, 5.62, .0052, at(0., .42));
  arc(p, vec2(0.), .885, 3.5, 3.3, .0026, at(.12, .5));
  arc(p, OFF, .5, 1.9, TAU, .0042, at(.3, .66));
  arc(p, OFF, .455, 5.2, 3.9, .0022, at(.42, .74));
  arc(p, vec2(-.53, .33), .15, 5.4, TAU, .0034, at(.55, .8));
  arc(p, vec2(-.05, .02), .7, 2.75, 2.2, .003, at(.4, .75));
  for (int i = 0; i < 5; i++) {
    float k = float(i), a = 1.05 + k * 1.13 + .21 * sin(k * 2.4), b = a + 1.22;
    vec2 from = .95 * vec2(cos(a), sin(a)), to = OFF + .5 * vec2(cos(b), sin(b));
    chord(p, from, to, .0026, at(.5 + k * .06, .72 + k * .06));
    arc(p, from, .026, a, TAU, .0036, at(.62 + k * .06, .74 + k * .06));
  }
  float slot = floor(atan(p.y, p.x) / TAU * 46.), mid = (slot + .5) / 46. * TAU;
  float keep = step(.42, fract(sin(slot * 12.99) * 437.5)) * step(mod(mid - .34, TAU), 5.62 * at(.2, .7));
  vec2 ray = vec2(cos(mid), sin(mid)); float along = dot(p, ray);
  put(length(p - ray * clamp(along, .9, .9 + .03 * step(.5, fract(slot * .37)) + .012)), .0024, keep);
  float breath = .88 + .12 * sin(uTime * 9. + p.x * 6.);
  vec3 color = uLight * ink * 1.5 + uEdge * aura * .075 + uLight * nib * 2.4;
  color += uEdge * smoothstep(1., .55, length(p)) * .012 * uDraw;
  gl_FragColor = vec4(color * uPower * breath, 0.);
  #include <colorspace_fragment>
}`;

export class Seal {
  readonly object: THREE.Mesh;
  private readonly geometry: GroundDisc;
  private readonly material: THREE.ShaderMaterial;

  constructor(readonly radius: number, light: THREE.ColorRepresentation = '#ffd277', edge: THREE.ColorRepresentation = '#a06bff') {
    this.geometry = new GroundDisc(radius * 1.08, 14, 48);
    this.material = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: FRAG, transparent: true, premultipliedAlpha: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, side: THREE.DoubleSide,
      uniforms: { uRadius: { value: radius }, uDraw: { value: 0 }, uPower: { value: 0 }, uTurn: { value: 0 }, uTime: { value: 0 }, uLight: { value: new THREE.Color(light) }, uEdge: { value: new THREE.Color(edge) } },
    });
    this.object = discMesh(this.geometry, this.material, 4);
  }

  /** turn: açık ucun baktığı yön (radyan). */
  place(terrain: Terrain, x: number, z: number, turn: number): void {
    this.geometry.fit(terrain, x, z, 0.07); this.object.position.set(x, 0, z); this.material.uniforms.uTurn!.value = turn;
  }

  update(draw: number, power: number, time: number): void {
    const u = this.material.uniforms; this.object.visible = power > 0.002 && draw > 0;
    u.uDraw!.value = draw; u.uPower!.value = power; u.uTime!.value = time;
  }

  dispose(): void { this.object.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
