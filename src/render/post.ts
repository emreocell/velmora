/** Son işleme zinciri: sahne, güneş huzmesi, parıltı, ton ve renk düzeni, yönlü fırça süzgeci. */
import { type Camera, DepthTexture, HalfFloatType, LinearFilter, type Scene, type Texture, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget } from 'three';
import type { Quality } from '../contracts';
import { FrameTimer } from './gpuTimer';
import type { Pace } from './pace';
import { UPSCALE } from './upscale';
import { Pass } from './fullscreen';

interface Level { samples: number; bloom: number; rays: boolean; brush: boolean }
const LEVELS: Record<Quality, Level> = {
  low: { samples: 0, bloom: 2, rays: false, brush: false },
  mid: { samples: 2, bloom: 3, rays: true, brush: true },
  high: { samples: 4, bloom: 4, rays: true, brush: true },
  ultra: { samples: 4, bloom: 4, rays: true, brush: true },
};

/** Geçersiz, sonsuz ve eksi ışık parlamaya sızıp büyümesin. Üst sınır yarım duyarlıktaki sonsuzun çok altındadır. */
const CLEAN = /* glsl */`
const float LIGHT_MAX = 512.;
vec3 clean(vec3 c){ return min(vec3(c.r > 0. ? c.r : 0., c.g > 0. ? c.g : 0., c.b > 0. ? c.b : 0.), vec3(LIGHT_MAX)); }
`;

/** Sol ve alt sınırı ClampToEdge korur. Karşı kenarda son geçerli pikselin merkezinde dur. */
const WINDOW = /* glsl */`
uniform vec4 uPart;
vec2 within(vec2 uv, vec4 part){ return min(uv * part.xy, part.zw); }
vec2 sourceUv(vec2 uv){ return within(uv, uPart); }
`;

/** Açık gök küçük dokuya bir kez okunur; ışın yürüyüşü yalnız bunu gezer. */
const OPEN_SKY = /* glsl */`${WINDOW}${CLEAN}
uniform sampler2D uScene, uDepth; uniform vec3 uSun;
void main(){ vec2 uv = sourceUv(vUv); outColor = vec4(uSun.z > 0. && texture(uDepth, uv).r > .99999 ? min(clean(texture(uScene, uv).rgb), vec3(1.6)) : vec3(0), 1.); }`;

const RAYS = /* glsl */`${WINDOW}
uniform sampler2D uSource; uniform vec3 uSun; uniform float uAspect;
void main(){
  if (uSun.z <= 0.) { outColor = vec4(0); return; }
  vec2 d = (uSun.xy - vUv) * .085; float n = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
  vec2 p = vUv + d * n; vec3 s = vec3(0); float w = 1., total = 0.;
  for (int i = 0; i < 12; i++) {
    // Güneş çerçevenin dışında olabilir: sönüm kesilmemiş yere göre sayılır.
    vec2 q = (p - uSun.xy) * vec2(uAspect, 1.);
    s += texture(uSource, sourceUv(p)).rgb * exp(-dot(q, q) * 5.) * w; total += w; w *= .93; p += d;
  }
  outColor = vec4(s / total * uSun.z, 1.);
}`;

const DOWN = /* glsl */`${WINDOW}${CLEAN}
uniform sampler2D uSource; uniform vec2 uTexel; uniform float uFloor;
vec3 tap(vec2 uv){ return clean(texture(uSource, sourceUv(uv)).rgb); }
void main(){
  vec3 c = tap(vUv) * 4. + tap(vUv + uTexel) + tap(vUv - uTexel) + tap(vUv + vec2(uTexel.x, -uTexel.y)) + tap(vUv + vec2(-uTexel.x, uTexel.y));
  c = min(c / 8., vec3(12.));
  float l = max(c.r, max(c.g, c.b));
  outColor = vec4(c * smoothstep(uFloor * .6, uFloor * 1.6 + .0001, l + .0001), 1.);
}`;

