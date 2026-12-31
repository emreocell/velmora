/** Bulut denizi, adalardan dökülen bulut ve yükselen rüzgâr sütunları. Hepsi ortak ışık ve sisle boyanır. */
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import type { Rng } from '../../../contracts';
import { BRUSH, FOG, LIGHT, NOISE, SHADOW } from '../../../render/glsl';
import { paintUniforms } from '../../../render';
import { crest, shore, type Isle, type Wind } from '../isles';

/** Denizin ucu ve ağın sıklığı; kabarık merkezde alçak, uzakta yüksektir, m. */
const SEA = { to: 3500, spokes: 200, rings: 130, near: 6.5, far: 42 };
const ORDER = 900;
const COMMON = /* glsl */`uniform float uTime; uniform vec4 uWind; ${NOISE}`;
const HEIGHT = /* glsl */`
/** Tepesi yuvarlak, vadisi keskin kümeler: x yükseklik, y kıvrım. */
vec2 drift(vec2 xz){ return xz / 62. - uWind.xy * uTime * .006; }
float broadAt(vec2 xz){ return fbm(drift(xz) * .3 + 3.); }
vec2 billow(vec2 xz, float fine, float broad){
  vec2 q = drift(xz); float a = 1. - abs(vnoise(q * 1.9 + broad * 2.) * 2. - 1.), b = 1. - abs(vnoise(q * 4.6 - uTime * .008 + a) * 2. - 1.);
  a = sqrt(1. - a * a * .98); b = sqrt(1. - b * b * .98); float c = 0.; if (fine > 0.) { c = 1. - abs(vnoise(q * 11.3 + b * .8 + uTime * .012) * 2. - 1.); c = (sqrt(1. - c * c * .98) - .7) * fine; }
  return vec2((broad - .5) * 1.5 + (a - .72) * .62 + (b - .72) * .3 + c * .13, a * .5 + b * .34 + c * .2 + .1);
}
float swell(vec2 xz){ return mix(${SEA.near.toFixed(1)}, ${SEA.far.toFixed(1)}, smoothstep(45., 520., length(xz))); }`;
const SEA_VERTEX = /* glsl */`varying vec3 vWorld; ${COMMON}${HEIGHT}
void main(){ vec3 w = position; w.y += billow(w.xz, 0., broadAt(w.xz)).x * swell(w.xz) - smoothstep(30., 260., length(w.xz)) * 9. - 1.5; vWorld = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const SEA_FRAGMENT = /* glsl */`varying vec3 vWorld; ${COMMON}${BRUSH}${LIGHT}${SHADOW}${FOG}${HEIGHT}
void main(){
  vec3 p = vWorld; float dist = distance(cameraPosition, p), fine = smoothstep(420., 90., dist), e = max(1.6, dist * .012); // Geniş dalga komşu iki noktada aynı sayılır: eğimi zaten ağdadır.
  float broad = broadAt(p.xz); vec2 here = billow(p.xz, fine, broad); float high = swell(p.xz) * .55 + 7.;
  vec3 n = normalize(vec3((here.x - billow(p.xz + vec2(e, 0.), fine, broad).x) * high, e, (here.x - billow(p.xz + vec2(0., e), fine, broad).x) * high));
  vec3 b = brushAt(p + vec3(uWind.x, 0., uWind.y) * uTime * .5, vec3(0., 1., 0.), dist, 5.); n = normalize(n + vec3(b.y, 0., b.z) * .3);
  float sun = sunShadowVertex(p + vec3(0., 2., 0.), dist), lit = smoothstep(.02, 1.05, dot(n, uSunDir) * .95 + (here.y - .62) * .8 + b.x * .26) * mix(.3, 1., sun);
  // Gölge mavi mor, geçiş pembe, güneşe bakan tepe krem.
  vec3 low = mix(uAmbientSky * vec3(.98, .9, 1.12), uFogColor * vec3(.86, .82, .98), .45) * (.34 + .72 * here.y), top = vec3(1., .91, .8) * (uSunColor * .27 + uAmbientSky * .5), mid = mix(low, top, .5) * vec3(1.12, .95, 1.);
  vec3 c = mix(low, mid, smoothstep(.08, .46, lit)); c = mix(c, top, smoothstep(.42, .9, lit));
  vec3 v = (p - cameraPosition) / dist; c += uSkyGlow * pow(max(0., dot(v, uSunDir)), 5.) * smoothstep(.45, .95, here.y) * .3;
  gl_FragColor = vec4(paintFog(c, vec3(p.x, max(p.y, uCloudTop + 24.), p.z)), 1.);
}`;

export function cloudSea(level: number): Mesh {
  const { rings, spokes, to } = SEA, at = new Float32Array(rings * (spokes + 1) * 3), index: number[] = [];
  for (let k = 0; k < rings; k++) for (let i = 0; i <= spokes; i++) { const r = 0.01 + (k / (rings - 1)) ** 2.6 * to, a = (i / spokes) * Math.PI * 2, b = k * (spokes + 1) + i, c = b - spokes - 1; at.set([Math.cos(a) * r, level - 1, Math.sin(a) * r], b * 3); if (k && i) index.push(c - 1, c, b, c - 1, b, b - 1); }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(at, 3)); g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({ uniforms: paintUniforms, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT })); mesh.name = 'bulut denizi'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = ORDER; return mesh;
}

/** Kıyıdan aşağı akan bulut: açısı, eni ve kaynağın adası. */
export interface Fall { readonly isle: Isle; readonly angle: number; readonly wide: number }
const FALL = { cols: 14, rows: 40, out: 1.5, layers: 3 };
const VEIL_VERTEX = /* glsl */`attribute vec3 flow; varying vec3 vWorld; varying vec3 vFlow; ${COMMON}
void main(){ vec3 w = position; float t = flow.y; w.xz += (vec2(vnoise(vec2(flow.x * 3. + flow.z, t * 5. - uTime * .5)), vnoise(vec2(flow.x * 3. + 9., t * 5. - uTime * .5 + flow.z))) - .5) * t * 2.4; vWorld = w; vFlow = flow; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const VEIL_FRAGMENT = /* glsl */`varying vec3 vWorld; varying vec3 vFlow; ${COMMON}${LIGHT}${SHADOW}${FOG}
void main(){
  float u = vFlow.x, t = vFlow.y, go = pow(t, .7) * 4.2 - uTime * .42; vec2 q = vec2(u * 2.6 + vFlow.z, go);
  float strand = vnoise(q * vec2(2.4, .9)) * .55 + vnoise(q * vec2(6., 1.9) + 7.) * .3 + vnoise(q * vec2(13., 4.)) * .15, ragged = vnoise(vec2(go * 1.4, vFlow.z + step(0., u) * 5.)) * .4, side = smoothstep(1., .45, abs(u) + ragged * (.4 + t));
  float a = side * smoothstep(0., .06, t) * smoothstep(.2 + t * .25, .62 + t * .16, strand + side * .16) * mix(.9, .55, t) * smoothstep(1.5, 6., distance(cameraPosition, vWorld)); if (a < .01) discard;
  float sun = landShade(vWorld), lit = smoothstep(.3, .8, strand) * (.35 + .65 * sun);
  gl_FragColor = vec4(paintFog(cloudTone(uAmbientSky * 1.3, uSunColor, lit) * (1. + .1 * lit), vWorld), a);
}`;
export function cloudFalls(falls: readonly Fall[], level: number, rng: Rng): Mesh {
  const at: number[] = [], flow: number[] = [], index: number[] = [], { cols, rows, layers } = FALL;
  for (const { isle: s, angle, wide } of falls) for (let l = 0; l < layers; l++) {
    const k = s.turned ? -1 : 1, first = at.length / 3, seed = rng.range(0, 40), broad = wide * (1 - l * 0.16), lead = l * 0.32;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const t = j / rows, u = (i / cols) * 2 - 1, spread = 1 + t * 0.9, a = angle + (u * broad * spread) / (2 * s.r), edge = shore(s, a), r = t < 0.2 ? edge * (0.78 + 0.24 * (t / 0.2)) + lead * t : edge * 1.02 + lead * 0.4 + FALL.out * ((t - 0.2) / 0.8) ** 0.6, d = Math.min(1, r / edge), fall = Math.max(0, (t - 0.17) / 0.83) ** 1.5;
      at.push(s.x + Math.cos(a) * r * k, crest(s, d) + 0.16 + l * 0.12 - fall * (s.y - level + 1), s.z + Math.sin(a) * r * k); flow.push(u, t, seed);
      if (i && j) { const b = first + j * (cols + 1) + i, c = b - cols - 1; index.push(c - 1, c, b, c - 1, b, b - 1); }
    }
  }
  return veil('dökülen bulut', at, flow, index, VEIL_VERTEX, VEIL_FRAGMENT);
}

