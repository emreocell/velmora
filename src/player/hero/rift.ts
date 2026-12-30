/** Uzay yarığı: fırçayla havada açılan mercek biçimi yırtık. İçi derin gece ve yıldız, ağzı kademenin tonunda altın-beyaz kor; kapanırken birkaç tane ve tek kıvılcım. Bütün yarıklar tek çizim çağrısıdır. */
import { Color, CustomBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector4 } from 'three';
import { paintUniforms } from '../../render/uniforms';
import type { Tier } from './arsenal';
import { heroGhost } from './material';

/** Aynı anda açık yarık: biri alır, biri verir. */
export const GATES = 2;
const GRAINS = 14;
/** Ağzın korunun dış tonu: silahın kademesi. */
const TONES: Record<Tier, Color> = { 1: new Color('#ffb14a'), 2: new Color('#ff9a4e'), 3: new Color('#a9b45c'), 4: new Color('#8f7bf2') };
/** Yırtığın yarım boyu ve yarım eni, uçlarının içeri kıvrılışı, m; `slant` boyuna eğikliği. */
export interface Cutout { long: number; wide: number; bend: number; slant: number }
/** Çizildiği karenin yırtığa göre payı ve kenar boşluğu, m. */
const MARGIN = 0.05;
/** Yarık silahın bu kadar gerisinde çizilir ki çıkan uç önünde kalsın, m. */
const BEHIND = 0.03;

