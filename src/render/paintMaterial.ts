/** Oyunun ortak malzemesi: ışığı fırça tonlarına ayırır, gölgeyi laciverte çevirir. Bütün modeller bunu kullanır. */
import { type BufferGeometry, type Color, type ColorRepresentation, type Material, Mesh, MeshLambertMaterial, type MeshStandardMaterial, type Object3D, type Side, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { BRUSH, EMBER, FOG, LIGHT, NOISE, SHADOW, WIND } from './glsl';
import { paintUniforms } from './uniforms';

export interface PaintOptions {
  color?: ColorRepresentation;
  map?: Texture | null; normalMap?: Texture | null; emissiveMap?: Texture | null;
  emissive?: ColorRepresentation; emissiveIntensity?: number;
  vertexColors?: boolean; transparent?: boolean; opacity?: number; alphaTest?: number; side?: Side; flatShading?: boolean;
  /** 0..1 fırça izinin gücü. Yüz ve ten için 0.35, taş ve ahşap için 1. */ brush?: number;
  /** Fırça izinin boyu; 1 = yakında yaklaşık 25 cm darbe. */ brushScale?: number;
  /** Hareket eden modelde 'object': iz yüzeyle birlikte gider. */ space?: 'world' | 'object';
  /** Dikey yüzde darbe yönü: 'across' duvar ve kumaş, 'along' gövde ve direk. */ grain?: 'across' | 'along';
  /** 0..1 kenardaki sıcak ışık. */ rim?: number;
  /** 0..1 kumaş, yaprak gibi ince yüzeyden geçen ışık. */ through?: number;
  /** Göğe bakan yüzde yosun ve toz; 0 kapalı. */ moss?: number;
  /** 0..1 üstte biriken kar. */ snow?: number;
  /** 0..1 yüzeyi yaran kor damarları. */ ember?: number;
  /** Geometrinin `_isik` özniteliği (0..1) fener camını ve ocağı kendi rengiyle parlatır. */ lampMask?: boolean;
}

/** glTF yükleyicisi özel özniteliğin adını küçük harfe çevirir. */
const LAMP_MASK = '_isik';
const LAMP_GLOW = 'vec3(2.8, 1.8, .95)';

const ALL = `${WIND}${BRUSH}${LIGHT}${SHADOW}${FOG}`;

const PARS = /* glsl */`
varying vec3 vPaintWorld; varying vec3 vPaintAt; varying vec3 vPaintNormal;
uniform vec4 uPaint; uniform vec3 uCoat;
#ifdef LAMP_MASK
  varying float vLampMask;
#endif
${NOISE}${ALL}${EMBER}
`;

const SHADE = /* glsl */`
  vec3 paintN = inverseTransformDirection(normal, viewMatrix), paintV = normalize(cameraPosition - vPaintWorld);
  float paintDist = length(cameraPosition - vPaintWorld);
  vec3 stroke = brushAt(vPaintAt, vPaintNormal, paintDist, uPaint.y) * uPaint.x;
  vec3 albedo = diffuseColor.rgb;
  float coat = uCoat.x + uCoat.y > 0. ? paintN.y + stroke.y * .7 + (vnoise(vPaintWorld.xz * 1.7 + vPaintWorld.y) - .5) * .9 : 0.;
  albedo = mix(albedo, vec3(.13, .16, .035) * (1. + stroke.x), smoothstep(.45, .8, coat) * uCoat.x);
  albedo *= 1. + stroke.y * .42 + stroke.x * .2;
  albedo = mix(albedo, vec3(.82, .87, .98) * (1. + stroke.y * .16 + stroke.x * .1), smoothstep(.3, .52, coat) * uCoat.y);
  albedo = mix(albedo, albedo * vec3(1.1, .97, .86), clamp(stroke.y * 2., -.6, 1.));
  albedo *= mix(1., .62, uWet * (.6 + .4 * paintN.y));
  float facing = dot(paintN, uSunDir), turn = hash12(gl_FragCoord.xy) * 6.283;
  float sunlit = facing > -.25 && receiveShadow ? sunShadow(vPaintWorld, paintN, paintDist, stroke.xy * min(.5, .08 + paintDist * .012), turn) : 1.;
  sunlit = smoothstep(.22, .78, sunlit + stroke.x * .5 * (1. - abs(sunlit * 2. - 1.)));
  float lit = paintRamp(facing, stroke.x * .34 + stroke.y * .26) * sunlit;
  float glow = max(0., -facing) * uPaint.w * sunlit + uPaint.w * .35 * lit;
  vec3 painted = paintLight(albedo, paintN, paintV, lit, 1., uPaint.z, glow);
  painted += painted * stroke.z * .3;
  painted += flashLight(albedo, paintN, vPaintWorld);
  painted += uSunColor * uWet * .05 * pow(max(0., dot(reflect(-paintV, paintN), uSunDir)), 24.) * sunlit;
  #if NUM_POINT_LIGHTS > 0
    IncidentLight lamp; float lampLit;
    for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
      getPointLightInfo(pointLights[i], -vViewPosition, lamp);
      lampLit = paintRamp(dot(normal, lamp.direction), stroke.x * .4);
      painted += albedo * lamp.color * (.12 + .88 * lampLit) * RECIPROCAL_PI;
    }
  #endif
  if (uCoat.z > 0.) {
    vec3 at = vPaintWorld * .8; vec3 w = abs(paintN); vec2 q = w.y > max(w.x, w.z) ? at.xz : w.x > w.z ? at.zy : at.xy;
    painted += emberLight(emberVein(q, stroke.xy * .5, paintDist)) * uCoat.z;
  }
  #ifdef LAMP_MASK
    painted += vLampMask * diffuseColor.rgb * ${LAMP_GLOW} * (.9 + .1 * sin(uTime * 9. + vPaintWorld.x * 3.) * sin(uTime * 5.3));
  #endif
  vec3 outgoingLight = painted + totalEmissiveRadiance;
`;

/** Lambert gövdesine boyalı ışığı takar; kemik, örnekleme, doku ve morph three'den gelir. */
const patch = (shader: WebGLProgramParametersWithUniforms, own: Record<string, { value: unknown }>, objectSpace: boolean, along: boolean): void => {
  Object.assign(shader.uniforms, paintUniforms, own);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPaintWorld; varying vec3 vPaintAt; varying vec3 vPaintNormal;\n#ifdef LAMP_MASK\nattribute float ' + LAMP_MASK + '; varying float vLampMask;\n#endif')
    .replace('#include <shadowmap_pars_vertex>', '').replace('#include <shadowmap_vertex>', '').replace('#include <fog_vertex>', '')
    .replace('#include <worldpos_vertex>', /* glsl */`
      vec4 paintWorld = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        paintWorld = instanceMatrix * paintWorld;
      #endif
      paintWorld = modelMatrix * paintWorld;
      vPaintWorld = paintWorld.xyz;
      #ifdef LAMP_MASK
        vLampMask = ${LAMP_MASK};
      #endif
      ${objectSpace ? 'vPaintAt = position; vPaintNormal = normal;' : 'vPaintAt = vPaintWorld; vPaintNormal = inverseTransformDirection(transformedNormal, viewMatrix);'}`);
  const start = shader.fragmentShader.indexOf('#include <lights_lambert_fragment>'), end = shader.fragmentShader.indexOf('#include <envmap_fragment>');
  shader.fragmentShader = `${shader.fragmentShader.slice(0, start)}${SHADE}${shader.fragmentShader.slice(end)}`
    .replace('#include <shadowmap_pars_fragment>', `${along ? '#define GRAIN_ALONG\n' : ''}${PARS}`)
    .replace('#include <fog_fragment>', 'gl_FragColor.rgb = paintFog(gl_FragColor.rgb, vPaintWorld);');
};

export function paintMaterial(o: PaintOptions = {}): MeshLambertMaterial {
  const m = new MeshLambertMaterial({
    color: o.color ?? '#ffffff', map: o.map ?? null, normalMap: o.normalMap ?? null, emissiveMap: o.emissiveMap ?? null,
    emissive: o.emissive ?? '#000000', emissiveIntensity: o.emissiveIntensity ?? 1, vertexColors: o.vertexColors ?? false,
    transparent: o.transparent ?? false, opacity: o.opacity ?? 1, alphaTest: o.alphaTest ?? 0, flatShading: o.flatShading ?? false,
    ...(o.side === undefined ? {} : { side: o.side }),
  });
  const own = { uPaint: { value: [o.brush ?? 1, o.brushScale ?? 1, o.rim ?? 0.6, o.through ?? 0] }, uCoat: { value: [o.moss ?? 0, o.snow ?? 0, o.ember ?? 0] } };
  const objectSpace = o.space === 'object', along = o.grain === 'along';
  m.fog = false;
  if (o.lampMask) m.defines = { LAMP_MASK: 1 };
  m.onBeforeCompile = (s) => patch(s, own, objectSpace, along);
  m.customProgramCacheKey = () => `paint-${objectSpace}-${along}`;
  return m;
}

/** glTF'ten gelen standart malzemeyi boyalıya çevirir; eskisini bırakmaz, çağıran karar verir. */
export function toPaint(src: MeshStandardMaterial, o: PaintOptions = {}): MeshLambertMaterial {
  const m = paintMaterial({
    color: src.color as Color, map: src.map, normalMap: src.normalMap, emissiveMap: src.emissiveMap, emissive: src.emissive, emissiveIntensity: src.emissiveIntensity,
    vertexColors: src.vertexColors, transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest, side: src.side, flatShading: src.flatShading, ...o,
  });
  m.name = src.name;
  return m;
}

export const hasLampMask = (g: BufferGeometry): boolean => g.hasAttribute(LAMP_MASK);

/** Bir modelin bütün standart malzemelerini çevirir; paylaşılan malzeme paylaşılmış kalır. */
export function paintModel(root: Object3D, o: PaintOptions = {}): void {
  const plain = new Map<Material, Material>(), masked = new Map<Material, Material>();
  const swap = (m: Material, lampMask: boolean): Material => {
    if (!('isMeshStandardMaterial' in m)) return m;
    const done = lampMask ? masked : plain;
    let p = done.get(m);
    if (!p) { p = toPaint(m as MeshStandardMaterial, { ...o, lampMask }); done.set(m, p); m.dispose(); }
    return p;
  };
  root.traverse((c) => {
    if (!(c instanceof Mesh)) return;
    const lit = hasLampMask(c.geometry as BufferGeometry);
    c.material = Array.isArray(c.material) ? c.material.map((m: Material) => swap(m, lit)) : swap(c.material as Material, lit);
    c.castShadow = c.receiveShadow = true;
  });
}
