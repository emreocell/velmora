import * as T from 'three';
import type { GameContext } from '../../contracts';
import { openable } from '../../render/cutaway';
import { paintMaterial, type PaintOptions } from '../../render/paintMaterial';
import { loadFeathered } from './feathered';
import { skeletonOf, type Skeleton } from './skeleton';

export { warning } from './warning';

/** Kemikli koruyucular: boyalı atlas, plakaların arasından sızan kor ve rüzgârda oynayan ince yüzeyler. */
const BASE = 'models/koruyucu/';
/** Köşe rengi 0,5 = nötr yazılır; parlak plakaya yer kalsın diye. */
const TINT = 2;
const VERTEX = /* glsl */ `
attribute vec4 _aux; varying vec4 vAux; uniform float uClock, uSway;
`;
const SWAY = /* glsl */ `
  #include <begin_vertex>
  vAux = _aux;
  transformed += normal * _aux.y * uSway * (.34 * sin(uClock * 1.7 + position.y * .55 + position.x * .3) + .16 * sin(uClock * 3.1 + position.z * 1.1));
`;
const COOL = '  float ember = clamp(vAux.x, 0., 1.) * uPower;\n';
const HEAT = /* glsl */ `
  painted = painted * mix(vec3(1.), uSunlit, smoothstep(.12, .6, luma(painted))) + diffuseColor.rgb * uFill * (1. - lit);
  if (uWorn > 0.) {   // dövüş yıprattıkça kurum ve derin çizikler siner
    float soil = smoothstep(.62 - .3 * uWorn, .8, vnoise(vPaintAt.xy * 1.1 + vPaintAt.z * .8)), slash = smoothstep(.045, .0, abs(vnoise(vPaintAt.yz * vec2(.5, 1.7) + vPaintAt.x * .6) - .5)) * smoothstep(.45, .7, vnoise(vPaintAt.zx * .7 + 9.));
    painted *= 1. - uWorn * (.5 * soil + .45 * slash);
  }
  painted += uEdge * pow(1. - clamp(abs(dot(paintN, paintV)), 0., 1.), 2.5) * smoothstep(-.5, .7, paintN.y) * (.7 + .5 * vnoise(vPaintAt.xy * 2. + vPaintAt.z));
  painted = mix(painted, painted + vec3(.75, .42, .24) * (.1 + 1.6 * luma(painted)), uFlush * .6);
${COOL}  if (ember > .002) {
    float breath = .82 + .18 * sin(uClock * 1.6 + vPaintAt.y * .7 + vPaintAt.z * .4);
    float core = vAux.z > .9 ? .35 + 1.3 * smoothstep(.015, .13, diffuseColor.r) : 1.;
    float hot = ember * breath * core * (1. + stroke.x * .6);
    painted += mix(uEmber[0], uEmber[1], smoothstep(.2, .9, hot)) * hot * min(1.3, hot * 2.2 + .15);
  }
  if (uScorch > 0. && abs(vAux.z - .25) < .1) {   // yanan kitap: kömürleşir, kenarında kor gezinir
    float burn = smoothstep(.1, .25, uScorch * 1.25 - .07 * vPaintAt.y + .35 * (vnoise(vPaintAt.xz * 1.9 + vPaintAt.y * 1.3) - .5));
    float crawl = smoothstep(.55, .85, vnoise(vPaintAt.xy * 6. + vPaintAt.z * 5. + uClock * .25));
    painted = mix(painted, painted * vec3(.16, .12, .13) + crawl * vec3(1.5, .38, .05), burn);
  }
  if (vAux.w > .01) {
    float edge = pow(1. - clamp(abs(dot(paintN, paintV)), 0., 1.), 2.);
    vec3 inner = diffuseColor.rgb * diffuseColor.rgb;
    painted += vAux.w * (edge * vec3(.26, .42, .52) + inner * mix(vec3(.30, .46, .54), vec3(.08, .12, .15), lit) * (.6 + .5 * uPower));   // gölgede kalan buz içinden aydınlanır
    diffuseColor.a = mix(1., .50 + .50 * smoothstep(.0, .55, edge + .35 * diffuseColor.r), vAux.w);
  }
  vec3 outgoingLight = painted + totalEmissiveRadiance;
`;
/** Kuzey ışığı: uv.x*LANES'in tam kısmı şerit no, kesri boyuna yer; uv.y parlak alt kenardan eriyen üste. */
export const LANES = 8;
const CURTAIN_VERTEX = /* glsl */ `
  #include <begin_vertex>
  vCurtain = vec2(uv.x * ${LANES}., uv.y);
  float along = fract(vCurtain.x);
  transformed += normal * along * (.42 * sin(along * 8. - uClock * 1.1 + vCurtain.x) + .2 * sin(along * 17. - uClock * 1.7)) * uWave;
`;
const CURTAIN = /* glsl */ `
  float along = fract(vCurtain.x), up = vCurtain.y, lane = floor(vCurtain.x) * 1.7;
  float fold = sin(along * 21. + lane + 1.6 * sin(along * 6. - uClock * .5));
  float ray = .5 + .32 * sin(along * 95. + lane + up * 5. + 2.5 * fold) + .18 * sin(along * 41. - uClock * .6 + up * 3.);
  float hem = .10 + .07 * fold;
  float top = 1. - .38 * (.5 + .5 * sin(along * 63. + lane + 3. * fold));   // ışınların boyu farklı: üst kenar saçaklı erir
  float veil = smoothstep(hem - .09, hem + .10, up) * pow(clamp(1. - (up - hem) / (top - hem), 0., 1.), 1.1);
  float blush = smoothstep(-.55, .75, sin(along * 9. + lane * 2.1 - uClock * .22) + (up - .4) * 1.5);
  vec3 outgoingLight = mix(vec3(.16, .90, .50), vec3(.98, .30, .68), blush);
  outgoingLight = mix(outgoingLight, vec3(.95, 1.05, .92), smoothstep(.45, .0, abs(up - hem - .10) * 4.) * .26 + .20 * ray * ray);
  diffuseColor.a = uLife * min(1., veil * (.85 + .9 * ray * ray)) * smoothstep(0., .07, along) * smoothstep(1., .62, along);
`;
/** wave: perdenin savrulma payı; life: 0 sönük, 1 canlı. */
export function curtain(clock: { value: number }, wave = 1) {
  const life = { value: 1 };
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, forceSinglePass: true });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uClock: clock, uLife: life, uWave: { value: wave } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCurtain; uniform float uClock, uWave;').replace('#include <begin_vertex>', CURTAIN_VERTEX);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCurtain; uniform float uClock, uLife;').replace('vec3 outgoingLight = reflectedLight.indirectDiffuse;', CURTAIN);
  };
  return { material, life };
}

