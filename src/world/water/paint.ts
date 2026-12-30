/** Deniz, göl, dere ve şelalenin ortak boyası: derinlik rengi, kırık yansıma lekeleri, köpük, donma izi. */
import * as THREE from 'three';
import type { Quality } from '../../contracts';
import { ebbUniforms } from '../ebb/tide';
import { BRUSH_GLSL } from '../terrain/brush';
import { LIGHT_GLSL } from '../terrain/light';
import { LAMP_GLSL, lampUniforms } from '../ebb/lamp';
import type { WorldTerrain } from '../terrain';

/** Su yüzeyi, sığ kıyıda araziyle titreşmesin diye uzaklığın bu payı kadar öne alınır. */
const DEPTH_NUDGE = 0.002;
export const NUDGE_GLSL = `void nudge() { gl_Position.z -= ${DEPTH_NUDGE} * 2. * projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.); }`;

export const WATER_GLSL = /* glsl */ `
uniform sampler2D uLand, uRockTint, uGrassTint, uMarks; uniform vec3 uMarksAt, uTintAt;
/** Yansıyan kaya suyun renginden geçer. */
const vec3 WET_ECHO = vec3(.56, .8, .9);
${BRUSH_GLSL}${LIGHT_GLSL}${LAMP_GLSL}
/** Kıyıdaki yamacın sudaki yansıması: yansıyan ışın yükseklik dokusunda adım adım yürür. */
vec3 mirrored(vec3 p, vec3 r, float jitter, float dark) {
  vec3 sky = skyTone(r) * (1. - dark * vec3(.94, .86, .88));
  #ifdef PAINT_LOW
  return sky;
  #else
  float t = 5. + jitter * 5., hit = 0., step_ = t; vec3 q = p;
  for (int i = 0; i < 10; i++) {
    vec3 s = p + r * step_; if (inWorld(worldUv(s.xz)) < .5) break; float over = smoothstep(-.05, .07, (textureLod(uSurface, worldUv(s.xz), log2(1. + step_ * .02)).a - s.y) / step_);
    if (over > hit) { hit = over; q = s; t = step_; } if (hit > .9) break; step_ *= 1.6;
  }
  if (hit < .02) return sky;
  vec2 uv = worldUv(q.xz); vec4 s = textureLod(uSurface, uv, 2.); vec3 n = vec3(s.x, sqrt(max(0., 1. - dot(s.xy, s.xy))), s.y), c = mix(textureLod(uGrassTint, (q.xz - uTintAt.xy) * uTintAt.z, 0.).rgb * .8, textureLod(uRockTint, (q.xz - uTintAt.xy) * uTintAt.z, 0.).rgb, smoothstep(.85, .65, n.y));
  c = c * WET_ECHO * (1. - dark * .5) * (uSkyLight * .75 + uSunColor * smoothstep(0., .6, dot(n, uSunDir)) * .55); return mix(sky, c, hit * (1. - clamp(t / 1500., .06, .7)));
  #endif
}
/** Güneşin sudaki yolu: güneşe dik kısa darbeler. Ortası sık ve açık altın, kenarı seyrek ve kızıl; aralarından suyun rengi görünür. */
vec3 sunPath(vec3 c, vec3 p, float glint, float leaf, float sun) {
  if (glint * sun < .02) return c;
  vec2 way = normalize(uSunDir.xz), q = vec2(dot(p.xz, vec2(-way.y, way.x)), dot(p.xz, way));
  float dash = texture(uNoise, q * vec2(.014, .062) + uTime * vec2(.004, -.009)).r * .55 + texture(uNoise, q * vec2(.045, .21) - uTime * vec2(.006, .014)).g * .45;
  float m = glint * (.3 + 1.15 * clamp(.5 + (dash - .5) * 2.6 + (leaf - .5) * .8, 0., 1.)), edge = smoothstep(.3, .42, m), core = smoothstep(.62, .86, m);
  // Ayın yolu gümüş kalır.
  float warm = smoothstep(.9, 1.3, uSunColor.r / max(uSunColor.b, .001));
  vec3 rim = mix(vec3(.78, .9, 1.), vec3(1., .6, .32), warm), tone = mix(rim * .24, mix(vec3(1.), vec3(1., .85, .6), warm) * .4, core);
  return mix(c + uSunColor * rim * glint * sun * .06, uSunColor * tone, edge * sun * mix(.6, .92, core));
}
/** \`ripple\` dalga eğimi, \`stroke\` leke dokusu. Sonuç: rgb renk, a örtücülük. */
vec4 paintWater(vec3 p, float depth, float dark, vec2 ripple, vec4 stroke, float foam) {
  vec3 v = p - cameraPosition; float dist = length(v); v /= dist; float sun = sunAt(p);
  vec3 n = normalize(vec3(ripple.x, 1., ripple.y)), r = reflect(v, n); r.y = abs(r.y) + .02; float graze = pow(1. - clamp(dot(-v, n), 0., 1.), 3.);
  float d = depth + (stroke.r - .5) * min(depth, 5.) * .7;
  vec3 shallow = mix(vec3(.17, .62, .52), vec3(.05, .1, .075), dark), middle = mix(vec3(.022, .33, .35), vec3(.016, .042, .04), dark), deep = mix(vec3(.008, .078, .165), vec3(.006, .014, .018), dark);
  vec3 body = mix(shallow, middle, smoothstep(.3, 5., d)); body = mix(body, deep, smoothstep(6., 24., d)); body *= .78 + .5 * stroke.r;
  body *= mix(vec3(dot(uSkyLight, vec3(.4))), uSkyLight, .35) * 1.7 + uSunColor * .32 * (.35 + .65 * sun); body *= 1. - dark * .45;
  float patch_ = smoothstep(.34, .66, stroke.r * .62 + graze * .95 + (stroke.a - .5) * .22 - .06 + dark * .16);
  vec3 c = mix(body, mirrored(p, normalize(mix(r, vec3(v.x, -v.y + .02, v.z), .55)), stroke.a * .4, dark), patch_ * mix(.32, .88, graze) + dark * .08);
  float glint = pow(max(dot(normalize(r * vec3(1., .72, 1.)), normalize(uSunDir * vec3(1., .72, 1.))), 0.), 70.); c = sunPath(c, p, glint, stroke.r, sun * (1. - dark * .6));
  float froth = smoothstep(.42, .62, foam + (stroke.r - .5) * .7 * step(.01, foam)); vec3 white = vec3(1., .95, .87) * (uSkyLight * .8 + uSunColor * .32 * (.3 + .7 * sun)); c = mix(c, white, froth * .92);
  float alpha = max(smoothstep(-.02, .75 + dark * .3, depth), froth);
  vec2 m = (p.xz - uMarksAt.xy) * uMarksAt.z, inside = step(vec2(0.), m) * step(m, vec2(1.));
  if (uMarksAt.z > 0. && inside.x * inside.y > 0.) {
    float ice = smoothstep(.12, .4, texture(uMarks, m).g + (stroke.a - .5) * .22);
    if (ice > 0.) { float vein = abs(texture(uNoise, p.xz / 13.).r - .5) * 9.; vec3 cold = mix(vec3(.2, .5, .6), vec3(.86, .94, 1.), clamp(stroke.r * .8 + .2 + smoothstep(.25, 0., vein) * .5, 0., 1.)); c = mix(c, paintLight(cold, normalize(vec3(stroke.g - .5, 1.6, stroke.b - .5)), sun, 1.), ice); alpha = max(alpha, ice); }
  }
  if (uLampFrom.w > 0.) c += (body * .5 + patch_ * .16 + froth * .3) * lampLight(p, stroke.r);
  return vec4(applyAir(c, p), alpha);
}
`;

export type WaterUniforms = Record<string, THREE.IUniform>;
export const waterUniforms = (t: WorldTerrain): WaterUniforms => ({ ...t.uniforms, ...ebbUniforms, ...lampUniforms, uLand: { value: t.maps.textures.land } });
export const waterMaterial = (uniforms: WaterUniforms, quality: Quality, vertexShader: string, fragmentShader: string, defines: Record<string, number> = {}): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, defines: { ...defines, ...(quality === 'low' ? { PAINT_LOW: 1 } : {}) }, vertexShader, fragmentShader });
