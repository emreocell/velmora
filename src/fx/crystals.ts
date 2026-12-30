/** Kırık buz: yerden süren, içinde çatlak ve ışık tutan yontuk iğneler. Örtücüdür; arkası görünmez, güneş içinden süzülür. */
import * as THREE from 'three';
import { Lanes, template, type Air, type Part } from './lanes';
import { NOISE2 } from './particles/glsl';

export interface CrystalSpec {
  x: number; y: number; z: number; /** Uzadığı yön, boyu 1. */ dx: number; dy: number; dz: number;
  length: number; width: number; delay: number; grow: number; /** Büyüdükten sonra ayakta kaldığı süre */ stay: number;
  /** 0 mat kırağı, 1 parlak buz */ clear: number;
}
export const crystalSpec = (o: Partial<CrystalSpec>): CrystalSpec => template({ x: 0, y: 0, z: 0, dx: 0, dy: 1, dz: 0, length: 1, width: 0.3, delay: 0, grow: 0.2, stay: 3, clear: 0.7, ...o });

const SIDES = 5;
/** Yükseklik, yarıçap: dip, bel, omuz, uç */
const RINGS = [[-0.12, 0.78], [0.3, 1], [0.74, 0.7], [1, 0]] as const;
const SHRINK = 0.45;