/** Yontma taş: köşe rengine damar, leke ve yosun biner; atlas gerekmez. `hot` kabuğu yarılmış kor topağıdır. */
const MASONRY = /* glsl */ `
  #include <color_fragment>
  vec3 quarry = vPaintAt * vec3(1.1, 1.7, 1.1);
  float vein = .5 * vnoise(quarry.xy + quarry.z * 1.3) + .3 * vnoise(quarry.zy * 3.1 + quarry.x * 2.) + .2 * vnoise(quarry.xz * 9. + quarry.y * 7.);
  float pit = smoothstep(.34, .2, vnoise(quarry.xy * 5. + quarry.z * 4.6)) * .3;
  diffuseColor.rgb *= (.62 + floor(vein * 8. + .5) * .105) * (1. - pit);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.84, .9, 1.12), smoothstep(.42, .7, vnoise(quarry.zx * .55 + quarry.y * .4)));
`;
const CRUST = /* glsl */ `
  float cooled = smoothstep(.40, .56, vnoise(vPaintAt.xy * 5. + vPaintAt.z * 4.) * .7 + .3 * vnoise(vPaintAt.zy * 11.));
  float ember = clamp(vAux.x, 0., 1.) * uPower * (vAux.z > .4 && vAux.z < .6 ? 1. - .9 * cooled : 1. - .85 * cooled * smoothstep(.3, .6, vAux.x));
`;