const UP = /* glsl */`${WINDOW}
uniform sampler2D uSource; uniform sampler2D uBase; uniform vec4 uBasePart; uniform vec2 uTexel;
void main(){
  vec3 c = vec3(0);
  c += texture(uSource, sourceUv(vUv + uTexel * vec2(1, 0))).rgb + texture(uSource, sourceUv(vUv - uTexel * vec2(1, 0))).rgb + texture(uSource, sourceUv(vUv + uTexel * vec2(0, 1))).rgb + texture(uSource, sourceUv(vUv - uTexel * vec2(0, 1))).rgb;
  c += .5 * (texture(uSource, sourceUv(vUv + uTexel)).rgb + texture(uSource, sourceUv(vUv - uTexel)).rgb + texture(uSource, sourceUv(vUv + uTexel * vec2(1, -1))).rgb + texture(uSource, sourceUv(vUv + uTexel * vec2(-1, 1))).rgb);
  outColor = vec4(texture(uBase, within(vUv, uBasePart)).rgb * .55 + c / 6. * .7, 1.);
}`;

/** Doğrusal ışığı ekrana indirir. Rengi soldurmayan omuz: yarı kanal başına, yarı parlaklığa göre. */
const TONE = /* glsl */`${WINDOW}${CLEAN}
uniform vec4 uGlowPart;
uniform sampler2D uScene, uBloom, uRays; uniform float uExposure, uBloomAmount, uGray; uniform vec3 uLift;
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
void main(){
  vec3 c = clean(texture(uScene, sourceUv(vUv)).rgb);
  #ifdef RAYS
    c += texture(uRays, within(vUv, uGlowPart)).rgb * .17;
  #endif
  c = max(vec3(0), c + texture(uBloom, within(vUv, uGlowPart)).rgb * uBloomAmount) * uExposure;
  float l = max(luma(c), 1e-4);
  c = mix(c * ((1. - exp(-l * 1.25)) / l), 1. - exp(-c * 1.25), .62);
  c += uLift * pow(1. - clamp(luma(c), 0., 1.), 5.);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .62);
  l = luma(c); c = mix(vec3(l), c, 1.13);
  c = mix(c, vec3(smoothstep(.08, .8, l)), uGray);
  outColor = vec4(clamp(c, 0., 1.), luma(c));
}`;

const TENSOR = /* glsl */`${WINDOW}
uniform sampler2D uSource; uniform vec2 uTexel;
float g(vec2 o){ return texture(uSource, sourceUv(vUv + o * uTexel)).a; }
void main(){
  float a = g(vec2(-1, -1)), b = g(vec2(0, -1)), c = g(vec2(1, -1)), d = g(vec2(-1, 0)), e = g(vec2(1, 0)), f = g(vec2(-1, 1)), h = g(vec2(0, 1)), i = g(vec2(1, 1));
  float x = (c + 2. * e + i - a - 2. * d - f) * .25, y = (f + 2. * h + i - a - 2. * b - c) * .25;
  outColor = vec4(x * x, y * y, x * y, 1.);
}`;

const SMOOTH = /* glsl */`${WINDOW}
uniform sampler2D uSource; uniform vec2 uTexel;
void main(){
  vec3 s = texture(uSource, sourceUv(vUv)).rgb * .2270;
  s += (texture(uSource, sourceUv(vUv + uTexel * 1.385)).rgb + texture(uSource, sourceUv(vUv - uTexel * 1.385)).rgb) * .3162;
  s += (texture(uSource, sourceUv(vUv + uTexel * 3.231)).rgb + texture(uSource, sourceUv(vUv - uTexel * 3.231)).rgb) * .0703;
  outColor = vec4(s, 1.);
}`;

/** Yönlü Kuwahara: sekiz dilimin en sakin olanı kazanır; pencere kenar boyunca uzar.
 *  Dönüşte ince çizgiler özgün resimden geri verilir, yani başak bulamaca dönmez. */
