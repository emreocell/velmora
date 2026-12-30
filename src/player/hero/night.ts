/** Kumaşın ve son kademe silahların içindeki gece göğü: bulutsu dokusu, üç derinlikte yıldız, hızla uzayan akış. */
import { RepeatWrapping, SRGBColorSpace, Vector2, type Texture } from 'three';
import type { GameContext } from '../../contracts';

/** x akışın aldığı yol, y hız payı 0..1. */
export const nightFlow = { value: new Vector2() };
const nightMap: { value: Texture | null } = { value: null };
export const nightUniforms = { uNight: nightMap, uNightFlow: nightFlow };

/** Akış: dururken yavaş, tam hızda hızlı (doku birimi/sn); hız payının tam olduğu hava hızı, m/s. */
const FLOW = { still: 0.016, rush: 0.62, full: 34, ease: 2.4 };
export function flowNight(dt: number, air: number): void {
  const f = nightFlow.value, k = Math.min(1, air / FLOW.full);
  f.y += (k - f.y) * (1 - Math.exp(-FLOW.ease * dt)); f.x = (f.x + dt * (FLOW.still + FLOW.rush * f.y)) % 64;
}

/** Bulutsuyu bir kez indirir; bütün giysi ve silahlar aynı dokuyu paylaşır. */
let pending: Promise<void> | null = null;
export const NIGHT_URL = 'models/kahraman2/gece.webp';
export const loadNight = (ctx: GameContext): Promise<void> => pending ??= ctx.loadTexture(NIGHT_URL).then((t) => {
  t.wrapS = t.wrapT = RepeatWrapping; t.colorSpace = SRGBColorSpace; t.needsUpdate = true; nightMap.value = t;
}).catch((e: unknown) => { pending = null; throw e; });

/**
 * `night(p, view, deep)`: p yüzeydeki yer (metre), view ekrandaki yön (uzaktaki katman ekrana yapışır, yakındaki kumaşa), deep 0 mor ve sakin, 1 mavi ve parlak.
 * Yıldız pikselden küçülünce söner ki uzaktan titreşmesin.
 */
export const NIGHT = /* glsl */ `
uniform sampler2D uNight; uniform vec2 uNightFlow; uniform float uTime;
vec3 nightHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec3 nightStars(vec2 p, float bright, float time) {
  vec2 cell = floor(p), f = fract(p) - 0.5; vec3 h = nightHash(cell);
  vec2 d = f - (h.xy - 0.5) * 0.62; float px = max(length(fwidth(p)), 1e-4), size = mix(0.018, 0.040, h.z * h.z * h.z);
  d.y *= mix(1.0, 0.30, uNightFlow.y);
  float r = length(d), core = smoothstep(size + px, size * 0.2, r), big = smoothstep(0.84, 0.92, h.z);
  float reach = max(0.0, 1.0 - r / 0.40), ray = big * reach * reach * (smoothstep(0.014 * reach + px, 0.0, abs(d.x)) + smoothstep(0.014 * reach + px, 0.0, abs(d.y)) + 0.30 * reach * reach);
  float twinkle = 0.62 + 0.38 * sin(time * (1.1 + h.x * 2.6) + h.y * 40.0);
  return mix(vec3(0.62, 0.80, 1.0), vec3(1.0, 0.82, 0.50), step(0.62, h.y)) * (core * (0.35 + 1.4 * h.z) + ray * 0.9) * twinkle * bright * smoothstep(0.42, 0.14, px);
}
vec3 night(vec2 p, vec2 view, float deep, float time) {
  vec2 run = vec2(0.0, -uNightFlow.x);
  vec3 far = texture2D(uNight, p * 0.62 + view * 0.30 + run * 0.35).rgb, mist = texture2D(uNight, p.yx * 0.95 + view.yx * 0.12 + run.yx * 0.8 + 0.37).rgb;
  vec3 c = far * mix(0.75, 1.5, deep) + mist * mist * mix(0.5, 2.1, deep) + vec3(0.02, 0.05, 0.20) * deep;
  c += nightStars(p * 7.0 + view * 9.0 + run * 3.0, 0.55 + 0.5 * deep, time);
  c += nightStars(p * 17.0 + view * 8.0 + run * 7.0 + 17.3, 0.8, time);
  c += nightStars(p * 5.2 + view * 1.6 + run * 9.0 + 41.7, 1.0 + 0.9 * deep, time);
  return c;
}`;