/** Köşesi paylaşılmayan beşgen iğne; `aEdge` gerçek kırık kenarlarda 0 olur. */
const shardGeometry = (): THREE.BufferGeometry => {
  const pos: number[] = [], edge: number[] = [];
  const corner = (r: number, s: number): void => { const a = ((s % SIDES) / SIDES) * Math.PI * 2 + r * 0.5; pos.push(Math.cos(a) * RINGS[r]![1], RINGS[r]![0], Math.sin(a) * RINGS[r]![1]); };
  for (let r = 0; r < RINGS.length - 1; r++) for (let s = 0; s < SIDES; s++) {
    corner(r, s); corner(r + 1, s); corner(r, s + 1); edge.push(1, 0, 0, 1, 1, 0, 0, 0, 1); // çapraz kenar işaretlenmez
    if (r < RINGS.length - 2) { corner(r, s + 1); corner(r + 1, s); corner(r + 1, s + 1); edge.push(1, 0, 0, 1, 1, 0, 0, 0, 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 3)); return g;
};

const GROW = /* glsl */ `
attribute vec4 aSeat, aAxis, aForm; // yer+doğum | yön+boy | en,büyüme,ömür,berraklık
uniform float uTime; varying float vSeed, vAge;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
vec3 shard(out float grown) {
  float age = uTime - aSeat.w, k = clamp(age / aForm.y, 0., 1.), end = clamp((age - aForm.y - aForm.z) / ${SHRINK}, 0., 1.);
  vAge = age; vSeed = fract(dot(aSeat.xyz, vec3(.73, 1.37, 2.11))) * 90.;
  grown = age < 0. ? 0. : (1. - pow(1. - k, 3.) + .16 * sin(k * 3.1416)) * (1. - end * end);
  float corner = floor(atan(position.z, position.x) * 3. + 9.5) + floor(position.y * 9.) * 7.; vec3 q = position;
  q.xz *= .68 + .62 * h1(corner + vSeed); q.y += (h1(corner + vSeed + 3.) - .5) * .2 * step(0., q.y); if (position.y > .9) q.xz += (vec2(h1(vSeed), h1(vSeed + 5.)) - .5) * .7;
  vec3 up = normalize(aAxis.xyz), side = normalize(cross(up, abs(up.y) < .95 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), front = cross(up, side);
  return aSeat.xyz + (side * q.x + front * q.z) * aForm.x * sqrt(grown) + up * q.y * aAxis.w * grown;
}`;
const VERT = /* glsl */ `
attribute vec3 aEdge; varying vec3 vWorld, vLocal, vEdge; varying float vClear;
${GROW}
void main() { float g; vec3 p = shard(g); vWorld = p; vLocal = position; vEdge = aEdge; vClear = aForm.w; gl_Position = g <= .001 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.); }`;

const FRAG = /* glsl */ `
uniform vec3 uSun, uSky, uSunDir; uniform vec4 uFlash; uniform float uMolten; varying vec3 vWorld, vLocal, vEdge; varying float vSeed, vAge, vClear;
${NOISE2}
void main() {
  vec3 eye = normalize(vWorld - cameraPosition), n = normalize(cross(dFdx(vWorld), dFdy(vWorld))); if (dot(n, eye) > 0.) n = -n;
  float up = clamp(vLocal.y, 0., 1.), fres = pow(1. - max(dot(n, -eye), 0.), 3.);
  vec3 in_ = refract(eye, n, .77); vec2 deep = vWorld.xz * 2.2 + vWorld.y * vec2(1.3, -.9) + in_.xz * 1.1 + vSeed; // içeride kayan ikinci katman
  float cloud = fbm2(deep), crack = 1. - smoothstep(.0, .055, abs(noise2(deep * 1.9 + cloud) - .5)), frost = noise2(vWorld.xz * 9. + vWorld.y * 13.);
  float lit = max(dot(n, uSunDir), 0.), through = pow(max(dot(eye, uSunDir), 0.), 2.) * .9 + max(dot(-n, uSunDir), 0.) * .55;
  float brush = noise2(vec2(vLocal.y * 2.5 + vSeed, atan(vLocal.z, vLocal.x) * 5. + cloud * 2.)), facet = dot(n, uSunDir) * .5 + .5; // fırça izi iğne boyunca akar
  float v = facet * facet * .42 + cloud * .36 + (brush - .5) * .2 + through * up * .22 + fres * .14 + up * .16 - vClear * .10 - .20;
  vec3 c = mix(vec3(.035, .045, .20), vec3(.05, .20, .46), smoothstep(.18, .42, v)); c = mix(c, vec3(.13, .52, .66), smoothstep(.40, .62, v)); c = mix(c, vec3(.60, .84, .88), smoothstep(.62, .88, v)); // lacivertten turkuaza, oradan aka
  c = mix(c, vec3(1., .74, .46), smoothstep(.55, 1.5, through * (.3 + up) * (.4 + .9 * brush)) * .5); // içinden süzülen güneş
  c *= .34 + .3 * min(dot(uSky + uSun * .5, vec3(.4)), 1.2); c += vec3(.20, .36, .44) * crack * (.25 + .4 * vClear) * (.3 + v);
  vec3 bounce = reflect(eye, n); c += uSun * pow(max(dot(bounce, uSunDir), 0.), 40.) * .7 * vClear + lit * .04;
  vec3 w = vEdge / max(fwidth(vEdge), 1e-4); float line = 1. - smoothstep(.4, 3.2, min(w.x, min(w.y, w.z)) + (frost - .5) * 3.4);
  c = mix(c, vec3(.60, .76, .84), line * (.25 + .5 * facet)); c = mix(c, vec3(.22, .28, .50), smoothstep(.2, .0, up + (frost - .5) * .22) * .7); // dipte kırağı
  if (uMolten > 0.) { // eriyik: uçtan dibe soğur, kabuğu koyu şişe camı olur
    float cool = vAge / uMolten + up * .55 + (cloud - .5) * .7, hot = 1. - smoothstep(.55, 1.25, cool), white = 1. - smoothstep(.0, .5, cool);
    vec3 glass = mix(vec3(.014, .010, .024), vec3(.022, .055, .048), smoothstep(.15, .5, v)); glass = mix(glass, vec3(.42, .25, .13), smoothstep(.45, .95, v)) + uSun * pow(max(dot(bounce, uSunDir), 0.), 40.) * .6 + vec3(.34, .20, .12) * line * facet * .4;
    c = mix(glass * .9, mix(vec3(.95, .17, .04), vec3(2.6, 1.35, .42), white * .8 + brush * .2), hot) + vec3(1.6, .42, .07) * crack * (1. - smoothstep(.8, 2.4, cool)) * .8;
  }
  c += vec3(.62, .56, 1.) * uFlash.w / (1. + dot(uFlash.xyz - vWorld, uFlash.xyz - vWorld) * .05);
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

const enum L { seat, axis, form }

export class Crystals implements Part {
  readonly object: THREE.Mesh;
  /** Yakındaki şimşek ışığı: yer ve şiddet. */
  readonly flash = new THREE.Vector4();
  private time = 0;
  private readonly lanes: Lanes;
  private readonly material: THREE.ShaderMaterial;
  private readonly shadow: THREE.ShaderMaterial;
  private readonly clock = { value: 0 };

  /** `molten`: 0 buz; değilse eriyik camın soğuma süresi, sn */
  constructor(capacity: number, molten = 0) {
    this.lanes = new Lanes(shardGeometry(), ['aSeat', 'aAxis', 'aForm'], capacity);
    this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, uniforms: { uTime: this.clock, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFlash: { value: this.flash }, uMolten: { value: molten } } });
    this.shadow = new THREE.ShaderMaterial({
      vertexShader: `${GROW}\nvoid main() { float g; vec3 p = shard(g); gl_Position = g <= .001 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: '#include <packing>\nvoid main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }', side: THREE.DoubleSide, uniforms: { uTime: this.clock },
    });
    this.object = new THREE.Mesh(this.lanes.geometry, this.material); this.object.frustumCulled = false; this.object.castShadow = true; this.object.customDepthMaterial = this.shadow;
  }

  add(s: CrystalSpec): void {
    const l = this.lanes, i = l.next();
    l.put(L.seat, i, s.x, s.y, s.z, this.time + s.delay); l.put(L.axis, i, s.dx, s.dy, s.dz, s.length); l.put(L.form, i, s.width, s.grow, s.stay, s.clear);
  }

  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void { this.time += dt; this.clock.value = this.time; this.lanes.flush(); }
  clear(): void { this.time = 0; this.flash.w = 0; this.lanes.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); this.material.dispose(); this.shadow.dispose(); }
}
