/** Boyalı gök kubbe: saat geçişi, yüksek ince bulut, güneş, ay, yıldız, yarım mühür ve toplanan fırtına tavanı. */
import { Color, LessEqualDepth, Mesh, type Scene, ShaderMaterial, type Texture, Vector3, Vector4 } from 'three';
import type { GameContext, Quality } from '../contracts';
import { SEAL_DIRECTION, SEAL_RADIUS } from '../core/seal';
import { CloudCards } from './cloudCards';
import { CloudVolume } from './cloudVolume';
import { triangle } from './fullscreen';
import { NOISE, SKY_TONE } from './glsl';
import { paintUniforms } from './uniforms';

/** Yamalı yay: çemberin son çizgiyle kapanan payı. */
const PATCH = [0.86, 0.995] as const;

export const makeSkyUniforms = () => ({
  uCloudLit: { value: new Color() }, uCloudDark: { value: new Color() },
  uDisc: { value: new Color() }, uStars: { value: 0 }, uMoonDir: { value: new Vector3() },
  /** x tamamlanma 0..1, y parlaklık, z yama */ uSeal: { value: new Vector4(0.5, 1, 0, 0) },
  uSealDir: { value: SEAL_DIRECTION.clone() },
  /** xz merkez, z miktar, w karartma */ uGather: { value: new Vector4() },
  uTint: { value: new Color(1, 1, 1) },
  /** x küme bulut, y ince bulut, z kuzey ışığı */ uAir: { value: new Vector3(1, 1, 0) },
  /** Ucuzlatma: 0 yüksek, 1 orta, 2 düşük kalite */ uCheap: { value: 0 },
});
const CHEAP: Record<Quality, number> = { high: 0, mid: 1, low: 2, ultra: 0 };
export type SkyUniforms = ReturnType<typeof makeSkyUniforms>;

const SHARED = /* glsl */`
uniform float uTime; uniform sampler2D uBrush, uFeather; uniform vec4 uFlash; uniform vec2 uFlashAt; uniform vec4 uWind;
uniform vec3 uCloudLit, uCloudDark, uDisc, uMoonDir, uSealDir, uTint; uniform float uStars; uniform vec4 uSeal, uGather; uniform vec3 uAir; uniform int uCheap;
const float TAU = 6.2831853;
/** pow(eksi, 2.) bazı kartlarda NaN verir. */
float sq(float x){ return x * x; }
${NOISE}${SKY_TONE}
`;

const SKY_VERTEX = /* glsl */`
varying vec3 vRay;
void main(){
  vec4 p = inverse(projectionMatrix) * vec4(position.xy, 1., 1.);
  vRay = transpose(mat3(viewMatrix)) * (p.xyz / p.w);
  gl_Position = vec4(position.xy, 1., 1.);
}`;

