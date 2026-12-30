/** Arazi, su, buz ve akımların ışığı: hepsi `paintUniforms`i okur; buraya yalnız yükseklik dokusu ve gürültü eklenir. */
import type { Texture } from 'three';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';
import { EXTENT } from './field';

export type WorldUniforms = ReturnType<typeof makeWorldUniforms>;
export const makeWorldUniforms = () => ({ ...paintUniforms, uNoise: { value: null as Texture | null }, uSurface: { value: null as Texture | null } });

/** Yükseklik dokusundan okuma. */
export const SURFACE_GLSL = /* glsl */ `
uniform sampler2D uSurface;
const float WORLD = ${EXTENT.toFixed(1)};
vec2 worldUv(vec2 xz) { return xz / WORLD + .5; }
/** Örnekleri köşelerde duran n×n harita için. */
vec2 mapUv(vec2 xz, float n) { return (xz / WORLD + .5) * (n - 1.) / n + .5 / n; }
/** normal x, normal z, kıvrım (artı: sırt), yükseklik */
vec4 surfaceAt(vec2 xz) { return texture(uSurface, mapUv(xz, float(textureSize(uSurface, 0).x))); }
float inWorld(vec2 uv) { vec2 e = step(vec2(.001), uv) * step(uv, vec2(.999)); return e.x * e.y; }
`;

/** `sunAt`, `paintLight`, `applyAir`, `skyTone`: suya ve havaya konan her malzeme bunlarla aynı ışıkta durur. */
export const LIGHT_GLSL = /* glsl */ `
uniform float uTime; uniform vec4 uWind;
#define uSkyLight (uAmbientSky * 1.25)
#define uAirColor uFogColor
#define uAirSun uFogSun
${NOISE}${LIGHT}${SHADOW}${FOG}${SURFACE_GLSL}
float sunAt(vec3 p) { return sunShadow(p, vec3(0., 1., 0.), distance(cameraPosition, p), vec2(0.), 0.); }
vec3 paintLight(vec3 albedo, vec3 n, float sun, float ao) { return paintLight(albedo, n, n, paintRamp(dot(n, uSunDir) * 1.2 + .06, 0.) * sun, ao, 0., 0.) + flashLight(albedo, n, vec3(uFlashAt.x, 0., uFlashAt.y)); }
vec3 skyTone(vec3 d) { return skyTone(d, max(d.y, 0.)); }
vec3 applyAir(vec3 c, vec3 p) { return paintFog(c, p); }
`;