const BRUSHWORK = /* glsl */`${WINDOW}
uniform sampler2D uSource, uTensor; uniform vec4 uTensorPart; uniform vec2 uTexel; uniform float uRadius, uKeep; uniform float uTime;
const float ZETA = .5, ETA = .55;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// Eş parlaklıktaki renk sınırları Sobel tensöründe görünmez.
bool flatColor(vec3 here){
  const float TOLERANCE = 1. / 255., PAIR_CENTER = 1.5;
  vec3 delta = vec3(0.);
  for (int y = -1; y <= 1; ++y) for (int x = -1; x <= 1; ++x) {
    if (x == 0 && y == 0) continue;
    vec2 uv = sourceUv(vUv + vec2(x, y) * PAIR_CENTER * uTexel);
    delta = max(delta, abs(textureLod(uSource, uv, 0.).rgb - here));
  }
  return all(lessThanEqual(delta, vec3(TOLERANCE)));
}
const float FLAT_ENERGY = 1e-5;
vec3 paint(vec4 here, vec3 g){
  if (g.x + g.y < FLAT_ENERGY && flatColor(here.rgb)) return here.rgb;
  float root = sqrt(max(0., (g.x - g.y) * (g.x - g.y) + 4. * g.z * g.z)), l1 = .5 * (g.x + g.y + root), l2 = .5 * (g.x + g.y - root);
  vec2 dir = vec2(l1 - g.x, -g.z); dir = dot(dir, dir) > 1e-12 ? normalize(dir) : vec2(0., 1.);
  float A = l1 + l2 > 1e-9 ? (l1 - l2) / (l1 + l2) : 0.;
  float a = uRadius * clamp(1. + A, .5, 2.), b = uRadius / clamp(1. + A, .5, 2.);
  mat2 SR = mat2(.5 / a, 0., 0., .5 / b) * mat2(dir.x, -dir.y, dir.y, dir.x);
  // Elips: |SR (i, j)|² <= 1/4. Her satırın sınırı doğrudan çözülür, boş örnek gezilmez.
  float ea = dot(SR[0], SR[0]), eb = dot(SR[0], SR[1]) / ea, ec = dot(SR[1], SR[1]) - eb * eb * ea;
  int rows = int(sqrt(.25 / ec));
  // Sütunlar dört dilimdir (E çift, O tek): kırmızı, yeşil, mavi, ağırlık ve kare toplamı.
  vec4 er = vec4(here.r * .125), eg = vec4(here.g * .125), eB = vec4(here.b * .125), ew = vec4(.125), es = vec4(dot(here.rgb, here.rgb) * .125);
  vec4 or = er, og = eg, oB = eB, ow = ew, os = es;
  for (int j = 0; j <= rows; j++) {
    float y = float(j), reach = sqrt(max(0., (.25 - ec * y * y) / ea)), mid = -eb * y;
    for (float x = j == 0 ? 1. : ceil(mid - reach), end = floor(mid + reach); x <= end; x += 2.) {
      // Yan yana iki piksel tek okumada ortalanır; satır tekse sonuncusu yalnız kalır.
      float pair = x < end ? 1. : 0.; vec2 o = vec2(x + pair * .5, y), v = SR * o; float r2 = dot(v, v);
      vec2 q = ZETA - ETA * v * v; vec4 E = max(vec4(v.y, -v.x, -v.y, v.x) + q.xyxy, 0.); E *= E;
      v = .70710678 * vec2(v.x - v.y, v.x + v.y); q = ZETA - ETA * v * v; vec4 O = max(vec4(v.y, -v.x, -v.y, v.x) + q.xyxy, 0.); O *= O;
      float fall = (1. + pair) * exp(-12.5 * r2) / (dot(E, vec4(1)) + dot(O, vec4(1))); E *= fall; O *= fall;
      // Karşıt örnek aynı ağırlıkları dört dilim kaymış olarak kullanır.
      vec4 E2 = E.zwxy, O2 = O.zwxy; vec3 c = textureLod(uSource, sourceUv(vUv + o * uTexel), 0.).rgb, d = textureLod(uSource, sourceUv(vUv - o * uTexel), 0.).rgb; float cc = dot(c, c), dd = dot(d, d);
      er += c.r * E + d.r * E2; eg += c.g * E + d.g * E2; eB += c.b * E + d.b * E2; ew += E + E2; es += cc * E + dd * E2;
      or += c.r * O + d.r * O2; og += c.g * O + d.g * O2; oB += c.b * O + d.b * O2; ow += O + O2; os += cc * O + dd * O2;
    }
  }
  er /= ew; eg /= ew; eB /= ew; or /= ow; og /= ow; oB /= ow;
  vec4 t = 900. * abs(es / ew - er * er - eg * eg - eB * eB); t *= t; vec4 we = 1. / (1. + t * t);
  t = 900. * abs(os / ow - or * or - og * og - oB * oB); t *= t; vec4 wo = 1. / (1. + t * t);
  vec4 o = vec4(dot(er, we) + dot(or, wo), dot(eg, we) + dot(og, wo), dot(eB, we) + dot(oB, wo), dot(we, vec4(1)) + dot(wo, vec4(1)));
  return o.rgb / o.w;
}
void main(){
  vec4 here = texture(uSource, sourceUv(vUv));
  vec3 g = texture(uTensor, within(vUv, uTensorPart)).rgb;
  vec3 painted = paint(here, g), fine = here.rgb - painted;
  vec3 c = painted + fine * uKeep;
  vec2 q = vUv - .5; c *= 1. - dot(q, q) * .34;
  c += (hash(gl_FragCoord.xy) - .5) / 255.;
  outColor = vec4(c, 1.);
}`;

