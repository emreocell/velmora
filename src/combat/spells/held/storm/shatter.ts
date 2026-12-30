/** Cam gibi kırılan gök: örümcek ağı çatlak yürür, tutar, sonra parçalar dönerek savrulur; açılan delikte öte yanın ışığı durur. */
import * as THREE from 'three';
import type { Rng } from '../../../../contracts';
import type { Air, Part } from '../../../../fx/lanes';
import { NOISE2 } from '../../../../fx/particles/glsl';

/** Halkaların yarıçapı, birim camda */
const RINGS = [0, 0.1, 0.24, 0.44, 0.7, 1] as const;
const HEAD = /* glsl */ `
uniform float uTime, uCrack, uBurst, uFade, uSeed, uHeal; varying vec2 vAt; varying float vEdge, vRank, vDice, vAge; varying vec3 vOut, vEye;
${NOISE2}`;
const BURN = /* glsl */ `
attribute vec4 aMid; attribute float aEdge; // parçanın ortası, sırası, zarı | kenara uzaklık
${HEAD}
void main() {
  vAt = position.xy; vEdge = aEdge; vRank = aMid.z; vDice = aMid.w; vEye = vec3(0.); vOut = vec3(0., 0., 1.); vAge = 0.; vec3 p = vec3(position.xy, 0.);`;
const SHARD_VERT = /* glsl */ `${BURN}
  float age = max(0., uBurst - vRank * .14 - vDice * .06), run = (1. - exp(-age * 1.9)) / 1.9; vAge = age; vec2 mid = aMid.xy, way = normalize(mid + .001);
  float d2 = fract(vDice * 7.31), d3 = fract(vDice * 13.7), s = age * (1.2 + 4.2 * d2) * (d3 > .5 ? 1. : -1.), c = cos(s), e = sin(s); vec3 ax = normalize(vec3(d2 - .5, d3 - .5, .35 * (vDice - .5))), q = vec3(p.xy - mid, 0.) * (1. - smoothstep(.75, 1.5, age + .3 * d2));
  q = q * c + cross(ax, q) * e + ax * dot(ax, q) * (1. - c); vec3 n = vec3(0., 0., 1.); n = n * c + cross(ax, n) * e + ax * dot(ax, n) * (1. - c);
  p = q + vec3(mid + way * run * (.35 + 1.1 * d3), -run * (.6 + 1.2 * d2) + .012 * vDice); p.y -= .22 * age * age; p.z += (vDice - .5) * .02 * step(vRank, uCrack);
  vec4 at = modelMatrix * vec4(p, 1.); vOut = normalize(mat3(modelMatrix) * n); vEye = normalize(cameraPosition - at.xyz); gl_Position = projectionMatrix * viewMatrix * at;
}`;
const VOID_VERT = /* glsl */ `${BURN}
  p.xy *= .985; p.z = -.02; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}`;
