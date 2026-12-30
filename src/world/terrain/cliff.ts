/** Uçurumun boyalı kabartması: dik yüzeye üç yönden, üç boyda serilir. Arazi, ayrı kaya kütleleri ve taşlar aynı dokuyu okur; doku zemin dizisinin son katmanıdır. */
import { GROUND_LAYERS, groundUniforms } from './ground';

export const cliffUniforms = groundUniforms;

/** `NOISE`dan sonra gelir. */
export const CLIFF_GLSL = /* glsl */`
${GROUND_LAYERS}
const float CLIFF_RELIEF = 1.5;
/** Payı bundan küçük yön okunmaz. */
#ifdef LITE
const float CLIFF_LEAST = .3;
#else
const float CLIFF_LEAST = .1;
#endif
/** Kabartmanın üç boyu, metre: el altındaki çatlak, yüzün rafları, dağın tabakası. */
const vec3 CLIFF_SIZE = vec3(8., 47., 210.);
/** Dizinin ilk satırı resmin üstüdür. */
vec3 cliffTap(vec2 uv, vec2 dx, vec2 dy, float size){ const vec2 UP = vec2(1., -1.); return textureGrad(uGround, vec3((uv / size + size * .173) * UP, CLIFF), dx / size * UP, dy / size * UP).rgb * 2. - 1.; }
/** Yüz düzleminde: x sağa, y yukarı eğim, z ton. */
vec3 cliffFace(vec2 uv, vec2 dx, vec2 dy, float dist){
  #ifdef LITE
    // Düşük kalite tek boy okur: yakında yüzler, uzakta tabaka.
    return dist < 320. ? cliffTap(uv, dx, dy, CLIFF_SIZE.y) * 1.1 : cliffTap(uv, dx, dy, CLIFF_SIZE.z) * 1.8;
  #endif
  float a = smoothstep(150., 30., dist), c = smoothstep(180., 700., dist);
  vec3 r = cliffTap(uv, dx, dy, CLIFF_SIZE.y) * mix(.85, .55, c);
  if (a > 0.) r += cliffTap(uv, dx, dy, CLIFF_SIZE.x) * a * .5;
  if (c > 0.) r += cliffTap(uv, dx, dy, CLIFF_SIZE.z) * c * .8;
  return r * (1. + c * 1.3);
}
/** xyz: normalin dünyadaki kayması, w: ton, ikisi de -1..1 dolayında. */
vec4 cliffAt(vec3 p, vec3 n, float dist){
  vec3 w = pow(abs(n) * vec3(1., .8, 1.), vec3(6.)); w /= w.x + w.y + w.z;
  vec3 dx = dFdx(p), dy = dFdy(p); vec4 r = vec4(0);
  if (w.x > CLIFF_LEAST) r += w.x * cliffFace(p.zy, dx.zy, dy.zy, dist).zyxz * vec4(0, 1, 1, .5);
  if (w.z > CLIFF_LEAST) r += w.z * cliffFace(p.xy, dx.xy, dy.xy, dist).xyzz * vec4(1, 1, 0, .5);
  if (w.y > CLIFF_LEAST) r += w.y * cliffFace(p.xz, dx.xz, dy.xz, dist).xzyz * vec4(.6, 0, .6, .5);
  return r;
}
`;