/** Duvarın kesiti kahramanın önünde ve bastığı yerde biter; devin pençesi ise onu içine alır: gövdede kesit kahramanın ardına ve ayağına dek sürer, m. */
const BODY_CUT = [
  ['(1. - smoothstep(.93, 1., t))', '(1. - smoothstep(.7, 1.2, (t - 1.) * length(hero)))'],
  ['if (p.y < uCutHero.y - 1.3) return 1.;', 'if (p.y < uCutHero.y - 1.8) return 1.;'],
  ['smoothstep(uCutHero.y - 1.3, uCutHero.y - .8, p.y)', 'smoothstep(uCutHero.y - 1.8, uCutHero.y - 1.3, p.y)'],
] as const;
/** Gövde yalnız kahramanın çevresinde açılır. */
function parted<M extends T.Material>(m: M): M {
  const own = openable(m, false).onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.customProgramCacheKey = () => `${key()}-govde`;
  m.onBeforeCompile = (s, r) => { own(s, r); for (const [wall, body] of BODY_CUT) { if (!s.fragmentShader.includes(wall)) console.error('gövde kesiti: cutaway.ts değişmiş', wall); s.fragmentShader = s.fragmentShader.replace(wall, body); } };
  return m;
}

/** Koruyucuya özgü ışıma rengi [sönük, sıcak], gölgeye dolan ışık ve ince yüzey ayarı. */
interface Look { /** Atlassız yontma taş. */ masonry?: boolean; /** Atlas modelin içinde. */ inside?: boolean; body?: PaintOptions; /** Güneş alan yüzün rengi bununla çarpılır. */ sunlit?: T.Vector3; fill: T.Vector3; /** Ufkun gövde kenarına çizdiği ışık; koyu gövde koyu dağın önünde bununla okunur. */ edge?: T.Vector3; ember: readonly [T.Vector3, T.Vector3]; thin: PaintOptions }
const PLAIN = new T.Vector3(1, 1, 1), DARK = new T.Vector3();
const LOOKS: Record<string, Look> = {
  'stone-sentinel': { masonry: true, sunlit: new T.Vector3(1.04, 0.98, 0.92), fill: new T.Vector3(0.16, 0.13, 0.15), ember: [new T.Vector3(1.6, 0.36, 0.04), new T.Vector3(3.4, 1.7, 0.42)], body: { moss: 0.35, brush: 0.85, brushScale: 1.7, rim: 0.7 }, thin: {} },
  'last-guardian': { inside: true, sunlit: new T.Vector3(0.9, 0.96, 1.06), fill: new T.Vector3(0.28, 0.21, 0.29), edge: new T.Vector3(0.95, 0.5, 0.27), ember: [new T.Vector3(1.5, 0.42, 0.07), new T.Vector3(3.2, 1.55, 0.42)], thin: {} },
  'frost-stag': { inside: true, fill: new T.Vector3(0.24, 0.20, 0.19), ember: [new T.Vector3(0.35, 0.75, 1.1), new T.Vector3(1.6, 1.9, 2.1)], thin: { through: 0.3, brush: 0.4, rim: 0.9 } },
  'root-mother': { inside: true, sunlit: new T.Vector3(1.12, 0.98, 0.84), fill: new T.Vector3(0.42, 0.27, 0.17), ember: [new T.Vector3(1.3, 0.42, 0.06), new T.Vector3(3.3, 1.9, 0.55)], body: { moss: 0.3, brush: 0.55, brushScale: 1.2, rim: 1 }, thin: { through: 0.8, brush: 0.3 } },
};

type Knob = { value: number };
/** `flush` darbe parlaması, `worn` dövüşün bedende bıraktığı iz; ikisi de 0..1. */
export interface SkinUniforms { clock: Knob; power: Knob; wind: Knob; detail: Knob; scorch: Knob; flush: Knob; worn: Knob }
export const makeKnobs = (): SkinUniforms => ({ clock: { value: 0 }, power: { value: 0 }, wind: { value: 0 }, detail: { value: 1 }, scorch: { value: 0 }, flush: { value: 0 }, worn: { value: 0 } });

/** Atlas gelmezse model köşe renkleriyle çizilir; oyun durmaz. */
async function atlas(ctx: GameContext, name: string, srgb: boolean): Promise<T.Texture | null> {
  try {
    const map = await ctx.loadTexture(`${import.meta.env.BASE_URL}${BASE}${name}.webp`, { srgb });
    map.flipY = false; map.anisotropy = 4; map.needsUpdate = true;
    return map;
  } catch (e) { console.warn(`koruyucu dokusu yüklenemedi: ${name}`, e); return null; }
}

