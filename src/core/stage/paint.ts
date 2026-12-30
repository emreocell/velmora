import * as THREE from 'three';
import type { GameContext } from '../../contracts';
import { impulsePower, MAX_IMPULSES, type AirState } from '../atmosphere';
import type { GpuMarks } from '../marks';
import { CELL, LAKE_LEVEL, WORLD_HALF, type HillTerrain } from '../terrain';

/** Yer tutucu sahnenin paylaştığı değerler; bütün malzemeler aynı nesneleri okur. */
export interface Shared { [name: string]: THREE.IUniform }
const FOOT_RADIUS = 0.9;

export const createShared = (terrain: HillTerrain, marks: GpuMarks, sun: THREE.Vector3): Shared => {
  const heights = new THREE.DataTexture(terrain.heights, terrain.side, terrain.side, THREE.RedFormat, THREE.FloatType);
  heights.needsUpdate = true;
  return {
    uHeights: { value: heights }, uSun: { value: sun }, uTime: { value: 0 }, uWind: { value: new THREE.Vector3() }, uFeet: { value: new THREE.Vector4(0, 0, 0, FOOT_RADIUS) },
    uPush: { value: Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4()) },
    uMarks: { value: marks.texture }, uMarksNear: { value: marks.detail.texture }, uMarksArea: { value: new THREE.Vector3() },
    uDark: { value: 0 }, uFlash: { value: 0 },
  };
};
export const refreshShared = (s: Shared, ctx: GameContext, marks: GpuMarks, air: AirState, focus: THREE.Vector3, time: number): void => {
  s.uTime!.value = time;
  (s.uWind!.value as THREE.Vector3).set(air.wind.x, air.wind.z, air.wind.strength);
  const feet = s.uFeet!.value as THREE.Vector4, lift = focus.y - ctx.terrain.heightAt(focus.x, focus.z);
  feet.set(focus.x, focus.z, Math.max(0, 1 - lift / 1.4), FOOT_RADIUS);
  air.impulses.forEach((i, n) => (s.uPush!.value as THREE.Vector4[])[n]!.set(i.x, i.z, i.radius, impulsePower(i)));
  (s.uMarksArea!.value as THREE.Vector3).set(marks.detail.origin.x, marks.detail.origin.z, marks.detail.size);
  s.uDark!.value = air.darken;
  s.uFlash!.value = air.flash;
};

