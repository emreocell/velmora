/** Su ve havanın boya takımı: ortak fırça dokusunun akışa göre okunması ve döşenebilir yumuşak gürültü. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';

const NOISE = 256;

/** Dört bağımsız, döşenebilir bulutsu gürültü. */
export function makeNoiseTexture(rng: Rng): THREE.DataTexture {
  const n = NOISE, out = new Uint8Array(n * n * 4);
  for (let q = 0; q < 4; q++) {
    const sum = new Float32Array(n * n); let lo = Infinity, hi = -Infinity;
    for (let p = 4, amp = 1; p <= 64; p *= 2, amp *= 0.52) {
      const gx = new Float32Array(p * p), gy = new Float32Array(p * p); for (let i = 0; i < p * p; i++) { const a = rng.range(0, Math.PI * 2); gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x / n) * p, v = (y / n) * p, i = u | 0, j = v | 0, a = u - i, b = v - j, fa = a * a * a * (a * (a * 6 - 15) + 10), fb = b * b * b * (b * (b * 6 - 15) + 10);
        const g = (di: number, dj: number): number => { const k = ((j + dj) % p) * p + ((i + di) % p); return gx[k]! * (a - di) + gy[k]! * (b - dj); };
        const top = g(0, 0) + (g(1, 0) - g(0, 0)) * fa, low = g(0, 1) + (g(1, 1) - g(0, 1)) * fa; sum[y * n + x] = sum[y * n + x]! + (top + (low - top) * fb) * amp;
      }
    }
    for (const v of sum) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < sum.length; i++) out[i * 4 + q] = ((sum[i]! - lo) / (hi - lo)) * 255;
  }
  return texture(out, n);
}

function texture(data: Uint8Array, n: number): THREE.DataTexture {
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/**
 * Darbe boyu ekranda hep benzer kalsın diye doku ölçeği uzaklıkla ikiye katlanır, iki kat arası erir.
 * `brushAt(uv, uzaklık)` → doku değeri; uv metre cinsinden.
 */
export const BRUSH_GLSL = /* glsl */ `
uniform sampler2D uBrush, uNoise;
const float BRUSH_TILE = 0.52, BRUSH_NEAR = 2.6;
vec2 brushTurn(vec2 p, float level) { float a = level * 2.39; float c = cos(a), s = sin(a); return mat2(c, s, -s, c) * p * exp2(-level) + level * vec2(.37, .71); }
/** Ortak fırça: R kıl, G ton, B kabartı. Dönen: ton, iki eğim, kıl. */
vec4 brushMix(vec3 b) { return vec4(b.g, b.b, b.r * .6 + .2, b.r); }
vec4 brushLevel(vec2 p, vec2 dx, vec2 dy, float level) { float k = exp2(-level); return brushMix(textureGrad(uBrush, brushTurn(p, level), dx * k, dy * k).rgb); }
vec4 brushSide(vec2 p, vec2 dx, vec2 dy, float level) { float k = exp2(-level); return brushMix(textureGrad(uBrush, p.yx * k + level * vec2(.37, .71), dx.yx * k, dy.yx * k).rgb); }
float brushScale(float dist) { return max(log2(dist * BRUSH_TILE), BRUSH_NEAR); }
vec4 brushAt(vec2 p, vec2 dx, vec2 dy, float scale) {
  float l = floor(scale), f = smoothstep(.15, .85, scale - l);
  #ifdef PAINT_LOW
  return brushLevel(p, dx, dy, f > .5 ? l + 1. : l);
  #else
  return mix(brushLevel(p, dx, dy, l), brushLevel(p, dx, dy, l + 1.), f);
  #endif
}
/** Dik yüzeyde darbeler aşağı akar. */
vec4 brushWall(vec2 p, vec2 dx, vec2 dy, float scale) {
  float l = floor(scale);
  #ifdef PAINT_LOW
  return brushSide(p, dx, dy, l);
  #else
  return mix(brushSide(p, dx, dy, l), brushSide(p, dx, dy, l + 1.), smoothstep(.15, .85, scale - l));
  #endif
}
vec3 tone3(vec3 dark, vec3 mid, vec3 light, float t) { return t < .5 ? mix(dark, mid, smoothstep(0., 1., t * 2.)) : mix(mid, light, smoothstep(0., 1., t * 2. - 1.)); }
`;