/** Atlası modelin içinde gelenler. */
function innerMap(asset: T.Object3D): T.Texture | null {
  const map = ((asset.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh | undefined)?.material as T.MeshStandardMaterial | undefined)?.map ?? null;
  if (map) map.anisotropy = 4;
  return map;
}

async function loadSkinned(ctx: GameContext, name: string, look: Look) {
  const bare = look.masonry || look.inside, none = Promise.resolve(null);
  const [asset, outer, normalMap] = await Promise.all([ctx.loadModel(`${import.meta.env.BASE_URL}${BASE}${name}.glb`), bare ? none : atlas(ctx, name, true), bare ? none : atlas(ctx, `${name}-n`, false)]);
  const map = bare ? innerMap(asset) : outer;
  const plain = !!look.masonry && !map, tint = plain ? 1 : TINT;
  const uniforms = makeKnobs();
  const materials: T.Material[] = [];
  const paint = (o: PaintOptions = {}): T.MeshLambertMaterial => {
    const m = paintMaterial({ map, normalMap, vertexColors: true, color: new T.Color(tint, tint, tint), side: plain ? T.FrontSide : T.DoubleSide, space: 'object', brush: 0.6, brushScale: 1.5, rim: 0.75, ...o });
    const base = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.normalScale.setScalar(0.9);
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r);
      Object.assign(s.uniforms, { uClock: uniforms.clock, uPower: uniforms.power, uSway: uniforms.wind, uFlush: uniforms.flush, uWorn: uniforms.worn, uEmber: { value: look.ember }, uFill: { value: look.fill }, uEdge: { value: look.edge ?? DARK }, uSunlit: { value: look.sunlit ?? PLAIN }, uScorch: uniforms.scorch });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`).replace('#include <begin_vertex>', SWAY);
      // yüzey tam kameraya bakınca taban eksiye kaçıp NaN veriyor
      s.fragmentShader = s.fragmentShader.replace('pow(1. - max(0., dot(n, v)), 3.)', 'pow(clamp(1. - dot(n, v), 0., 1.), 3.)').replace('#include <common>', '#include <common>\nvarying vec4 vAux; uniform float uPower, uClock, uFlush, uWorn; uniform float uScorch; uniform vec3 uEmber[2], uFill, uEdge, uSunlit;')
        // kenar pikselinde köşe rengi eksiye taşabiliyor; üs alınca NaN olur
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = max(diffuseColor.rgb, vec3(.002));').replace('vec3 outgoingLight = painted + totalEmissiveRadiance;', HEAT);
      if (plain) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', MASONRY).replace(COOL, CRUST);
    };
    m.customProgramCacheKey = () => `koruyucu-${key}-${plain}`;
    materials.push(m);
    return parted(m);
  };
  /** Mühür yayı: boyalı, kendi ışığı azdır. */
  const sealPaint = (glow = '#6e5426'): T.Material => paintMaterial({ map, side: T.DoubleSide, space: 'object', brush: 0.5, brushScale: 0.8, emissive: glow, emissiveMap: map, emissiveIntensity: 1.1 });
  /** Kemiksiz örnekler: aynı atlas, köşe rengiyle koyulan dip. */
  const stuffPaint = (): T.Material => {
    const m = paintMaterial({ map, normalMap, vertexColors: true, color: new T.Color(tint, tint, tint), side: T.DoubleSide, space: 'object', brush: 0.6, brushScale: 1.2, moss: look.body?.moss ?? 0 });
    if (!plain) return openable(m, false);
    const base = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      base.call(m, s, r);
      Object.assign(s.uniforms, { uFill: { value: look.fill } });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFill;').replace('#include <color_fragment>', MASONRY)
        .replace('vec3 outgoingLight = painted +', 'vec3 outgoingLight = painted + diffuseColor.rgb * uFill * 1.8 * (1. - lit) +');
    };
    m.customProgramCacheKey = () => 'koruyucu-yontma';
    return openable(m, false);
  };
  /** Yere yatan boyalı iz: kenarı dokudan kesik, kabartmasız. */
  const groundPaint = (): T.Material => Object.assign(paintMaterial({ map, transparent: true, side: T.DoubleSide, brush: 0.7, brushScale: 1.2 }), { depthWrite: false, forceSinglePass: true });
  const body = paint(look.body), web = paint({ alphaTest: 0.5, through: 0.45, brush: 0.45, ...look.thin });
  const aurora = curtain(uniforms.clock);
  const skins: Record<string, () => T.Material> = { govde: () => body, buz: () => paint({ transparent: true, side: T.FrontSide }), isik: () => aurora.material };
  materials.push(aurora.material);
  const root = new T.Group(), extras = new Map<string, T.BufferGeometry>(), bones: T.Bone[] = [];
  root.add(asset);
  const loose: T.Mesh[] = [], skinned = new Map<string, T.BufferGeometry>();
  let near: T.SkinnedMesh | undefined;
  asset.traverse((o) => {
    const m = o as T.SkinnedMesh;
    if (!m.isMesh) return;
    if (!m.isSkinnedMesh) { loose.push(m); return; }
    const part = (m.userData.name as string | undefined) ?? m.name;   // kemikle aynı adı taşıyan ağın sonuna yükleyici sayı ekler
    m.material = skins[part]?.() ?? web;
    m.receiveShadow = part !== 'isik';
    m.castShadow = m.receiveShadow && part !== 'tuy';   // tutam tutama gölge düşürürse kürk pul pul görünür; gölgeyi çekirdek verir
    m.frustumCulled = false;
    if (part === 'govde') near = m;
    skinned.set(part, m.geometry);
    if (!bones.length) bones.push(...m.skeleton.bones);
  });
  for (const m of loose) { extras.set(m.name, m.geometry); m.removeFromParent(); }
  const far = asset.getObjectByName('uzak') as T.SkinnedMesh | undefined;
  if (near && far?.isSkinnedMesh && far.userData.distance) {
    far.material = near.material;
    asset.add(new T.LOD().addLevel(near, 0).addLevel(far, far.userData.distance, 0.1));
  }
  /** Sisteki hayal: kürksüz çekirdek ile taç, tek ağda. */
  function silhouette(): T.BufferGeometry {
    const at: number[] = [], normal: number[] = [], index: number[] = [], core = Number(asset.getObjectByName('golge')?.userData.count ?? 0) * 3;
    for (const [name, limit] of [['govde', core], ['buz', Infinity]] as const) {
      const g = skinned.get(name);
      if (!g) continue;
      const first = at.length / 3, order = g.index!;
      at.push(...g.getAttribute('position').array); normal.push(...g.getAttribute('normal').array);
      for (let i = 0; i < Math.min(limit, order.count); i++) index.push(first + order.getX(i));
    }
    const out = new T.BufferGeometry().setIndex(index);
    out.setAttribute('position', new T.Float32BufferAttribute(at, 3)); out.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    return out;
  }
  return {
    root, ...skeletonOf(root, bones), uniforms, extras, aurora: aurora.life, sealPaint, stuffPaint, groundPaint, silhouette,
    dispose() {
      root.removeFromParent();
      asset.traverse((o) => { const m = o as T.SkinnedMesh; if (m.isSkinnedMesh) { m.geometry.dispose(); m.skeleton.dispose(); } });
      for (const g of extras.values()) g.dispose();
      for (const m of materials) m.dispose();
      map?.dispose(); normalMap?.dispose();
    },
  };
}

export type SkinnedView = Awaited<ReturnType<typeof loadSkinned>>;
/** Dövüş kodunun iki görünümde de kullandığı ortak yüz. */
export interface GuardianView extends Skeleton { root: T.Object3D; uniforms: SkinUniforms; dispose(): void }
/** Tüylü gövdenin kendi gölgelendiricisi dünyadaki yeri `at` ile taşır. */
async function loadOpen(ctx: GameContext, name: string): Promise<GuardianView> {
  const view = await loadFeathered(ctx, `${import.meta.env.BASE_URL}${BASE}${name}.glb`), { material } = view.root.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh<T.BufferGeometry, T.ShaderMaterial>;
  material.defines = { ...material.defines, vPaintWorld: 'at' };
  parted(material);
  return view;
}
export async function load(ctx: GameContext, name: string): Promise<GuardianView> {
  const look = LOOKS[name];
  return look ? loadSkinned(ctx, name, look) : loadOpen(ctx, name);
}
