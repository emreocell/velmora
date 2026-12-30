/** Kahramanın boyası: dünyayla aynı güneş, gölge, sis ve ıslaklık; yüzde temiz gölge çizgisi, dokuda köşe karartması. */
import { BackSide, DoubleSide, FrontSide, MeshBasicMaterial, MeshLambertMaterial, Vector2, Vector4, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';
import type { Cut } from './crown';
import { SLIT, type Slit } from './gear';
import { NIGHT, nightUniforms } from './night';

// Baş ve saç tek atlası paylaşır. Aynı kenar malzemesi ikisini de çizer.
const headAtlas = (map: Texture): boolean => (map.image as { src?: string } | undefined)?.src?.endsWith('/bas.webp') === true;

const WORLD = 'vec4 heroWorld = modelMatrix * vec4(transformed, 1.0); vHeroWorld = heroWorld.xyz;';

/** Tenin gölgesi yarı güçte iner ki saçın gölgesi yüzü kesmesin; kumaşın gölgesi tamdır. */
const CLOTH = { dark: '0.0', shade: '0.0', wet: '0.66', lift: '1.10', rich: '1.30' };
const TONE = { cloth: CLOTH, gear: { ...CLOTH, lift: '1.14', rich: '1.08' }, skin: { ...CLOTH, dark: '0.57', shade: '0.58', wet: '0.90', lift: '1.07', rich: '1.09' } };
/** Gölgede kumaşın kendi rengi kalır: ortam ışığının tonu bu payda karışır, doygunluk `rich` katına çıkar (gece mavisi zaten soğuktur, artmaz). */
const SHADE_TONE = '0.45', SHADE_GAIN = '1.42', SHADE_TINT = '0.14';

/** Büyü ışığı kahramana en çok bu kadar vurur; yüzü yakıp silmez. */
const LAMP_MOST = 0.75;
// Dört gömleğin ortak keten yakası (cirak.py). Boyna bakan kat ve kıvrık kenar.
const COLLAR = /* glsl */ `
  #ifdef USE_SKINNING
    vCollar = vec3(0.0);
    if (position.y > 1.301 && position.y < 1.395 && abs(position.x) < 0.054) {
      float r = length(position.xz - vec2(0.0, 0.016));
      float front = clamp((0.064 - position.z) / 0.094, 0.0, 1.0);
      float drop = 1.392 - 0.032 * pow(front, 1.4) - position.y;
      float linen = float(r > 0.040 && r < 0.051 && drop > -0.003 && drop < 0.054);
      vCollar = vec3(linen, drop, position.x);
    }
  #else
    vCollar = vec3(0.0);
  #endif`;
const LINEN = /* glsl */ `
    if (vCollar.x > 0.0) {
      float hem = 1.0 - smoothstep(0.0004, 0.0011, abs(vCollar.y - 0.0035));
      float fold = sin(vCollar.y * 266.0 + vCollar.z * 81.0);
      vec3 linen = vec3(0.81, 0.70, 0.59) * (1.0 + fold * 0.055 - 0.29 * hem);
      diffuseColor.rgb = mix(diffuseColor.rgb, linen, 0.93 * vCollar.x);
    }`;

// Tutamın iki yamacı aynı ışık geçişini paylaşır.
const HAIR = { ...CLOTH, dark: '0.21', lift: '1.03', rich: '1.16' };
const shadeOf = (kind: PaintKind, hair: boolean): string => {
  const { dark, shade, wet, lift, rich } = hair ? HAIR : TONE[kind];
  const transition = hair ? '-0.25, 0.40' : '-0.03, 0.17';
  return /* glsl */ `
  vec3 heroN = inverseTransformDirection(normal, viewMatrix), heroV = normalize(cameraPosition - vHeroWorld);
  float heroDist = length(cameraPosition - vHeroWorld), facing = dot(heroN, uSunDir);
  float sun = mix(${shade}, 1.0, facing > -0.3 ? sunShadow(vHeroWorld, heroN, heroDist, vec2(0), hash(gl_FragCoord.xy)) : 1.0);
  float lit = mix(${dark}, 1.0, smoothstep(${transition}, facing)) * mix(0.80, 1.0, smoothstep(0.1, 0.85, facing));
  vec3 crease = mix(vec3(0.42, 0.33, 0.44), vec3(1.0), smoothstep(0.05, 0.95, occl));
  vec3 albedo = diffuseColor.rgb * ${lift} * mix(1.0, ${wet}, uWet);
  vec3 ambient = mix(uAmbientGround, uAmbientSky, heroN.y * 0.5 + 0.5), own = max(vec3(0.0), mix(vec3(luma(albedo)), albedo, ${rich}));
  vec3 painted = mix(own * mix(vec3(luma(ambient)), ambient, ${SHADE_TONE}) * ${SHADE_GAIN}, paintShade(albedo, heroN, 1.0), ${SHADE_TINT}) * crease;
  painted += albedo * uSunColor * lit * sun * mix(vec3(1.0), crease, 0.55) * 0.31;
  // Gölge çizgisinin ışık tarafında ince sıcak geçiş.
  painted += albedo * uSunColor * vec3(0.16, 0.045, 0.0) * 0.31 * smoothstep(${transition}, facing) * (1.0 - smoothstep(0.12, 0.46, facing)) * sun;
  float edge = 1.0 - saturate(dot(heroN, heroV)), rim = pow(edge, 3.2) * smoothstep(-0.3, 0.7, heroN.y) * occl;
  painted += albedo * uAmbientSky * 0.35 * rim;
  // Güneş arkadayken gövdenin kenarı sıcak bir çizgiyle dünyadan ayrılır.
  float behind = smoothstep(-0.1, 0.75, dot(-heroV, uSunDir)) * smoothstep(-0.45, 0.35, facing);
  painted += (albedo * 0.8 + 0.10) * uSunColor * smoothstep(0.38, 0.85, edge) * behind * mix(0.35, 1.0, sun) * occl * 0.85;
  painted += uSunColor * uWet * 0.05 * pow(max(0.0, dot(reflect(-heroV, heroN), uSunDir)), 20.0) * sun;
  painted += flashLight(albedo, heroN, vHeroWorld);
  painted += FLASH_TONE * uDress * (0.10 + albedo * 0.5 + 0.9 * edge * edge);
  ${kind === 'gear' ? GEAR_LIGHT : ''}
  #if NUM_POINT_LIGHTS > 0
    IncidentLight lamp; vec3 glow = vec3(0.0);
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      getPointLightInfo(pointLights[i], -vViewPosition, lamp);
      glow += lamp.color * (0.12 + 0.88 * smoothstep(-0.05, 0.35, dot(normal, lamp.direction))) * RECIPROCAL_PI;
    }
    painted += albedo * glow / (1.0 + luma(glow) / ${LAMP_MOST.toFixed(2)});
  #endif
  vec3 outgoingLight = painted;`;
};
/** Silah: atlasın alt şeridi gece göğü ve kristaldir, doku alfası parlama payı; yeni silah alttan yukarı altın bir çizgiyle belirir, `uCut.x`in altında kalan sap damarına göre tırtıklı erir, `uCut.y` sönünce kenar durulur; yarığın ötesi yoktur, ağzı kordur. Yerler assets-src/silah/motor.py ile aynı. */
const GEAR = /* glsl */ `
  float slit = slitOf(vHeroWorld); if (vGear.y > uDrawn || slit < 0.0) discard;
  vec4 texel = texture2D(map, vMapUv); float left = vHigh - uCut.x - ((0.42 - dot(texel.rgb, vec3(0.4))) * 0.09 + 0.012 * sin(vGear.x * 190.0 + vGear.z * 150.0)) * (0.3 + 0.7 * uCut.y * uCut.y); if (left < 0.0) discard; diffuseColor.rgb *= texel.rgb;
  vec4 share = texture2D(uShare, vMapUv); float metal = share.r, gloss = 1.0 - share.g, deepNight = share.b, ember = clamp((1.0 - texel.a) * 2.0, 0.0, 1.0);
  float ink = uDrawn < 100.0 ? smoothstep(uDrawn - 0.16, uDrawn, vGear.y) : 0.0; ink = max(max(ink, uCut.y * smoothstep(0.075, 0.0, left)), smoothstep(0.05, 0.0, slit));
  vec3 lining = deepNight > 0.05 ? night(vec2(vGear.x + vGear.z, vGear.y) * 2.1, vViewPosition.xy / vViewPosition.z * 1.2, 0.22, uTime) : vec3(0.0);`;
const GEAR_LIGHT = /* glsl */ `
  vec3 mirror = reflect(-heroV, heroN); float gleam = pow(max(0.0, dot(mirror, uSunDir)), mix(5.0, 42.0, gloss * gloss)) * sun;
  painted += occl * gleam * uSunColor * mix(vec3(0.05), albedo, metal) * gloss * mix(0.25, 1.15, metal);
  painted += metal * occl * ( (albedo * 0.75 + 0.03) * uAmbientSky * 0.60 * smoothstep(0.0, 0.9, mirror.y));
  painted += deepNight * (lining * vec3(0.40, 0.32, 0.40) + vec3(0.20, 0.14, 0.40) * edge * edge * edge);
  painted += diffuseColor.rgb * ember * (0.75 + 0.35 * sin(uTime * 2.6 - vGear.y * 16.0));
  painted = mix(painted, vec3(1.45, 0.98, 0.46), ink * ink * 0.9);`;
const PARS = `const vec3 FLASH_TONE = vec3(1.0, 0.80, 0.46); uniform float uDress; uniform vec2 uGlow;\nvarying vec3 vHeroWorld;\nfloat hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) * 6.283; }\n${NOISE}${LIGHT}${SHADOW}${FOG}`;

/** 0 dolu, 1 yok: kamera burnunun dibindeyken kahraman nokta nokta erir. Gölgesi yerde kalır. */
export const heroGhost = { value: 0 };
/** Kıyafet değişirken bütün gövdeyi saran kısa ışık, 0..1. */
export const heroFlash = { value: 0 };
/** Altın işlemeden geçen büyü ışığı: x parlaklık, y akışın evresi. */
export const regalGlow = { value: new Vector2() };
const GHOST_PARS = /* glsl */ `uniform float uGhost;
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer(vec2 a) { return bayer2(a * 0.5) * 0.25 + bayer2(a); }`;
const GHOST_CUT = 'if (uGhost > 0.0 && bayer(gl_FragCoord.xy) + 0.03 < uGhost) discard;';

const worldVertex = (s: WebGLProgramParametersWithUniforms): void => {
  Object.assign(s.uniforms, paintUniforms, nightUniforms, { uGhost: heroGhost, uDress: heroFlash, uGlow: regalGlow });
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GHOST_PARS}`).replace('#include <clipping_planes_fragment>', `${GHOST_CUT}\n#include <clipping_planes_fragment>`);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHeroWorld;');
};