/** Cam: her parça göğü başka yerinden gösterir, kenarında ışık sızar */
const SHARD_FRAG = /* glsl */ `
uniform vec3 uSky, uSun, uSunDir;
${HEAD}
void main() {
  float on = step(vRank, uCrack); if (on < .5) discard;
  float flat_ = smoothstep(.12, 0., vAge); vec2 look = vAt * (1. + .3 * vDice) + vec2(vDice * 3.1, fract(vDice * 5.7) * 2.3) + vOut.xy * (1. - flat_) * .8;
  float cloud = noise2(look * vec2(2.2, 3.4) + uSeed), hair = noise2(vec2(look.x * 9. + look.y * 7., look.y * 34. - look.x * 21.)), thin = noise2(vec2(look.x * 22., look.y * 80. - look.x * 50.)), tone_ = cloud * .62 + hair * .26 + thin * .12;
  vec3 c = mix(vec3(.10, .055, .25), vec3(.33, .21, .66), smoothstep(.26, .56, tone_)); c = mix(c, vec3(.86, .62, .98), smoothstep(.56, .78, tone_)); c = mix(c, uSky, .12);
  c *= .75 + .6 * fract(vDice * 3.3); float shine = pow(abs(dot(reflect(-vEye, vOut), uSunDir)), 6.), rim = 1. - abs(dot(vOut, vEye)); c += (vec3(1.2, .72, .3) * shine + vec3(.5, .32, .85) * rim * .7) * (1. - flat_);
  float r = length(vAt), rough = vEdge + (noise2(vAt * 34.) - .5) * .009 * flat_, young = exp(-max(0., uCrack - vRank) * 6.), thick = (.0016 + .0042 * fract(vDice * 9.1)) * (1.25 - .7 * r), line = smoothstep(thick + .0022, thick, rough), leak = exp(-max(rough, 0.) * 130.) * flat_ * exp(-r * 2.1);
  c += vec3(1.25, .56, .2) * leak * (.55 + .7 * young) + vec3(.55, .3, .8) * exp(-max(vEdge, 0.) * 90.) * (1. - flat_) * .8; c = mix(c, mix(vec3(1.5, 1.2, .95), vec3(1.6, 1.12, .58), exp(-r * 2.)), line * mix(.6, 1., flat_)); // altın sızıntı, akkor çatlak
  float clear_ = mix(.42 + .5 * fract(vDice * 11.3), .08, smoothstep(.55, 1.05, r)), a = mix(.93, clear_, flat_) * uFade * smoothstep(1.5, .9, vAge); a = max(a, line * uFade * flat_ * smoothstep(1.15, .7, r));
  gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
/** Öte yan: ortası akkor, kenarı fırtına moru; ışınlar deliğin ağzından taşar */
const VOID_FRAG = /* glsl */ `
${HEAD}
void main() {
  float open = smoothstep(vRank * .14 - .02, vRank * .14 + .1, uBurst), r = length(vAt), turn = atan(vAt.y, vAt.x), swirl = turn * 2. + 3.5 * r - uTime * .9;
  vec2 q = vec2(cos(swirl), sin(swirl)) * (r * 3. + .6); float broad = noise2(q * 1.3 + uSeed), rays = noise2(vec2(turn * 14., r * 5. - uTime * 2.6)) * .65 + noise2(vec2(turn * 41., r * 9. - uTime * 4.)) * .35 - .5, calm = smoothstep(.05, .55, uBurst);
  vec2 wind = q + vec2(noise2(q * 1.1 + 7.), noise2(q * 1.1 + 13.)) * 1.6; float body = noise2(wind * 1.5 + uSeed), bristle = noise2(vec2(r * 30. + body * 9., broad * 7.)) * .6 + noise2(vec2(r * 74. + body * 21., broad * 15.)) * .4, glow = exp(-r * mix(2.4, 3.6, calm)) + mix(rays * .5, (body - .52) * .75 + (bristle - .5) * .3, calm); // önce ışın, sonra dönen boyalı fırtına
  vec3 c = mix(vec3(.13, .045, .32), vec3(.52, .24, .98), smoothstep(.0, .3, glow)); c = mix(c, vec3(1.35, .56, .28), smoothstep(.26, .46, glow)); c = mix(c, vec3(1.5, .98, .42), smoothstep(.42, .62, glow)); c = mix(c, vec3(1.6, 1.42, 1.), smoothstep(.62, .95, glow));
  float shut = clamp((uHeal * 1.5 - (1.1 - vRank) - .3 * vDice) * 5., 0., 1.), keep = 1. - smoothstep(.55, 1., shut), seam = exp(-vEdge * 60.) * step(.001, shut); c = mix(c, vec3(1.5, 1., .5), clamp(seam * 1.4 * (1. - .5 * shut), 0., 1.)); c = mix(c, vec3(.62, .4, .9) * (.7 + .8 * body), .7 * shut); // gök parça parça dikilir
  float a = open * keep * uFade * step(vRank, uCrack); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

interface Node { x: number; y: number }
/** Işınsal çatlakların arasını halkalarla böler; hücrelerin çoğu çaprazından bir kez daha kırılır. */
const facets = (spokes: number, rng: Rng): THREE.BufferGeometry => {
  const turns = Array.from({ length: spokes }, (_, s) => ((s + rng.range(-0.34, 0.34)) / spokes) * Math.PI * 2), pos: number[] = [], mid: number[] = [], edge: number[] = [];
  const nodes = RINGS.map((r, k) => turns.map((turn): Node => { const last = k === RINGS.length - 1, out = r * (last ? rng.range(0.66, 1.2) : rng.range(0.72, 1.28)), s = turn + rng.range(-0.05, 0.05) * k * 0.6; return { x: Math.cos(s) * out, y: Math.sin(s) * out }; }));
  const shard = (corners: readonly Node[]): void => {
    const x = corners.reduce((n, c) => n + c.x, 0) / corners.length, y = corners.reduce((n, c) => n + c.y, 0) / corners.length, dice = rng.next(), rank = Math.hypot(x, y);
    corners.forEach((c, i) => { const d = corners[(i + 1) % corners.length]!, long = Math.hypot(d.x - c.x, d.y - c.y) || 1, away = Math.abs((d.x - c.x) * (c.y - y) - (c.x - x) * (d.y - c.y)) / long; pos.push(x, y, 0, c.x, c.y, 0, d.x, d.y, 0); edge.push(away, 0, 0); for (let v = 0; v < 3; v++) mid.push(x, y, rank, dice); });
  };
  for (let k = 0; k + 1 < RINGS.length; k++) for (let s = 0; s < spokes; s++) {
    const n = (s + 1) % spokes, a = nodes[k]![s]!, b = nodes[k + 1]![s]!, c = nodes[k + 1]![n]!, d = nodes[k]![n]!; if (!k) { shard([a, b, c]); continue; }
    const dice = rng.next(); if (dice < 0.2) { shard([a, b, c]); shard([a, c, d]); } else if (dice < 0.42) { shard([a, b, d]); shard([b, c, d]); } else shard([a, b, c, d]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aMid', new THREE.Float32BufferAttribute(mid, 4)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); return g;
};

export class Shatter implements Part {
  readonly object = new THREE.Group();
  /** Çatlağın yürüyüşü 0..1,2; patlamadan beri geçen süre (sn); deliğin kapanışı 0..1 */
  crack = 0; burst = 0; heal = 0; fade = 1;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly geometry: THREE.BufferGeometry;
  private readonly front = new THREE.Vector3();
  constructor(spokes: number, rng: Rng) {
    const u = (value: unknown): THREE.IUniform => ({ value }); this.geometry = facets(spokes, rng);
    this.uniforms = { uTime: u(0), uCrack: u(0), uBurst: u(0), uFade: u(1), uSeed: u(0), uHeal: u(0), uSky: u(new THREE.Color()), uSun: u(new THREE.Color()), uSunDir: u(new THREE.Vector3(0, 1, 0)) };
    for (const [vertexShader, fragmentShader, order] of [[VOID_VERT, VOID_FRAG, 8], [SHARD_VERT, SHARD_FRAG, 9]] as const) {
      const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.uniforms }), mesh = new THREE.Mesh(this.geometry, m); mesh.frustumCulled = false; mesh.renderOrder = order; this.materials.push(m); this.object.add(mesh);
    }
    this.object.visible = false;
  }
  /** Çatlağın ortası `at`, camın yüzü `face` yönünde; `roll` her atışta deseni döndürür. */
  place(at: THREE.Vector3, face: THREE.Vector3, radius: number, roll: number, seed: number): void { const o = this.object; o.position.copy(at); o.lookAt(this.front.copy(at).add(face)); o.rotateZ(roll); o.scale.setScalar(radius); this.uniforms.uSeed!.value = (seed * 1.93) % 23; this.uniforms.uTime!.value = 0; o.visible = true; }
  light(a: Air): void { const u = this.uniforms; u.uSky!.value.copy(a.sky); u.uSun!.value.copy(a.sun); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { const u = this.uniforms; u.uTime!.value += dt; u.uCrack!.value = this.crack; u.uBurst!.value = this.burst; u.uHeal!.value = this.heal; u.uFade!.value = this.fade; }
  clear(): void { this.object.visible = false; this.crack = this.burst = this.heal = 0; this.fade = 1; }
  dispose(): void { this.object.removeFromParent(); this.geometry.dispose(); for (const m of this.materials) m.dispose(); }
}