const VERTEX = /* glsl */ `
attribute vec4 aSeed; uniform vec4 uAt[${GATES}], uInto[${GATES}], uAlong[${GATES}], uShape[${GATES}]; uniform vec4 uTone[${GATES}]; uniform float uPlain;
varying vec2 vAt; varying vec4 vGate, vShape; varying vec3 vTone; varying float vGrain;
void main() {
  int g = int(aSeed.x); vec4 at = uAt[g], shape = uShape[g]; vec3 into = uInto[g].xyz, eye = normalize(cameraPosition - at.xyz), along = uAlong[g].xyz;
  vGate = vec4(at.w, uInto[g].w, uAlong[g].w, uTone[g].w); vShape = shape; vTone = uTone[g].rgb; vGrain = aSeed.y;
  vec3 line = dot(along, along) > 0.0 ? along : cross(into, eye) + vec3(0.0, 1e-3, 0.0); line = normalize(line - eye * dot(line, eye)); vec3 over = cross(eye, line); if (dot(over, into) < 0.0) over = -over;
  vec3 p;
  if (aSeed.y < 0.0) {
    float c = cos(shape.w), s = sin(shape.w); vec3 l = line * c + over * s, o = over * c - line * s; vAt = position.xy * 2.0 * (shape.xy + vec2(${MARGIN}, ${MARGIN} + abs(shape.z)));
    p = at.xyz + l * vAt.x + o * vAt.y - eye * ${BEHIND};
  } else {
    float t = uInto[g].w - aSeed.z * 0.13, life = 0.16 + 0.16 * aSeed.w, k = clamp(t / life, 0.0, 1.0), turn = aSeed.y * 40.0; vAt = position.xy * 2.0; vShape.x = k;
    vec3 way = line * (aSeed.y * 2.0 - 1.0) * 0.55 - into * (0.35 + 0.7 * aSeed.w) + eye * 0.25 * (aSeed.z - 0.3); p = at.xyz + line * (aSeed.y * 2.0 - 1.0) * shape.x * 0.6 + way * t * (1.0 - 0.45 * k) - vec3(0.0, 0.9 * t * t, 0.0);
    float size = (0.0035 + 0.0065 * aSeed.w * aSeed.w) * (1.0 - k * 0.6), c = cos(turn + t * 9.0), s = sin(turn + t * 9.0); vec2 q = vAt * vec2(1.0, 0.55) * size; p += line * (c * q.x - s * q.y) + over * (s * q.x + c * q.y);
    if (t <= 0.0 || k >= 1.0 || uPlain > 0.5) at.w = 0.0;
  }
  gl_Position = at.w > 0.0 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform float uTime, uGhost, uPlain; varying vec2 vAt; varying vec4 vGate, vShape; varying vec3 vTone; varying float vGrain;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
/** Yırtığın dili: çizildiği yöne uzun uzun süpürülür, ucunda kopar; boyları birbirini tutmaz. */
float tongue(float u, float k) { float a = u * k + 1.3 * noise(vec2(u * 1.7, k)), f = fract(a), h = hash(vec2(floor(a), k)); return h * h * f * f * (1.0 - smoothstep(0.62, 1.0, f)) * 1.7; }
/** Dört uçlu fırça yıldızı. */
float star(vec2 q, float reach, float px) { q = abs(q); float ray = max(0.0, 1.0 - max(q.x, q.y) / (reach + 1e-4)); return ray * ray * smoothstep(0.10 * reach * ray + px, 0.0, min(q.x, q.y)); }
vec3 dust(vec2 p, float few) { vec2 cell = floor(p), d = fract(p) - 0.2 - 0.6 * vec2(hash(cell + 7.0), hash(cell + 13.0)); float h = hash(cell), px = length(fwidth(p)); return mix(vec3(0.60, 0.72, 1.0), vec3(1.0, 0.86, 0.62), step(0.5, hash(cell + 3.0))) * smoothstep(0.045 + 0.6 * px, 0.0, length(d)) * smoothstep(few, 1.0, h) * mix(1.5, 0.5, smoothstep(0.08, 0.35, px)); }
void main() {
  vec4 c = vec4(0.0); vec3 white = vec3(1.18, 0.98, 0.68), gold = vec3(1.0, 0.60, 0.22), deepTone = vTone * vec3(0.78, 0.52, 0.42);
  if (vGrain >= 0.0) { float k = smoothstep(1.0, 0.35, abs(vAt.x) + abs(vAt.y)) * (1.0 - vShape.x * vShape.x); c = vec4(mix(vTone * 0.8, white, k * (1.0 - vShape.x)) * k, k * 0.95); }
  else {
    float open = vGate.x, shut = vGate.z, seed = 3.7 + vGate.w * 17.0, u = vAt.x / vShape.x, a = abs(u), px = fwidth(vAt.y) + 1e-5;
    // Fırça bir uçtan öbürüne açar, kapanırken uçlar ortaya çekilir.
    float drawn = smoothstep(-1.0 + 2.6 * open, -1.35 + 2.6 * open, u) * smoothstep(1.02 - shut, 0.90 - shut, a), belly = pow(max(0.0, 1.0 - u * u), 0.9);
    float mid = vShape.z * u * u + 0.010 * (noise(vec2(u * 2.4 + seed, 1.0)) - 0.5), off = vAt.y - mid, side = sign(off), way = side * u + seed + side * 5.0;
    float torn = 0.52 + 0.50 * noise(vec2(way * 1.9, 3.0)) + 0.70 * tongue(way, 2.1) + 0.34 * tongue(way + 0.4, 5.3) - 0.07 * noise(vec2(way * 17.0, 2.0)), wide = vShape.y * belly * torn * smoothstep(0.05, 1.0, open) * (1.0 - shut) * (1.0 - shut), edge = abs(off) - wide;
    float inside = smoothstep(px, -px, edge) * drawn, lean = way * 0.030 + 0.016 * noise(vec2(way * 2.6, 4.0)), sweep = abs(off) - lean, hair = noise(vec2(way * 1.9, sweep * 125.0)), comb = noise(vec2(way * 4.5 + 5.0, sweep * 300.0)), crowd = smoothstep(0.30, 0.72, noise(vec2(way * 1.7 + 2.0, 31.0)));
    // Derin gece: laciverten mora bulanan samanyolu; dibi bile siyah değildir.
    vec2 deep = vec2(vAt.x, off); float band = exp(-pow((off + 0.018 * sin(u * 4.0 + seed)) / (vShape.y * 0.42), 2.0)), cloud = noise(deep * vec2(13.0, 26.0) + seed) * 0.6 + noise(deep * vec2(34.0, 60.0) - seed) * 0.4;
    vec3 night = mix(vec3(0.010, 0.012, 0.050), vec3(0.030, 0.034, 0.135), cloud) + band * cloud * cloud * vec3(0.19, 0.10, 0.25) + band * smoothstep(0.62, 0.9, cloud) * vec3(0.30, 0.22, 0.26);
    night += dust(vAt * 62.0 + seed, 0.62) + dust(vAt * 31.0 + seed * 3.0, 0.80) * 1.3; night += vec3(1.1, 0.98, 0.8) * star(deep - vec2(vShape.x * 0.26, vShape.y * 0.10), 0.030, px * 0.6) * (0.75 + 0.25 * sin(uTime * 9.0)) * (1.0 - uPlain);
    c = vec4(night, 1.0) * inside;
    // Dışarıda kuru mürekkep telleri, ağız boyunca süpürülmüş altın: düz ışık halkası değil, kalınlığı değişen, yer yer kopan fırça.
    float outer = step(0.0, edge) * drawn * belly, far = max(edge, 0.0) / (0.005 + 0.052 * crowd * torn), ink = outer * smoothstep(1.0, 0.1, far) * smoothstep(0.50, 0.66, comb) * 0.5; c = mix(c, vec4(vec3(0.050, 0.026, 0.060), 1.0), ink * (1.0 - inside));
    float lash = outer * smoothstep(1.0, 0.0, far) * smoothstep(0.50, 0.62, hair + 0.10 * crowd - 0.16 * far) * (1.0 - shut); c.rgb = c.rgb * (1.0 - lash * 0.85) + mix(deepTone, mix(gold, vTone, 0.45), hair) * lash * 0.95; c.a = max(c.a, lash * 0.9);
    float press = smoothstep(0.2, 0.85, noise(vec2(way * 2.2, 21.0))) * (0.4 + 0.6 * torn), thick = (0.0008 + 0.0066 * press * press) * (0.35 + 0.65 * belly) + 0.0018 * shut, near = abs(edge + thick * 0.4) / (thick + px * 0.55), rim = exp(-near * near) * drawn * smoothstep(0.20, 0.55, press + comb * 0.45) * clamp(thick / px, 0.7, 1.0), hot = smoothstep(0.15, 0.80, press) * rim;
    c.rgb = c.rgb * (1.0 - rim) + mix(mix(gold, vTone, 0.4), white, hot) * rim; c.a = max(c.a, rim);
    float flash = shut * (1.0 - shut) * 4.0 * (1.0 - uPlain), spark = star(vec2(vAt.x, off), 0.085 * flash, px) * flash; c.rgb = c.rgb * (1.0 - spark) + white * spark; c.a = max(c.a, spark);
    c *= 1.0 - smoothstep(0.8, 1.0, shut);
  }
  gl_FragColor = c * (1.0 - uGhost); if (gl_FragColor.a < 0.004) discard;
  #include <colorspace_fragment>
}`;