/** Düşük kalite çıkışı: ucuz kenar yumuşatma. */
const EDGES = /* glsl */`${WINDOW}
uniform sampler2D uSource; uniform vec2 uTexel;
void main(){
  vec4 m = texture(uSource, sourceUv(vUv));
  float a = texture(uSource, sourceUv(vUv + uTexel * vec2(-.5, -.5))).a, b = texture(uSource, sourceUv(vUv + uTexel * vec2(.5, -.5))).a, c = texture(uSource, sourceUv(vUv + uTexel * vec2(-.5, .5))).a, d = texture(uSource, sourceUv(vUv + uTexel * vec2(.5, .5))).a;
  float lo = min(m.a, min(min(a, b), min(c, d))), hi = max(m.a, max(max(a, b), max(c, d)));
  vec3 o = m.rgb;
  if (hi - lo > .06) {
    vec2 g = vec2((c + d) - (a + b), (a + c) - (b + d)); g = g / (max(abs(g.x), abs(g.y)) + .02) * uTexel;
    vec3 n = .5 * (texture(uSource, sourceUv(vUv - g * .33)).rgb + texture(uSource, sourceUv(vUv + g * .33)).rgb);
    vec3 f = n * .5 + .25 * (texture(uSource, sourceUv(vUv - g)).rgb + texture(uSource, sourceUv(vUv + g)).rgb);
    float l = dot(f, vec3(.2126, .7152, .0722)); o = l < lo || l > hi ? n : f;
  }
  vec2 q = vUv - .5; outColor = vec4(o * (1. - dot(q, q) * .34), 1.);
}`;

const none = (): { value: Texture | null } => ({ value: null });
const size = new Vector2(), projected = new Vector4();

function fit(target: WebGLRenderTarget, part: Vector4, w: number, h: number, divisor: number): void {
  const x = Math.ceil(w / divisor), y = Math.ceil(h / divisor);
  target.viewport.set(0, 0, x, y);
  part.set(x / target.width, y / target.height, (x - 0.5) / target.width, (y - 0.5) / target.height);
}

