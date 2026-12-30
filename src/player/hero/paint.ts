/** Bedenin ve kıyafetlerin boyası: `material.ts` ışığı üstüne kabartı, deri ve metal parıltısı, yüz çizimi ve kumaş düğümleri. */
import { DoubleSide, MeshDepthMaterial, RGBADepthPacking, SRGBColorSpace, type IUniform, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { lineMaterial, paintMaterial } from './material';
import { NIGHT } from './night';
import { FACE_PARS, JAW } from './faceShader';

export interface Skin { /** Renk. */ map: Texture; /** Eğim, parlaklık, metal. */ share: Texture }
export type Uniforms = Record<string, IUniform>;
type Shader = WebGLProgramParametersWithUniforms;

const RELIEF = /* glsl */ `
  vec4 share = texture2D(uShare, vMapUv); vec2 slope = share.rg * 2.0 - 1.0;
  vec3 dpx = dFdx(vViewPosition), dpy = dFdy(vViewPosition); vec2 dux = dFdx(vMapUv), duy = dFdy(vMapUv);
  vec3 across = cross(dpy, normal), down = cross(normal, dpx), tu = across * dux.x + down * duy.x, tv = across * dux.y + down * duy.y;
  normal = normalize(normal + (tu * slope.x + tv * slope.y) * inversesqrt(max(max(dot(tu, tu), dot(tv, tv)), 1e-20)) * 0.75);`;
/** Deri geniş ve donuk, metal dar ve kendi renginde parlar. */
const GLOSS = /* glsl */ `
  float metal = step(0.5, share.b) * float(gl_FrontFacing), gloss = min(1.0, (share.b - 0.5 * step(0.5, share.b)) * 2.0); vec3 mirror = reflect(-heroV, heroN);
  painted += occl * sun * uSunColor * pow(max(0.0, dot(mirror, uSunDir)), mix(5.0, 46.0, gloss * gloss)) * gloss * mix(vec3(0.075), albedo * 1.5, metal);
  painted += metal * occl * (albedo + 0.02) * uAmbientSky * 0.75 * smoothstep(-0.1, 0.9, mirror.y);`;
/** Büyü yaparken yaldızın içinden geçen ışık. */
const GILT = /* glsl */ `
  float current = 0.55 + 0.45 * sin(vMapUv.y * 21.0 + uGlow.y); painted += vec3(1.0, 0.62, 0.22) * metal * uGlow.x * (0.35 + 0.95 * current * current);`;
/** Saçta tepeyi dolanan kırık parlama kuşağı. */
const HAIR_BAND = /* glsl */ `
  float band = 1.0 - abs(dot(normalize(heroV + vec3(0.0, 1.15, 0.0)), heroN) - 0.93) / 0.075; painted += albedo * (uAmbientSky * 0.55 + uSunColor * 0.16 * sun) * smoothstep(0.1, 0.9, band + (share.r - 0.5) * 1.6) * occl;`;

/** Kumaş yüzeyi: düğümler dokudan okunur, aralar Catmull-Rom; `_egim` dikişteki kıvrımın eğimi ve yüzün yönü. assets-src/kahraman2/dikis.py ile aynı hesap. */
const CLOTH_PARS = /* glsl */ `
uniform highp sampler2D uNodes; uniform vec3 uGrid; uniform float uPull, uShoulder; attribute vec3 _rc, _egim;
vec3 node(ivec2 i) { ivec2 m = ivec2(uGrid.xy) - 1, a = clamp(i, ivec2(0), m); vec3 p = texelFetch(uNodes, a, 0).xyz; return a == i ? p : 2.0 * p - texelFetch(uNodes, clamp(a + a - i, ivec2(0), m), 0).xyz; }
void cubic(float t, out vec4 w, out vec4 d) {
  float t2 = t * t, t3 = t2 * t; w = 0.5 * vec4(-t + 2.0 * t2 - t3, 2.0 - 5.0 * t2 + 3.0 * t3, t + 4.0 * t2 - 3.0 * t3, t3 - t2); d = 0.5 * vec4(-1.0 + 4.0 * t - 3.0 * t2, -10.0 * t + 9.0 * t2, 1.0 + 8.0 * t - 9.0 * t2, 3.0 * t2 - 2.0 * t);
}
void cloth(out vec3 p, out vec3 n) {
  vec2 i = clamp(floor(_rc.xy), vec2(0.0), uGrid.xy - 2.0); vec4 wx, dx, wy, dy; cubic(_rc.x - i.x, wx, dx); cubic(_rc.y - i.y, wy, dy);
  vec3 pu = vec3(0.0), pv = vec3(0.0); p = vec3(0.0);
  for (int r = 0; r < 4; r++) { vec3 row = vec3(0.0), slide = vec3(0.0); for (int c = 0; c < 4; c++) { vec3 q = node(ivec2(i) + ivec2(c - 1, r - 1)); row += q * wx[c]; slide += q * dx[c]; } p += row * wy[r]; pv += row * dy[r]; pu += slide * wy[r]; }
  vec3 face = normalize(cross(pu, pv)) * uGrid.z; p += face * _rc.z; n = normalize(cross(pu + face * _egim.x, pv + face * _egim.y)) * uGrid.z * _egim.z;
}`;
const CLOTH_PULL = /* glsl */ `
  float row = _rc.y / (uGrid.y - 1.0);
  float back = smoothstep(0.0, 0.04, position.z) * smoothstep(0.0, 0.05, row);
  float bias = mix(uShoulder * back, uPull, smoothstep(0.35, 0.7, row));
  float pull = bias * smoothstep(0.0, 0.35, dot(normalize(normalMatrix * clothN), -normalize(mvPosition.xyz))) / length(mvPosition.xyz);
  vec4 pulled = projectionMatrix * vec4(mvPosition.xyz * (1.0 - pull), 1.0);
  gl_Position.z = pulled.z / pulled.w * gl_Position.w;`;
const CLOTH_BEGIN = 'vec3 transformed, clothN; cloth(transformed, clothN);';
/** Nefes göğsü ve karnı kabartır; eklenen miktar dinlenme yerine göredir. */
const BREATH = 'transformed += normalize(vec3(position.x, 0.0, position.z + 0.01)) * uBreath * smoothstep(1.03, 1.17, position.y) * smoothstep(1.31, 1.22, position.y) * smoothstep(0.17, 0.12, abs(position.x)) * smoothstep(0.05, -0.05, position.z);';

export const breathing: IUniform<number> = { value: 0 };
export type PaintKind = 'cloth' | 'skin' | 'hair' | 'sheet' | 'night';

/** Öteki oyuncuların rengi: pelerinin yeşili ve ceketin laciverti kendi koyuluğunda bordoya (1), hardala (2) ya da mora (3) döner; keten, deri, çizme ve yaldız kalır. */
const DYE = /* glsl */ `
  vec3 worn = diffuseColor.rgb; float tone = luma(worn), green = step(worn.b, worn.g) * smoothstep(-0.135, -0.085, (worn.g - worn.r) / max(worn.g, 1e-4)) * (1.0 - smoothstep(0.14, 0.22, tone)), navy = smoothstep(0.40, 0.55, (worn.b - worn.r) / max(worn.b, 1e-4));
  vec3 dyed = uDye < 1.5 ? vec3(0.200, 0.012, 0.026) : uDye < 2.5 ? vec3(0.330, 0.150, 0.012) : vec3(0.120, 0.022, 0.215);
  diffuseColor.rgb = mix(worn, dyed * (0.55 + 9.0 * tone), min(uDye, 1.0) * max(green, navy));`;

function prepare({ map, share }: Skin): void { map.flipY = share.flipY = false; map.colorSpace = SRGBColorSpace; map.anisotropy = share.anisotropy = 8; }

export function heroMaterial(skin: Skin, kind: PaintKind, uniforms: Uniforms = {}, gilded = false): Material {
  prepare(skin);
  const m = paintMaterial(skin.map, kind === 'skin' ? 'skin' : 'cloth'), base = m.onBeforeCompile, sheet = kind === 'sheet' || kind === 'night', cloth = sheet || kind === 'cloth';
  m.onBeforeCompile = (s, renderer) => {
    base.call(m, s, renderer); Object.assign(s.uniforms, uniforms, { uShare: { value: skin.share }, uBreath: breathing });
    vertex(s, sheet ? 'sheet' : kind === 'skin' ? 'skin' : kind === 'cloth' ? 'body' : 'plain');
    if (kind === 'skin') s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec4 uMouth;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position; ${JAW}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uShare;${cloth ? ' uniform float uDye;' : ''}\n${kind === 'skin' ? FACE_PARS : ''}`)
      .replace('#include <normal_fragment_maps>', RELIEF)
      .replace('float occl = vColor.a;', `float occl = vColor.a; ${cloth ? DYE : ''} ${kind === 'skin' ? 'float shine; diffuseColor.rgb = drawFace(diffuseColor.rgb, vRest, shine);' : sheet ? `vec3 lining = vec3(0.0); if (!gl_FrontFacing) { ${kind === 'night' ? 'lining = night(vMapUv * vec2(1.6, 1.9), vViewPosition.xy / vViewPosition.z * 1.6, 0.55, uTime); diffuseColor.rgb = lining * 0.5;' : 'diffuseColor.rgb *= 0.60;'} }` : ''}`)
      .replace('vec3 outgoingLight = painted;', `${GLOSS}${gilded ? GILT : ''}${kind === 'hair' ? HAIR_BAND : ''}${kind === 'skin' ? 'painted = mix(painted, vec3(1.0) * max(luma(uAmbientSky + uSunColor * 0.4), 0.35), min(shine, 1.0) * 0.8);' : ''}${kind === 'night' ? 'if (!gl_FrontFacing) painted = painted * 0.22 + lining * 0.62 * occl;' : ''}\nvec3 outgoingLight = painted;`);
    if (kind === 'night') s.fragmentShader = s.fragmentShader.replace('void main() {', `${NIGHT}\nvoid main() {`);
  };
  m.customProgramCacheKey = () => `hero-worn-${kind}-${gilded}`; return m;
}

function vertex(s: Shader, form: 'sheet' | 'skin' | 'body' | 'plain'): void {
  if (form === 'sheet') s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CLOTH_PARS}`).replace('#include <beginnormal_vertex>', `${CLOTH_BEGIN}\nvec3 objectNormal = clothN;`).replace('#include <begin_vertex>', '').replace('#include <project_vertex>', `#include <project_vertex>\n${CLOTH_PULL}`);
  if (form === 'body') s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uBreath;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${BREATH}`);
}

/** Dış çizgi: yüzeyin kendi renginin sıcak koyusu. */
const INK = 'vec3(1.05, 0.72, 0.62)';
export function edgeMaterial(skin: Skin, width: number, sheet: Uniforms | null = null): Material {
  const m = lineMaterial(skin.map, width), base = m.onBeforeCompile;
  m.onBeforeCompile = (s, renderer) => {
    base.call(m, s, renderer); s.fragmentShader = s.fragmentShader.replace('vec3(0.42, 0.30, 0.30)', INK); if (!sheet) return; Object.assign(s.uniforms, sheet);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CLOTH_PARS}`).replace('#include <begin_vertex>', CLOTH_BEGIN).replace('vec3 objectNormal = normal;', 'vec3 objectNormal = clothN;').replace(/}\s*$/, `${CLOTH_PULL}\n}`);
  };
  m.customProgramCacheKey = () => `hero-worn-line-${sheet !== null}`; return m;
}
/** Kumaşın gölgesi de düğümlerden çizilir. */
export function sheetDepth(uniforms: Uniforms): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, uniforms); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${CLOTH_PARS}`).replace('#include <begin_vertex>', CLOTH_BEGIN); };
  m.customProgramCacheKey = () => 'hero-worn-depth'; return m;
}