const SKY_FRAGMENT = /* glsl */`
varying vec3 vRay;
${SHARED}
/** Göğe serilen darbe: ufukta küresel, tepede düzlemsel; dikiş görünmez. */
vec3 skyStroke(vec3 d, float scale, float tilt){
  vec2 s = vec2(atan(d.x, -d.z) / TAU, asin(clamp(d.y, -1., 1.)) / TAU);
  s = vec2(s.x + s.y * tilt, s.y);
  float lod = 1.2;
  vec3 a = textureLod(uBrush, s * vec2(4., 7.) * scale, lod).rgb; if (d.y < .72) return a - .5;
  vec3 b = textureLod(uBrush, d.xz * .7 * scale + .4, lod).rgb;
  return mix(a, b, smoothstep(.72, .92, d.y)) - .5;
}
vec3 dome(vec3 d, vec3 s){
  return skyTone(d, d.y + s.y * .11 + s.x * .035) * (1. + s.y * .16 + s.z * .1);
}
/** Yüksek bulut: rüzgârın taradığı tüyler, iki kat; her kat gökte ayrı hızla akar. */
vec3 highClouds(vec3 d, vec3 s, vec3 c){
  vec2 p = d.xz / (max(d.y, 0.) + .2) + s.xy * .01, go = uTime * .0011 * uWind.xy;
  vec2 q = mat2(.93, .37, -.37, .93) * p, r = mat2(.98, -.2, .2, .98) * p;
  vec3 a = texture2D(uFeather, q * vec2(.19, .26) + go).rgb, b = texture2D(uFeather, r * vec2(.13, .2) + go * .6 + .43).rgb;
  if (d.y < .015) return c;
  float where = smoothstep(.2, .6, b.b * .75 + s.y * .05 + (uAir.y - 1.) * .3 + .08), body = a.r * where * (.42 + .8 * a.g) + b.g * .5 * smoothstep(.35, .8, a.b) + b.r * .5 * where;
  body = smoothstep(.03, .62, body) * smoothstep(.03, .24, d.y) * min(1., uAir.y);
  float sunny = pow(max(0., dot(d, uSunDisc) * .5 + .5), 3.);
  vec3 tone = mix(mix(uCloudDark, uCloudLit, .45), uCloudLit, clamp(sunny * .9 + body * .35 - .1, 0., 1.));
  return mix(c, tone * (1. + s.y * .12), body * .84);
}
vec3 stars(vec3 d){
  if (uStars < .01 || d.y < 0.) return vec3(0);
  vec2 p = vec2(atan(d.x, -d.z) * 34. * sqrt(1. - d.y * d.y * .9), d.y * 40.), i = floor(p), f = fract(p);
  vec2 h = hash22(i), o = f - .2 - h * .6; float size = hash12(i + 7.), on = step(.68, hash12(i + 31.));
  float twinkle = .72 + .28 * sin(uTime * (1.2 + size * 2.) + h.x * 40.);
  float dab = smoothstep(.11 * size + .035, .0, length(o * vec2(1., 1.25)));
  float band = fbm(vec2(dot(d, vec3(.5, .3, .8)) * 9., dot(d, vec3(-.7, .7, .1)) * 3.)) * exp(-sq(dot(d, normalize(vec3(-.7, .45, .55))) * 3.2));
  return (vec3(.85, .9, 1.2) * dab * on * twinkle * (.35 + size * 1.5) + vec3(.16, .15, .32) * band) * uStars * smoothstep(0., .25, d.y);
}
/** Kuzey ışığı: üç dalgalı perde; alt kenarı keskin, yukarı doğru ışınlara ayrılıp morarır. */
vec3 aurora(vec3 d, vec3 s){
  if (uAir.z < .01 || d.y < .02) return vec3(0); int count = 3 - uCheap / 2;
  vec2 q = normalize(d.xz); float az = atan(d.x, -d.z), el = asin(d.y), t = uTime; vec3 sum = vec3(0);
  for (int i = 0; i < count; i++) {
    float k = float(i), wave = sin(az * 2. + t * .05 + k * 2.3) * .09 + sin(az * 5. - t * .07 + k * 4.) * .035 + (vnoise(q * 3.4 + k * 9. + t * .02) - .5) * .3;
    float y = el - (.2 + .2 * k + wave) + s.x * .02;
    float ray = vnoise(q * (17. + 9. * k) + vec2(wave * 14. + t * .06, k * 7.)), fine = uCheap > 0 ? s.z * 1.4 + .5 : vnoise(q * 74. + vec2(wave * 30., t * .16));
    float veil = smoothstep(-.03, .015, y) * exp(-max(y, 0.) * (3.2 + 5. * (1. - ray))) * (.3 + ray * 1.1) * (.62 + .6 * fine);
    float reach = smoothstep(.36, .7, vnoise(q * 1.7 + k * 5.3 + t * .012));
    vec3 tone = mix(vec3(.1, .95, .42), vec3(.08, .62, .75), smoothstep(.02, .22, y)); tone = mix(tone, vec3(.72, .2, .72), smoothstep(.14, .46, y + .12 * fine));
    sum += tone * veil * reach * (1. - .24 * k);
  }
  return sum * uAir.z * smoothstep(.02, .2, d.y) * (.85 + s.y * .8);
}
vec3 sunAndMoon(vec3 d, vec3 s, vec3 c){
  float a = acos(clamp(dot(d, uSunDisc), -1., 1.));
  c = mix(c, uDisc, smoothstep(.034, .029, a + s.x * .004));
  vec3 q = d - uMoonDir * dot(d, uMoonDir); float m = length(q), cut = length(q - vec3(.013, .006, 0.));
  float crescent = smoothstep(.03, .027, m) * smoothstep(.022, .027, cut);
  return c + uStars * step(0., dot(d, uMoonDir)) * (vec3(1.5, 1.6, 1.9) * crescent + vec3(.2, .26, .5) * exp(-m * 14.) * .5);
}
/** İnce çizgi: w piksel, yumuşak kenar. px dallanmadan önce hesaplanır; döngü içindeki türev bozuk değer verir. */
float line(float x, float w, float px){ return smoothstep(px * (w + 1.), px * w * .4, abs(x)); }
vec3 seal(vec3 d, float px){
  if (uSeal.y < .001) return vec3(0);
  float along = dot(d, uSealDir); if (along < .8) return vec3(0);
  vec3 r = normalize(cross(uSealDir, vec3(0, 1, 0))), u = cross(r, uSealDir);
  vec2 q = vec2(dot(d, r), dot(d, u)) / along / ${SEAL_RADIUS.toFixed(3)};
  float rad = length(q), turn = fract(atan(q.x, q.y) / -TAU + .07), done = uSeal.x;
  float drawn = smoothstep(done, done - .012, turn) * (.55 + .45 * smoothstep(done, done - .2, turn));
  float ring = line(rad - 1., .9, px) + line(rad - .945, .45, px) * .7 + line(rad - 1.03, .4, px) * .35;
  float tick = abs(fract(turn * 48. + .5) - .5) / 48. * TAU;
  ring += smoothstep(.006, .002, tick) * step(.945, rad) * step(rad, .985) * .5;
  float knots = 0.;
  for (int i = 0; i < 8; i++) {
    float k = (float(i) + .35) / 8., a = (k - .07) * TAU; if (k > done) break;
    vec2 o = q - vec2(-sin(a), cos(a)) * .972; float size = mod(float(i), 2.) < .5 ? 1. : .6;
    vec2 t = vec2(dot(o, vec2(cos(a), sin(a))), dot(o, vec2(-sin(a), cos(a))));
    knots += line(length(o) - .052 * size, .7, px) + smoothstep(.17 * size, .0, abs(t.y)) * line(t.x, .5, px) + smoothstep(.17 * size, .0, abs(t.x)) * line(t.y, .5, px);
    knots += exp(-dot(o, o) * 420.) * .8;
  }
  float halo = exp(-sq((rad - .97) * 11.)) * .13;
  // Yama: altın çizginin sürmediği, elle doldurulmuş tebeşir yay. Mat durur, yer yer dökülmüştür.
  float lime = uSeal.z * smoothstep(${PATCH[0].toFixed(3)}, ${(PATCH[0] + 0.006).toFixed(3)}, turn) * smoothstep(${PATCH[1].toFixed(3)}, ${(PATCH[1] - 0.006).toFixed(3)}, turn);
  float crumb = fract(sin(dot(floor(vec2(turn * 620., rad * 90.)), vec2(12.99, 78.23))) * 43758.5), worn = .5 + .5 * sin(turn * 190. + sin(turn * 71.) * 3.);
  float chalk = smoothstep(.05, .03, abs(rad - .975)) * (.35 + .65 * crumb) * (.55 + .45 * worn);
  return vec3(1.05, .84, .5) * ((ring + halo) * drawn + knots * .9) * uSeal.y * (1. - lime * .88) + vec3(.5, .53, .6) * chalk * lime * uSeal.y;
}
/** x ekseninde period ile yinelenen gürültü: açısal dikiş kalmaz. */
float ringNoise(vec2 p, float period){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float x0 = mod(i.x, period), x1 = mod(i.x + 1., period);
  return mix(mix(hash12(vec2(x0, i.y)), hash12(vec2(x1, i.y)), f.x), mix(hash12(vec2(x0, i.y + 1.)), hash12(vec2(x1, i.y + 1.)), f.x), f.y);
}
/** Hedefin üstünde dönen fırtına tavanı. Ufkun kenarı açık kalır ki gün ışığı alttan sızsın. */
vec3 storm(vec3 d, vec3 s, vec3 c){
  float amount = uGather.z; if (amount < .002 || d.y < .004) return c;
  float t = max(60., 430. - cameraPosition.y) / d.y; vec2 p = cameraPosition.xz + d.xz * t - uGather.xy;
  float R = length(p) + 1., a = atan(p.y, p.x) / TAU - uTime * .006, lr = log(R), grow = uTime * .02;
  // x sarmal kollara diktir ve tam sayıda döner (dikişsiz), y kol boyunca akar.
  float lod = clamp(log2(t / 700.), 0., 4.);
  vec3 b1 = textureLod(uBrush, vec2(lr * .5 - grow, a * 2. + lr * .62), lod).rgb, b2 = textureLod(uBrush, vec2(lr * 1.1 - grow * 1.4 + .3, a * 5. + lr * 1.5), lod).rgb;
  float bent = (b1.g - .5) * .5 + (b2.g - .5) * .3;
  float arms = ringNoise(vec2(a * 5. + lr * 1.7 + bent, lr * 2.1 - grow), 5.), folds = ringNoise(vec2(a * 13. + lr * 4.2 + bent * 2., lr * 5. - grow * 1.5), 13.), curls = ringNoise(vec2(a * 34. + lr * 10. + bent * 3., lr * 11. - grow * 2.), 34.);
  float mass = arms * .5 + folds * .3 + curls * .2 + bent * .12, relief = (b1.r - .5) * .5 + (b2.r - .5) * .5 + (b1.b - .5) * .4;
  float reach = mix(3200., -900., smoothstep(0., .8, amount)), eye = 52. * smoothstep(.72, 1., amount);
  float body = smoothstep(reach - 260., reach + 520., R + (mass - .5) * 900.) * smoothstep(eye * .55, eye * 1.25 + 1., R + (mass - .5) * 60.);
  body *= smoothstep(.004, .085, d.y + s.y * .03);
  float ridge = smoothstep(.5, .74, mass + relief * .22);
  vec3 dark = vec3(.02, .013, .06), mids = vec3(.1, .06, .23), light = vec3(.36, .21, .58);
  vec3 k = mix(dark, mids, smoothstep(.32, .54, mass + relief * .2)); k = mix(k, light, ridge * .66);
  k = mix(k, uSkyGlow * .5, exp(-d.y * 7.) * max(0., dot(d, uSunDisc)) * .7);
  k *= mix(1., .55, exp(-R / 260.)) * (1. + s.y * .3) * uTint;
  k += vec3(.8, .62, 1.25) * exp(-abs(R - eye * 1.15) / 46.) * smoothstep(.75, 1., amount) * (.45 + ridge);
  float pulse = pow(max(0., ringNoise(vec2(a * 5. + uTime * .3, lr * 2. + floor(uTime * 2.2) * 5.), 5.) - .66) * 3., 2.) * amount * (1. - fract(uTime * 2.2));
  k += vec3(.5, .4, 1.) * (pulse * .8 + uFlash.a * 2.4 * exp(-R / 420.)) * (.25 + ridge);
  return mix(c, k, body);
}
void main(){
  vec3 d = normalize(vRay), s = skyStroke(d, 1.6, .55); float px = length(fwidth(d)) / ${SEAL_RADIUS.toFixed(3)} * .7;
  vec3 c = dome(d, s) + stars(d) + aurora(d, s);
  c = sunAndMoon(d, s, c);
  c = highClouds(d, s, c);
  c += seal(d, px) * (1. - uGather.z * .75);
  c *= mix(vec3(1), uTint * .34, uGather.w * smoothstep(-.02, .35, d.y));
  c = storm(d, s, c);
  c += uFlash.rgb * uFlash.a * .22;
  vec3 flat_ = normalize(vec3(d.x, max(d.y, 0.), d.z));
  gl_FragColor = vec4(mix(c, skyTone(flat_, flat_.y), smoothstep(.022, .004, d.y)), 1.);
}`;