export class Post {
  /** İç çözünürlüğün ekrana oranı; son geçiş her zaman tam çözünürlükte boyar. */ scale = 1;
  private timer?: FrameTimer;
  /** Uyarlanan çözünürlük; açıkken çizimin GPU süresi ona bildirilir. */ pace: Pace | null = null;
  private level: Level;
  /** Boyanan pencere; sahne dokusu tam boydadır, pencere onun sol alt parçasıdır. */
  private width = 0;
  private height = 0;
  private readonly full = new Vector2();
  private readonly part = { value: new Vector4() };
  private readonly half = { value: new Vector4() };
  private readonly glow = { value: new Vector4() };
  private readonly parts: Vector4[] = [];
  private scene: WebGLRenderTarget | null = null;
  private rays: [open: WebGLRenderTarget, rays: WebGLRenderTarget] | null = null;
  private enlarged: WebGLRenderTarget | null = null;
  private readonly whole = new Vector4();
  private readonly upscale = new Pass('büyütme', {
    uSource: none(), uTensor: none(), uTensorPart: this.half, uSize: { value: new Vector2() },
  }, UPSCALE);
  private tone!: WebGLRenderTarget;
  private tensor: [WebGLRenderTarget, WebGLRenderTarget] | null = null;
  private down: WebGLRenderTarget[] = [];
  private up: WebGLRenderTarget[] = [];
  private readonly sun = { value: new Vector3() };
  private readonly openPass = new Pass('huzme', { uScene: none(), uDepth: none(), uSun: this.sun, uPart: this.part }, OPEN_SKY);
  private readonly raysPass = new Pass('huzme', { uPart: this.glow, uSource: none(), uSun: this.sun, uAspect: { value: 1 } }, RAYS);
  private readonly downPass = new Pass('parıltı', { uSource: none(), uTexel: { value: new Vector2() }, uPart: { value: this.part.value }, uFloor: { value: 0 } }, DOWN);
  private readonly upPass = new Pass('parıltı', { uPart: { value: this.glow.value }, uBasePart: { value: this.glow.value }, uSource: none(), uBase: none(), uTexel: { value: new Vector2() } }, UP);
  private readonly toneUniforms = {
    uGlowPart: this.glow, uScene: none(), uBloom: none(), uRays: none(), uExposure: { value: 1 }, uBloomAmount: { value: 0.2 }, uGray: { value: 0 }, uLift: { value: new Vector3(0.007, 0.004, 0.022) }, uPart: this.part,
  };
  private readonly tonePass = new Pass('ton', this.toneUniforms, TONE);
  private readonly toneRaysPass = new Pass('ton', this.toneUniforms, TONE, { RAYS: 1 });
  private readonly tensorPass = new Pass('yön', { uPart: this.part, uSource: none(), uTexel: { value: new Vector2() } }, TENSOR);
  private readonly smoothPass = new Pass('yön', { uPart: this.half, uSource: none(), uTexel: { value: new Vector2() } }, SMOOTH);
  private readonly brushPass = new Pass('fırça', { uPart: { value: this.part.value }, uTensorPart: this.half, uSource: none(), uTensor: none(), uTexel: { value: new Vector2() }, uRadius: { value: 4 }, uKeep: { value: 0.55 }, uTime: { value: 0 } }, BRUSHWORK);
  private readonly edgePass = new Pass('kenar', { uPart: this.part, uSource: none(), uTexel: { value: new Vector2() } }, EDGES);

  constructor(private readonly renderer: WebGLRenderer, quality: Quality) { this.level = LEVELS[quality]; }

  /** Son çizilen sahnenin derinliği. */ get depth(): Texture { return this.scene!.depthTexture!; }
  setQuality(q: Quality): void { if (this.level.samples !== LEVELS[q].samples) this.full.set(0, 0); this.level = LEVELS[q]; }
  setLook(exposure: number, gray: number): void { this.toneUniforms.uExposure.value = exposure; this.toneUniforms.uGray.value = gray; }