/** Bir yarığın çizilen hâli; silah her karede yazar. */
export interface Gate {
  /** Ortası, dünyada; w açıklığı 0..1. */ readonly at: Vector4;
  /** Silahın girdiği yön; w açıldığından beri geçen süre, sn. */ readonly into: Vector4;
  /** Yırtığın boyu; sıfırsa bakana dik durur. w kapanışı 0..1. */ readonly along: Vector4;
}

export class Rift {
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  readonly gates: readonly Gate[];
  private readonly shapes: Vector4[]; /** rgb kademenin rengi, w yırtığın çizimi. */ private readonly tones: Vector4[];

  constructor() {
    const g = new InstancedBufferGeometry(), quad = new PlaneGeometry(1, 1), count = GATES * (GRAINS + 1), seeds = new Float32Array(count * 4); g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.instanceCount = count;
    // Taneler altın oranla dizilir: rastgele görünür, her açılışta aynıdır.
    for (let i = 0; i < count; i++) { const n = i % (GRAINS + 1) - 1; seeds.set([Math.floor(i / (GRAINS + 1)), n < 0 ? -1 : (n * PHI) % 1, (n * PHI * 7 + 0.3) % 1, (n * PHI * 13 + 0.6) % 1], i * 4); }
    g.setAttribute('aSeed', new InstancedBufferAttribute(seeds, 4));
    const four = (): Vector4[] => Array.from({ length: GATES }, () => new Vector4()), at = four(), into = four(), along = four(); this.shapes = four(); this.tones = four();
    this.gates = at.map((a, i) => ({ at: a, into: into[i]!, along: along[i]! }));
    this.mesh = new Mesh(g, new ShaderMaterial({
      uniforms: { uAt: { value: at }, uInto: { value: into }, uAlong: { value: along }, uShape: { value: this.shapes }, uTone: { value: this.tones }, uPlain: { value: 0 }, uTime: paintUniforms.uTime, uGhost: heroGhost }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    }));
    this.mesh.name = 'yarik'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 3;
  }
  /** Hareketi azaltan için: tanesiz, kıvılcımsız. */ set plain(on: boolean) { this.mesh.material.uniforms.uPlain!.value = Number(on); }
  /** Her açılış yeni bir yırtıktır; açık yarığın kenarı değişmez. */
  shape(i: number, c: Cutout, tier: Tier): void { const { r, g, b } = TONES[tier], tone = this.tones[i]!; this.shapes[i]!.set(c.long, c.wide, c.bend, c.slant); tone.set(r, g, b, this.gates[i]!.at.w > 0 ? tone.w : (tone.w + PHI) % 1); }
  /** Açık yarık yoksa hiç çizilmez. */
  settle(): void { this.mesh.visible = this.gates.some((g) => g.at.w > 0); }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
const PHI = 0.618034;