/** Kurdele rüzgârda dalgalanır: kökte durur, uçta savrulur. */
const FLUTTER = `vGear = transformed; vHigh = aHigh; if (uv.x < 0.25 && uv.y > 0.75 && uv.y < 0.875) { float free = max(0.0, -position.y); transformed.x += sin(free * 24.0 - uTime * 5.2) * 0.085 * free; transformed.z += sin(free * 17.0 - uTime * 3.7) * 0.10 * free; }`;

export type PaintKind = 'cloth' | 'skin' | 'gear';
/** `drawn` yalnız silahta: bu yükseklikten yukarısı henüz çizilmemiştir. */
export function paintMaterial(map: Texture, kind: PaintKind = 'cloth', drawn: { value: number } | null = null, share: Texture | null = null, cut: Cut | null = null, slit: Slit | null = null): MeshLambertMaterial {
  const head = headAtlas(map), hair = head && kind === 'cloth';
  const m = new MeshLambertMaterial({ map, side: head ? FrontSide : DoubleSide, vertexColors: true });
  m.fog = false;
  m.onBeforeCompile = (s) => {
    worldVertex(s);
    s.vertexShader = s.vertexShader.replace('#include <shadowmap_pars_vertex>', '').replace('#include <shadowmap_vertex>', '').replace('#include <worldpos_vertex>', WORLD);
    if (drawn) {
      s.uniforms.uDrawn = drawn; s.uniforms.uCut = cut!; s.uniforms.uSlit = slit!; s.uniforms.uShare = { value: share }; s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', GEAR).replace('#include <common>', `#include <common>\nvarying vec3 vGear; varying float vHigh; uniform float uDrawn; uniform vec2 uCut; uniform sampler2D uShare; ${SLIT}`);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHigh; varying vec3 vGear; varying float vHigh; uniform float uTime;').replace('#include <project_vertex>', `${FLUTTER}\n#include <project_vertex>`);
    }
    if (kind === 'cloth' && !head) {
      const collarPars = '#include <common>\nvarying vec3 vCollar;';
      s.vertexShader = s.vertexShader.replace('#include <common>', collarPars)
        .replace('#include <uv_vertex>', `#include <uv_vertex>\n${COLLAR}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', collarPars)
        .replace('#include <map_fragment>', `#include <map_fragment>\n${LINEN}`);
    }
    if (hair) {
      // Tel izleri ana rengin içinde kalsın, parlama kuşağı onları örtmesin.
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.50, 0.347, 0.164), 0.54);`);
    }
    const start = s.fragmentShader.indexOf('#include <lights_lambert_fragment>'), end = s.fragmentShader.indexOf('#include <envmap_fragment>');
    s.fragmentShader = `${s.fragmentShader.slice(0, start)}${shadeOf(kind, hair)}\n${s.fragmentShader.slice(end)}`
      .replace('#include <shadowmap_pars_fragment>', kind === 'gear' ? PARS + NIGHT : PARS)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb; float occl = vColor.a;')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = paintFog(gl_FragColor.rgb, vHeroWorld);');
  };
  m.customProgramCacheKey = () => `hero-paint-${kind}`;
  return m;
}

const UNCUT = new Vector2(-1e3, 0), SHUT = new Vector4(0, 0, 0, 1e3);
/** Ters kabuk çizgisi: rengi dokunun koyusudur, ortamın ışığıyla solar. */
export function lineMaterial(map: Texture, width: number, drawn: { value: number } = { value: Infinity }, cut: Cut | null = null, slit: Slit = { value: SHUT }): MeshBasicMaterial {
  const m = new MeshBasicMaterial({ map, side: BackSide });
  if (headAtlas(map)) m.defines = { HERO_HEAD: 1 };
  m.fog = false;
  m.onBeforeCompile = (s) => {
    worldVertex(s);
    s.uniforms.uWidth = { value: width }; s.uniforms.uDrawn = drawn; s.uniforms.uCut = cut ?? { value: UNCUT }; s.uniforms.uSlit = slit;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uWidth, uDrawn; attribute float aHigh; varying float vHigh;')
      .replace('#include <project_vertex>', /* glsl */ `
        #ifndef USE_SKINNING
          vec3 objectNormal = normal;
        #endif
        ${WORLD}
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        vHigh = aHigh;
        float stroke = 1.0;
        #ifdef HERO_HEAD
          stroke = mix(1.0, 0.68 - 0.22 * normal.y, smoothstep(1.38, 1.48, position.y));
          stroke *= 1.0 - 0.48 * smoothstep(1.48, 1.50, position.y);
        #endif
        mvPosition.xyz += normalize(normalMatrix * objectNormal) * uWidth * stroke;
        gl_Position = position.y > uDrawn ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vHeroWorld; varying float vHigh; uniform vec2 uCut; uniform vec3 uSunColor, uAmbientSky; ${SLIT}\n${FOG}`)
      .replace('#include <map_fragment>', 'if (vHigh < uCut.x + 0.045 || slitOf(vHeroWorld) < 0.0) discard;\n#include <map_fragment>\n diffuseColor.rgb = diffuseColor.rgb * diffuseColor.rgb * vec3(0.42, 0.30, 0.30) * (uAmbientSky + uSunColor * 0.16);')
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = paintFog(gl_FragColor.rgb, vHeroWorld);');
  };
  m.customProgramCacheKey = () => 'hero-line';
  return m;
}