export const GLSL = /* glsl */ `
uniform sampler2D uHeights, uMarks, uMarksNear;
uniform vec3 uSun, uWind, uMarksArea; uniform vec4 uFeet; uniform float uTime, uDark, uFlash; uniform vec4 uPush[${MAX_IMPULSES}];
vec3 ink(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
float hash21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + 1.0), f.x), f.y); }
float fbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s / 0.9375; }

// Çizilen üçgenin aynısı: ot ve ayak zemine tam oturur.
float groundAt(vec2 xz) {
  vec2 g = clamp((xz + ${WORLD_HALF.toFixed(1)}) / ${CELL.toFixed(1)}, vec2(0.0), vec2(textureSize(uHeights, 0)) - 1.001), f = fract(g);
  ivec2 i = ivec2(g);
  float b = texelFetch(uHeights, i + ivec2(1, 0), 0).r, c = texelFetch(uHeights, i + ivec2(0, 1), 0).r;
  bool upper = f.x + f.y <= 1.0;
  float o = texelFetch(uHeights, upper ? i : i + ivec2(1, 1), 0).r;
  return upper ? o + (b - o) * f.x + (c - o) * f.y : o + (c - o) * (1.0 - f.x) + (b - o) * (1.0 - f.y);
}

// Göğün bulutsuz rengi; sis de bunu kullanır, uzak dağ gökte erir.
vec3 skyTone(vec3 d) {
  float h = max(d.y, 0.0), s = max(dot(d, uSun), 0.0), side = dot(normalize(d.xz + 1e-5), normalize(uSun.xz)) * 0.5 + 0.5;
  vec3 low = mix(ink(196., 156., 196.), ink(255., 184., 120.), pow(side, 1.6));
  vec3 mid = mix(ink(134., 132., 196.), ink(226., 150., 160.), pow(side, 1.8));
  vec3 high = mix(ink(66., 86., 158.), ink(98., 100., 172.), side);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.20, h));
  c = mix(c, high, smoothstep(0.12, 0.62, h));
  c += ink(255., 176., 92.) * (0.55 * pow(s, 7.0) + 0.5 * pow(s, 60.0)) * (1.0 - 0.5 * smoothstep(0.0, 0.5, h));
  return mix(c, dot(c, vec3(0.3)) * vec3(0.32, 0.28, 0.46), uDark) + uFlash;
}
vec3 aerial(vec3 c, vec3 world, vec3 eye) {
  vec3 v = world - eye; float d = length(v); v /= d;
  float haze = 1.0 - exp(-pow(d * 0.00125, 1.25) * exp(-max(0.0, 0.5 * (world.y + eye.y) - 40.0) * 0.0045));
  vec3 far = skyTone(normalize(vec3(v.x, 0.05 + max(0.0, v.y) * 0.6, v.z)));
  // Orta uzaklık önce mora çalar, sonra ufkun rengine erir.
  vec3 near = mix(ink(96., 100., 168.), far, smoothstep(0.1, 0.85, haze));
  return mix(c, near, haze * 0.93);
}

float wheatAt(vec2 p) { return smoothstep(0.52, 0.58, fbm(p * 0.0085 + 3.7) + 0.06 * (noise(p * 0.09) - 0.5)); }
vec3 fieldColor(vec2 p, float slope) {
  float broad = fbm(p * 0.021), fine = noise(p * 0.33 + 7.0), wheat = wheatAt(p);
  vec3 meadow = mix(ink(84., 122., 52.), ink(158., 178., 76.), smoothstep(0.25, 0.75, broad + 0.25 * (fine - 0.5)));
  meadow = mix(meadow, ink(206., 188., 96.), smoothstep(0.55, 0.85, noise(p * 0.05 + 21.0)) * 0.5);
  vec3 gold = mix(ink(214., 160., 72.), ink(248., 214., 122.), smoothstep(0.2, 0.8, broad + 0.35 * (fine - 0.5)));
  return mix(meadow, gold, wheat);
}
vec4 marksAt(vec2 p) {
  vec2 n = (p - uMarksArea.xy) / uMarksArea.z;
  return all(greaterThan(n, vec2(0.01))) && all(lessThan(n, vec2(0.99))) ? texture2D(uMarksNear, n) : texture2D(uMarks, p / ${(WORLD_HALF * 2).toFixed(1)} + 0.5);
}
const float LAKE = ${LAKE_LEVEL.toFixed(1)};
`;

export interface Brushwork {
  /** `transformed` üzerinde; `vWorld` atanmalı. */ vertex?: string; vertexHead?: string;
  /** `diffuseColor` üzerinde. */ color?: string; fragmentHead?: string;
  /** `outgoingLight` üzerinde. */ light?: string;
  /** Yaprak: arka yüz de ön yüz gibi aydınlanır. */ thin?: boolean;
}
/** Lambert malzemesine sahnenin renk, sis ve rüzgâr diliyle dokunur; gölgeyi three verir. */
export const brush = (shared: Shared, key: string, w: Brushwork, o: THREE.MeshLambertMaterialParameters = {}): THREE.MeshLambertMaterial => {
  const m = new THREE.MeshLambertMaterial(o);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${GLSL}\nvarying vec3 vWorld;\n${w.vertexHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${w.vertex ?? 'vWorld = (modelMatrix * vec4(position, 1.0)).xyz;'}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL}\nvarying vec3 vWorld;\n${w.fragmentHead ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${w.color ?? ''}`)
      .replace('#include <normal_fragment_maps>', w.thin ? 'normal = normalize(vNormal);' : '#include <normal_fragment_maps>')
      .replace('#include <opaque_fragment>', `${w.light ?? ''}\noutgoingLight = aerial(outgoingLight, vWorld, cameraPosition);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `sahne-${key}`;
  return m;
};