  /** En büyük doku olan sahne yalnız ekran değişince ayrılır; iç çözünürlük oynarken takılma olmaz. */
  private allocate(full: Vector2): WebGLRenderTarget {
    this.release(); this.scene?.depthTexture?.dispose(); this.scene?.dispose();
    this.full.copy(full); this.width = 0;
    const target = new WebGLRenderTarget(full.x, full.y, { type: HalfFloatType, samples: this.level.samples, depthTexture: new DepthTexture(full.x, full.y, UnsignedIntType) });
    // Pencere küçülmeden önce ayrılsın, yoksa doku pencere boyunda kurulur.
    this.renderer.initRenderTarget(target);
    const { x: w, y: h } = full;
    const hdr = (k: number): WebGLRenderTarget => new WebGLRenderTarget(Math.max(1, Math.ceil(w / k)), Math.max(1, Math.ceil(h / k)), { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.tone = new WebGLRenderTarget(w, h, { type: UnsignedByteType, depthBuffer: false });
    this.enlarged = this.level.brush ? this.tone.clone() : null;
    if (this.enlarged) {
      fit(this.enlarged, this.whole, w, h, 1);
      this.renderer.initRenderTarget(this.enlarged);
    }
    this.rays = this.level.rays ? [hdr(4), hdr(4)] : null;
    this.tensor = this.level.brush ? [hdr(2), hdr(2)] : null;
    for (let i = 0; i < this.level.bloom; i++) {
      const divisor = 4 * 2 ** i;
      this.parts.push(i ? new Vector4() : this.glow.value);
      this.down.push(hdr(divisor));
      if (i + 1 < this.level.bloom) this.up.push(hdr(divisor));
    }
    return target;
  }

  private resize(scene: WebGLRenderTarget, w: number, h: number): void {
    this.width = w; this.height = h;
    // MSAA yalnız etkin pencereyi çözer. Diğer hedeflerin fiziksel boyu sabit.
    scene.width = w; scene.height = h; scene.viewport.set(0, 0, w, h);
    fit(this.tone, this.part.value, w, h, 1);
    if (this.tensor) for (const t of this.tensor) fit(t, this.half.value, w, h, 2);
    if (this.rays) for (const t of this.rays) fit(t, this.glow.value, w, h, 4);
    for (let i = 0; i < this.down.length; i++) {
      fit(this.down[i]!, this.parts[i]!, w, h, 4 * 2 ** i);
      this.up[i]?.viewport.copy(this.down[i]!.viewport);
    }
  }

  /** sunDir: diskin yönü. rays: huzme gücü. */
  render(scene: Scene, camera: Camera, sunDir: Vector3, rays: number): void {
    const r = this.renderer;
    r.getDrawingBufferSize(size);
    if (!this.scene || !size.equals(this.full)) this.scene = this.allocate(size);
    size.multiplyScalar(this.scale).round();
    if (size.x !== this.width || size.y !== this.height) this.resize(this.scene, size.x, size.y);
    const { pace } = this;
    if (!pace?.adaptive) return this.draw(scene, camera, sunDir, rays);
    const timer = this.timer ??= new FrameTimer(r.getContext() as WebGL2RenderingContext);
    pace.measure(timer);
    timer.begin();
    try { this.draw(scene, camera, sunDir, rays); } finally { timer.end(); }
  }

  private draw(scene: Scene, camera: Camera, sunDir: Vector3, rays: number): void {
    const r = this.renderer, target = this.scene!;
    r.setRenderTarget(target);
    r.render(scene, camera);
    const autoReset = r.info.autoReset;
    r.info.autoReset = false;

    if (this.rays) {
      projected.set(sunDir.x, sunDir.y, sunDir.z, 0).applyMatrix4(camera.matrixWorldInverse);
      const ahead = -projected.z;
      projected.w = 1;
      projected.applyMatrix4(camera.projectionMatrix);
      const u = this.openPass.uniforms, [open, out] = this.rays;
      this.sun.value.set((projected.x / projected.w) * 0.5 + 0.5, (projected.y / projected.w) * 0.5 + 0.5, rays * Math.min(1, Math.max(0, (ahead - 0.15) * 2.5)));
      u.uScene.value = target.texture; u.uDepth.value = target.depthTexture;
      this.openPass.draw(r, open);
      this.raysPass.uniforms.uSource.value = open.texture; this.raysPass.uniforms.uAspect.value = this.width / this.height; this.raysPass.draw(r, out);
    }

    let source = target;
    for (let i = 0; i < this.down.length; i++) {
      const t = this.down[i]!;
      const u = this.downPass.uniforms;
      u.uSource.value = source.texture; u.uTexel.value.set((i ? 1 : 1.5) / source.viewport.z, (i ? 1 : 1.5) / source.viewport.w); u.uFloor.value = i ? 0 : 1.05; u.uPart.value = i ? this.parts[i - 1]! : this.part.value;
      this.downPass.draw(r, t); source = t;
    }
    for (let i = this.down.length - 2; i >= 0; i--) {
      const u = this.upPass.uniforms;
      u.uPart.value = this.parts[i + 1]!; u.uBasePart.value = this.parts[i]!;
      u.uSource.value = source.texture; u.uBase.value = this.down[i]!.texture; u.uTexel.value.set(1 / source.viewport.z, 1 / source.viewport.w);
      this.upPass.draw(r, this.up[i]!); source = this.up[i]!;
    }

    this.toneUniforms.uScene.value = target.texture; this.toneUniforms.uBloom.value = source.texture; this.toneUniforms.uRays.value = this.rays?.[1].texture ?? null;
    (this.rays ? this.toneRaysPass : this.tonePass).draw(r, this.tone);

    if (this.tensor) {
      const [a, b] = this.tensor;
      this.tensorPass.uniforms.uSource.value = this.tone.texture; this.tensorPass.uniforms.uTexel.value.set(1.5 / this.width, 1.5 / this.height);
      this.tensorPass.draw(r, a);
      const s = this.smoothPass.uniforms;
      s.uSource.value = a.texture; s.uTexel.value.set(1.2 / a.viewport.z, 0); this.smoothPass.draw(r, b);
      s.uSource.value = b.texture; s.uTexel.value.set(0, 1.2 / a.viewport.w); this.smoothPass.draw(r, a);
      const u = this.brushPass.uniforms;
      let paper = this.tone;
      if (this.enlarged && (this.width < this.full.x || this.height < this.full.y)) {
        const zoom = this.upscale.uniforms;
        zoom.uSource.value = this.tone.texture; zoom.uTensor.value = a.texture;
        zoom.uSize.value.set(this.width, this.height);
        this.upscale.draw(r, this.enlarged);
        paper = this.enlarged;
      }
      u.uPart.value = paper === this.tone ? this.part.value : this.whole;
      u.uSource.value = paper.texture; u.uTensor.value = a.texture;
      u.uTexel.value.set(1 / paper.width, 1 / paper.height);
      u.uRadius.value = Math.min(6, (3 * this.height) / 900);
      this.brushPass.draw(r, null);
    } else {
      this.edgePass.uniforms.uSource.value = this.tone.texture; this.edgePass.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
      this.edgePass.draw(r, null);
    }
    r.info.autoReset = autoReset;
  }

  private release(): void {
    for (const t of [this.tone, this.enlarged, ...(this.rays ?? []), ...(this.tensor ?? []), ...this.down, ...this.up]) t?.dispose();
    this.parts.length = this.down.length = this.up.length = 0;
  }

  dispose(): void {
    this.timer?.dispose();
    this.release(); this.scene?.depthTexture?.dispose(); this.scene?.dispose();
    for (const p of [this.openPass, this.raysPass, this.downPass, this.upPass, this.tonePass, this.toneRaysPass, this.tensorPass, this.smoothPass, this.upscale, this.brushPass, this.edgePass]) p.dispose();
  }
}
