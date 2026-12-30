/** Çantanın resmi: bulanan dünya, ayak altındaki fırça lekesi, kahraman ve ikisini açıp kapatan fırça hamleleri. */
import { type Texture, Vector2, Vector4 } from 'three';
import { Pass } from '../../render/fullscreen';

const LIGHT = 'float light(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }';
/** Dünyanın son işlemesiyle aynı ton eğrisi. */
export const TONE = /* glsl */`
${LIGHT}
vec3 tone(vec3 c){
  float l = max(light(c), 1e-4);
  c = mix(c * ((1. - exp(-l * 1.25)) / l), 1. - exp(-c * 1.25), .62);
  c += vec3(.007, .004, .022) * pow(max(0., 1. - light(c)), 5.);
  c = pow(max(c, 0.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .62);
  return max(mix(vec3(light(c)), c, 1.13), 0.);
}
/** Işıyan yerin örtüsü yoktur; parlaklığı kadar örter. x örtme payı. */
vec4 toned(vec4 h){ float a = max(h.a, min(1., max(h.r, max(h.g, h.b)) * .9)); return a < .002 ? vec4(0) : vec4(tone(h.rgb / a), min(a, 1.)); }`;

/** Altın açıyla dağılan örnekler; `uReach` yarıçapın ekran yüksekliğine payı, `uBristle` fırça izinin çektiği pay. */
export const makeBlur = () => new Pass('çanta bulanıklığı', {
  uSource: { value: null as Texture | null }, uBrush: { value: null as Texture | null }, uAspect: { value: 1 }, uReach: { value: 0 }, uBristle: { value: 0 },
}, /* glsl */`
uniform sampler2D uSource, uBrush; uniform float uAspect, uReach, uBristle;
${LIGHT}
void main(){
  vec2 q = vUv * vec2(uAspect, 1.) * 1.15;
  vec2 warp = uBristle * (texture(uBrush, mat2(.82, .57, -.57, .82) * q).rg - .5) + uBristle * .6 * (texture(uBrush, q * .43 + .3).gr - .5);
  vec3 sum = vec3(0); float total = 0.;
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + .5) / 40.), a = float(i) * 2.39996;
    vec2 p = clamp(vUv + (vec2(cos(a), sin(a)) * r * uReach + warp) * vec2(1. / uAspect, 1.), .002, .998);
    vec3 c = texture(uSource, p).rgb; float w = 1. - r * .5 + light(c);
    sum += c * w; total += w;
  }
  outColor = vec4(sum / total, 1.);
}`);

export const makeCover = () => new Pass('çanta', {
  uWorld: { value: null as Texture | null }, uBack: { value: null as Texture | null }, uHero: { value: null as Texture | null }, uBrush: { value: null as Texture | null },
  uAspect: { value: 1 }, uNarrow: { value: 0 }, /** Hamlelerin payı 0..1; `uAway` 1 iken dünya çantanın üstüne boyanır. */ uSweep: { value: 0 }, uAway: { value: 0 }, uStill: { value: 0 },
  /** xy ayağın yeri, zw lekenin yarıçapları (ekran payı). */ uFoot: { value: new Vector4() }, uGlow: { value: new Vector2(0.5, 0.55) },
}, /* glsl */`
uniform sampler2D uWorld, uBack, uHero, uBrush; uniform float uAspect, uNarrow, uSweep, uAway, uStill; uniform vec4 uFoot; uniform vec2 uGlow;
${TONE}
const vec3 SHADE = vec3(.115, .13, .27);
const float BANDS = 6.;
vec3 bristle(vec2 p){ return texture(uBrush, p).rgb - .5; }
/** Yan yana çekilen eğik hamleler: her biri biraz sonra başlar, ucu kıllıdır. */
float strokes(vec2 uv, float k){
  float across = (1. - uv.y + uv.x * .2) / 1.2 * BANDS, wave = bristle(vec2(uv.x * .35, uv.y * .8)).x * .5;
  float band = floor(across + wave), inside = fract(across + wave), late = fract(band * .618 + .15) * .34;
  float hair = bristle(vec2(uv.x * .16, uv.y * 5.)).x * .3 + bristle(vec2(uv.x * .5, uv.y * 13.)).y * .16;
  float tip = (k * 1.42 - late) * 1.32 - (inside - .5) * (inside - .5) * .5;
  return smoothstep(-.012, .02, tip + hair * (1. - k * .3) - uv.x * 1.02);
}
void main(){
  vec2 uv = vUv, wide = vec2(uAspect, 1.), q = uv - .5;
  vec3 back = texture(uBack, uv).rgb, grain = bristle(mat2(.86, .5, -.5, .86) * uv * wide * 1.7);
  // Kanatlar koyulaşır, kahramanın arkasında sıcak bir ışık kalır.
  float wing = uNarrow > .5 ? smoothstep(.56, .42, uv.y + grain.x * .05) : smoothstep(.17, .39, abs(q.x) + grain.x * .045);
  vec2 g = (uv - uGlow) * wide / vec2(uNarrow > .5 ? .3 : .52, uNarrow > .5 ? .24 : .56);
  float glow = exp(-dot(g, g)) * (1. + grain.y * .5);
  vec3 c = mix(back, SHADE, .34 + wing * .42 - glow * .12);
  c += vec3(.3, .2, .085) * glow * .62;
  // Ayak altı: aydınlık leke ve değme gölgesi.
  vec2 f = (uv - uFoot.xy) / uFoot.zw; float ring = length(f + grain.xy * .34);
  c = mix(c, vec3(.62, .52, .43) + grain.z * .12, smoothstep(1.06, .55, ring) * .66);
  c = mix(c, SHADE * .8, exp(-dot(f, f) * 5.5) * .72);
  vec2 fall = (f - vec2(.5, .16)) * vec2(1.1, 2.6); c = mix(c, SHADE * .8, exp(-dot(fall, fall) * 3.) * .4);
  vec4 h = toned(texture(uHero, uv)); c = mix(c, h.rgb, h.a);
  c *= 1. - dot(q, q) * .4;
  vec3 world = texture(uWorld, uv).rgb;
  if (uStill > .5) { outColor = vec4(mix(world, c, mix(uSweep, 1. - uSweep, uAway)), 1.); return; }
  float s = strokes(uv, uSweep), rim = s * (1. - s) * 4.;
  vec3 result = uAway > .5 ? mix(c, world, s) : mix(world, c, s);
  outColor = vec4(mix(result, vec3(1., .95, .79), rim * .55 * (1. - uAway * .4)), 1.);
}`);
