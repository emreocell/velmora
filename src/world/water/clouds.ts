/** Rüzgâr Dişleri'nin tabanındaki bulut denizi: kabaran, kıvrımları gölgede kalan kümeler. Kuleye değdiği yerde yükseklik dokusuna bakıp yumuşar. */
import * as THREE from 'three';
import type { Quality } from '../../contracts';
import { CLOUD_LEVEL, REGIONS } from '../layout';
import { BRUSH_GLSL } from '../terrain/brush';
import { LIGHT_GLSL } from '../terrain/light';
import { waterMaterial, type WaterUniforms } from './paint';

const GRID: Record<Quality, number> = { low: 40, mid: 72, high: 128, ultra: 256 }, SWELL = 25;
/** Köşe ızgarası gürültünün ancak bu kaba düzeyini taşır; incesi üçgen üçgen görünür. */
const MESH_LOD: Record<Quality, string> = { low: '4.2', mid: '3.5', high: '3.', ultra: '3.' };
/** Suyla birlikte bulutlardan önce çizilir. */
const ORDER = -995;
const HEIGHT = /* glsl */ `
/** Tepesi yuvarlak, vadisi keskin kabarık. */
float puffs(float n) { return sqrt(min(1., abs(n * 2. - 1.) * 2.3 + .002)); }
/** x yükseklik, y kıvrım (0 vadi, 1 tepe), z serbest gürültü. */
vec3 billow(vec2 xz, float lod) {
  vec2 q = xz / 330. - uWind.xy * uTime * .0022; vec4 a = textureLod(uNoise, q, lod + .6), b = textureLod(uNoise, q * 1.7 + uTime * .0011, lod + 1.4);
  #ifdef PAINT_LOW
  float fine = .7;
  #else
  float fine = puffs(textureLod(uNoise, q * 4.7 + a.b * .06 - uTime * .0016, lod + .5).g);
  #endif
  float wide = puffs(a.g), small = puffs(b.b);
  return vec3((a.r - .5) * 1.35 + (wide - .7) * .62 + (small - .7) * .3 + (fine - .7) * .17, wide * .42 + small * .3 + fine * .28, a.b);
}`;
const VERTEX = `varying vec3 vWorld; varying float vRim; uniform sampler2D uNoise; uniform vec4 uWind; uniform float uTime; ${HEIGHT}
void main() { vec4 w = modelMatrix * vec4(position, 1.); vRim = length(position.xz); w.y += billow(w.xz, MESH_LOD).x * ${SWELL.toFixed(1)}; vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAGMENT = /* glsl */ `
varying vec3 vWorld; varying float vRim; const float CLEAR = 24.; ${BRUSH_GLSL}${LIGHT_GLSL}${HEIGHT}
void main() {
  vec3 p = vWorld; float ground = surfaceAt(p.xz).a, dist = distance(cameraPosition, p); vec3 v = (p - cameraPosition) / dist;
  float lod = max(.6, log2(dist / 150.)), e = 5. * exp2(max(0., lod - 1.)); vec3 here = billow(p.xz, lod);
  vec4 stroke = brushAt(p.xz + uWind.xy * uTime * .8, dFdx(p.xz), dFdy(p.xz), brushScale(dist) + .4);
  float soft = smoothstep(-1., 13., p.y - ground + (stroke.r - .5) * 8.), rim = smoothstep(1., .74, vRim + (here.z - .5) * .3), near = smoothstep(8., 75., dist), alpha = soft * rim * near * .96;
  if (alpha < .01) discard;
  float calm = smoothstep(20., 260., dist) * .7 + .3;
  float lift = e / ${SWELL.toFixed(1)} * .55;
  #ifdef PAINT_HIGH
  float face = dot(normalize(vec3(here.x - billow(p.xz + vec2(e, 0.), lod).x, lift, here.x - billow(p.xz + vec2(0., e), lod).x) + vec3(stroke.g - .5, 0., stroke.b - .5) * .3 * calm), uSunDir);
  #else
  // Yalnız güneş yönündeki eğim: tek ek örnek yeter.
  float flatSun = length(uSunDir.xz), slope = here.x - billow(p.xz + uSunDir.xz / max(flatSun, .01) * e, lod).x + (stroke.g - .5) * .3 * calm, face = (slope * flatSun + lift * uSunDir.y) / length(vec2(slope * 1.2, lift));
  #endif
  #ifdef PAINT_LOW
  float sun = landShade(p + vec3(0., 12., 0.));
  #else
  float sun = sunAt(p + vec3(0., 9., 0.));
  #endif
  // Deniz kendi sisinde erimesin diye havası CLEAR kadar yukarıdan okunur. Gölge mor, geçiş pembe, güneşe bakan tepe krem; kıvrımın dibi koyu kalır.
  vec3 low = mix(uSkyLight * vec3(.86, .7, .86), uFogColor * vec3(.8, .72, .86), .5) * (.36 + .82 * here.y), high = vec3(1., .92, .82) * (uSunColor * .33 + uSkyLight * .5), mid = mix(low, high, .46) * vec3(1.14, .93, 1.);
  float lit = (.16 + .84 * sun) * (face * .72 + .34) + (here.y - .62) * .5 + (stroke.r - .5) * .16 * calm;
  vec3 c = mix(low, mid, smoothstep(.12, .48, lit)); c = mix(c, high, smoothstep(.42, .88, lit));
  float back = pow(max(0., dot(v, uSunDir)), 4.) * smoothstep(.5, .95, here.y) * sun; c += uSkyGlow * back * .35; c = mix(uFogColor * 1.12, c, smoothstep(10., 130., dist) * .85 + .1);
  // Alttan bakınca deniz boyalı yüzey değil, ışığı süzen süttür.
  float under = smoothstep(6., -10., cameraPosition.y - p.y); c = mix(c, uFogColor * (.82 + .36 * here.y), under * .9);
  // Yakında saydamlaşan tepe derinlik yazmaz; arkasındaki kümeler silinmez.
  gl_FragDepth = alpha < .5 ? 1. : gl_FragCoord.z;
  gl_FragColor = vec4(applyAir(c, vec3(p.x, max(p.y, uCloudTop + CLEAR), p.z)), alpha);
}`;

export function cloudGrid(q: Quality): THREE.PlaneGeometry {
  return new THREE.PlaneGeometry(2, 2, GRID[q], GRID[q]).rotateX(-Math.PI / 2);
}

export function makeCloudSea(uniforms: WaterUniforms, quality: Quality): THREE.Mesh {
  const teeth = REGIONS.find((r) => r.id === 'windteeth')!, g = cloudGrid(quality);
  const material = waterMaterial(uniforms, quality, VERTEX.replace('MESH_LOD', MESH_LOD[quality]), FRAGMENT, quality === 'high' || quality === 'ultra' ? { PAINT_HIGH: 1 } : {}), mesh = new THREE.Mesh(g, material); material.depthWrite = true;
  mesh.position.set(teeth.x, CLOUD_LEVEL, teeth.z); mesh.scale.set(teeth.rx * 1.08, 1, teeth.rz * 1.08); mesh.frustumCulled = false; mesh.renderOrder = ORDER; mesh.name = 'bulut-denizi';
  return mesh;
}