export interface SkyTextures { sheetA: Texture; sheetB: Texture; feather: Texture }

export class Sky {
  readonly uniforms = makeSkyUniforms();
  readonly volume: CloudVolume;
  private readonly scene: Scene;
  private readonly dome: Mesh;
  private readonly cards: CloudCards;

  constructor(ctx: GameContext, textures: SkyTextures) {
    this.scene = ctx.scene;
    this.dome = new Mesh(triangle(), new ShaderMaterial({
      uniforms: { ...paintUniforms, ...this.uniforms, uFeather: { value: textures.feather } }, vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, depthWrite: false, depthFunc: LessEqualDepth,
    }));
    // Kubbe en son katı nesne olarak çizilir: yalnız görünen gök pikselleri hesaplanır.
    this.dome.name = 'gök'; this.dome.renderOrder = 900; this.dome.frustumCulled = false;
    ctx.scene.add(this.dome);
    this.cards = new CloudCards(ctx.scene, this.uniforms, textures.sheetA, textures.sheetB);
    this.volume = new CloudVolume(ctx.renderer, ctx.scene, ctx.rng.fork('bulut'), this.uniforms, ctx.quality);
    this.setQuality(ctx.quality);
  }

  setQuality(q: Quality): void { this.uniforms.uCheap.value = CHEAP[q]; this.volume.setQuality(q); }

  dispose(): void {
    this.scene.remove(this.dome); this.dome.geometry.dispose(); (this.dome.material as ShaderMaterial).dispose();
    this.cards.dispose(); this.volume.dispose();
  }
}