/** Sütunun iç içe kılıfları ve içinde dönen yapraklar. */
const DRAFT = { shells: [0.8, 0.54, 0.3], sides: 28, rows: 26, leaves: 26, leaf: 0.17 };
const DRAFT_VERTEX = /* glsl */`attribute vec3 flow; varying vec3 vWorld; varying vec3 vFlow; ${COMMON}
void main(){ vec3 w = position; float t = flow.y; w.xz += vec2(sin(t * 5. + uTime * .7 + flow.z), cos(t * 4.3 + uTime * .6 + flow.z)) * .3; vWorld = w; vFlow = flow; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
const DRAFT_FRAGMENT = /* glsl */`varying vec3 vWorld; varying vec3 vFlow; ${COMMON}${LIGHT}${SHADOW}${FOG}
void main(){
  float t = vFlow.y, turn = vFlow.x, climb = t * 13. - uTime * 1.5; vec2 q = vec2(turn * 5. - climb * .42, climb * .16 + vFlow.z); q.x = mod(q.x, 5.);
  float band = vnoise(vec2(q.x * 2., q.y * 2.)) , thread = vnoise(vec2(q.x * 7., q.y * 1.3 + 5.)), seam = smoothstep(0., .5, q.x) * smoothstep(5., 4.5, q.x);
  float streak = smoothstep(.52, .8, band * .55 + thread * .5) * seam, a = streak * smoothstep(0., .1, t) * smoothstep(1., .72, t) * smoothstep(3., 9., distance(cameraPosition, vWorld)) * .62; if (a < .01) discard;
  vec3 c = mix(vec3(.86, 1., .95), vec3(1., .93, .72), smoothstep(.55, .9, thread)) * (uSunColor * .3 + uAmbientSky * .85); gl_FragColor = vec4(paintFog(c, vWorld), a);
}`;
const LEAF_VERTEX = /* glsl */`attribute vec3 flow; attribute vec3 heart; varying vec3 vWorld; varying vec3 vFlow; ${COMMON}
void main(){
  float t = fract(flow.y + uTime * (.09 + .05 * flow.z)), a = flow.x + t * 17. + uTime * .4, spin = uTime * (2. + flow.z * 3.) + flow.x * 9., r = heart.y * (.35 + .55 * flow.z) * (1. + .3 * sin(t * 9. + flow.x));
  vec3 p = position; p.xy = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * p.xy; p.yz = mat2(cos(spin * .7), sin(spin * .7), -sin(spin * .7), cos(spin * .7)) * p.yz; p *= smoothstep(0., .08, t) * smoothstep(1., .9, t);
  vWorld = vec3(heart.x + cos(a) * r, mix(1., 30., t), heart.z + sin(a) * r) + p; vFlow = flow; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;
const LEAF_FRAGMENT = /* glsl */`varying vec3 vWorld; varying vec3 vFlow; ${COMMON}${LIGHT}${SHADOW}${FOG}
void main(){ vec3 tint = mix(vec3(.83, .62, .16), vec3(.52, .62, .18), step(.5, vFlow.z)); gl_FragColor = vec4(paintFog(tint * (uSunColor * .3 + uAmbientSky * .7), vWorld), 1.); }`;
export function drafts(winds: readonly Wind[], rng: Rng): Mesh[] {
  const at: number[] = [], flow: number[] = [], index: number[] = [], { sides, rows } = DRAFT;
  for (const w of winds) DRAFT.shells.forEach((k, l) => {
    const first = at.length / 3, seed = rng.range(0, 30); for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) {
      const t = j / rows, a = (i / sides) * Math.PI * 2, r = w.r * k * (1.25 - 0.4 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) + 0.35 * t * t); at.push(w.x + Math.cos(a) * r, w.from - 1 + (w.to - w.from + 1) * t, w.z + Math.sin(a) * r); flow.push(i / sides, t, seed + l);
      if (i && j) { const b = first + j * (sides + 1) + i, c = b - sides - 1; index.push(c - 1, c, b, c - 1, b, b - 1); }
    }
  });
  const shell = veil('rüzgâr sütunu', at, flow, index, DRAFT_VERTEX, DRAFT_FRAGMENT), p: number[] = [], f: number[] = [], heart: number[] = [], quads: number[] = [];
  for (const w of winds) for (let i = 0; i < DRAFT.leaves; i++) { const n = p.length / 3, s = DRAFT.leaf * rng.range(0.6, 1.3), a = rng.range(0, 7), t = rng.next(), z = rng.next(); p.push(-s * 1.5, 0, 0, 0, -s * 0.6, 0, s * 1.5, 0, 0, 0, s * 0.6, 0); for (let k = 0; k < 4; k++) { f.push(a, t, z); heart.push(w.x, w.r, w.z); } quads.push(n, n + 1, n + 2, n, n + 2, n + 3); }
  const leaves = veil('rüzgârdaki yapraklar', p, f, quads, LEAF_VERTEX, LEAF_FRAGMENT); leaves.geometry.setAttribute('heart', new BufferAttribute(new Float32Array(heart), 3)); const m = leaves.material as ShaderMaterial; m.transparent = false; m.depthWrite = true; return [shell, leaves];
}
function veil(name: string, at: number[], flow: number[], index: number[], vertexShader: string, fragmentShader: string): Mesh {
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('flow', new BufferAttribute(new Float32Array(flow), 3)); g.setIndex(index);
  const mesh = new Mesh(g, new ShaderMaterial({ uniforms: paintUniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: DoubleSide })); mesh.name = name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = ORDER + 10; return mesh;
}
