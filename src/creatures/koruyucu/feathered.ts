import * as T from 'three';
import type { GameContext } from '../../contracts';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';
import { skeletonOf } from './skeleton';

/** Köşe verisi: uv.y yüzey türü (0 gövde, 1 ince tüy ve kurdele, 2 altın, 3 ışıyan mühür). */
const DEFORM = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  uniform float clock, wind;
  #ifdef PLUMAGE
    attribute vec2 uv1;
    varying vec2 atlasUv;
  #endif
  #ifdef FOLD
    attribute vec4 _fold;
    uniform vec2 tuck;
    uniform float trunk;
    float folded() { return _fold.w * (position.x > 0. ? tuck.x : tuck.y); }
    mat4 back() { return bindMatrixInverse * getBoneMatrix(trunk) * bindMatrix; }
  #endif
  vec3 stirred(vec3 v) {
    if (uv.y == 1.) {
      v.x += wind * .08 * sin(2. * clock + .82 * v.z + .67 * v.x);
      v.y += wind * .092 * sin(2.4 * clock + .8 * v.x + .7 * v.z);
    }
    return v;
  }
  vec4 posed(vec3 v) {
    vec3 transformed = stirred(v);
    #include <skinbase_vertex>
    #include <skinning_vertex>
    #ifdef PLUMAGE
      atlasUv = uv1;
    #endif
    #ifdef FOLD
      if (_fold.w > 0.) {
        vec3 closed = _fold.xyz * 32. - 16.;
        transformed = mix(transformed, (back() * vec4(stirred(closed), 1.)).xyz, folded());
      }
    #endif
    return modelMatrix * vec4(transformed, 1.);
  }`;
const VERTEX = /* glsl */ `${DEFORM}
  varying vec3 local, n, at, pigment;
  flat varying float fx;
  void main() {
    vec4 p = posed(position);
    vec3 objectNormal = normal;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #ifdef FOLD
      if (_fold.w > 0.) {
        vec3 side = normalize(vec3(sign(position.x), .42 + normal.y, .18));
        objectNormal = mix(objectNormal, mat3(back()) * side, folded());
      }
    #endif
    n = mat3(modelMatrix) * objectNormal;
    local = position; pigment = color.rgb; at = p.xyz; fx = uv.y;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;
const CUTOUT = /* glsl */ `
  #ifdef PLUMAGE
    varying vec2 atlasUv;
    uniform sampler2D map;
    uniform float alphaTest;
  #endif
  vec4 sampleInk() {
    #ifdef PLUMAGE
      vec4 ink = texture2D(map, atlasUv);
      #ifdef ALPHA_TO_COVERAGE
        float width = clamp(fwidth(ink.a), .02, .38);
        ink.a = smoothstep(alphaTest - width, alphaTest + width, ink.a);
        if (ink.a <= 0.) discard;
      #else
        if (ink.a < alphaTest) discard;
        ink.a = 1.;
      #endif
      return ink;
    #else
      return vec4(1.);
    #endif
  }`;
const FRAGMENT = /* glsl */ `${CUTOUT}
  uniform sampler2D paper;
  uniform float power, clock, detail, worn, flush;
  varying vec3 local, n, at, pigment;
  flat varying float fx;
  ${NOISE}${LIGHT}${SHADOW}${FOG}
  void main() {
    vec4 ink = sampleInk();
    vec3 base = pigment * ink.rgb;
    vec3 N = normalize(n), V = cameraPosition - at;
    float far = length(V);
    V /= far;
    if (dot(N, V) < 0.) N = -N;
    vec2 st = (local.xy + local.z * vec2(.43, .69)) * .172 + .018 * sin(local.yz * 3.);
    float fleck = texture2D(paper, st).r - .5;
    if (detail > .5) fleck += .53 * (texture2D(paper, local.zy * .38 - local.x * .16).r - .5);
    float grain = fleck;
    #ifdef PLUMAGE
      fleck *= .14;
    #endif
    vec3 paint = base * (1. + fleck * .65), glow = vec3(0.);
    float own = 1.;
    // Dövüş yıprattıkça tüylere is ve toprak siner; darbe anında yüz kızarır.
    float soil = worn * (1. - smoothstep(-.22, .08, grain - .02 * local.y));
    paint = mix(paint, paint * vec3(.42, .36, .40) + vec3(.02, .012, .016), soil * .8);
    paint = mix(paint, vec3(1., .72, .52), flush * .55);
    if (fx == 2.) { glow = base * 1.1; own = .35; }
    if (fx == 3.) {
      if (power < .01) discard;
      glow = base * vec3(3., 3.2, 2.7) * power;
    }
    // Dünyanın güneşi, gölgesi ve sisi; fırça lekesi ışığın sınırını kırar.
    float sun = dot(N, uSunDir) + .34 * fleck, shade = sunShadow(at, N, far, vec2(0.), hash12(gl_FragCoord.xy) * 6.283);
    float wash = .74 * smoothstep(-.42, .71, sun) + .26 * smoothstep(-.12, .19, sun);
    vec3 amb = mix(uAmbientGround, uAmbientSky, N.y * .5 + .5);
    vec3 c = paint * mix(vec3(luma(amb)), amb, .6) * 1.3;
    c = mix(c, paintShade(paint, N, 1.), .3) + paint * uSunColor * wash * mix(.12, 1., shade) * .36;
    float rim = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
    c += (paint * .7 + .1) * uSunColor * rim * max(.08, sun + .28) * mix(.3, 1., shade) * .34;
    #ifdef PLUMAGE
      // Boyanmış gölgelerde mürekkebin soğuk tonu gün ışığında da kalır.
      c = mix(c, paint * vec3(1.07, 1.04, 1.12), .31);
      c = mix(c, vec3(luma(c)), .10);
    #endif
    c += flashLight(paint, N, at);
    gl_FragColor = vec4(paintFog(c * own + glow, at), ink.a);
    #include <colorspace_fragment>
  }`;
const PAPER = { side: 512, strokes: 14000 };

/** Tüylerin üstündeki fırça lekeleri. */
function paperOf(ctx: GameContext): T.CanvasTexture {
  const canvas = document.createElement('canvas'), { side, strokes } = PAPER;
  canvas.width = canvas.height = side;
  const g = canvas.getContext('2d')!, rng = ctx.rng.fork('pigment');
  g.fillStyle = '#808080';
  g.fillRect(0, 0, side, side);
  for (let i = 0; i < strokes; i++) {
    const x = rng.range(0, side), y = rng.range(0, side), r = rng.range(1, 23);
    g.fillStyle = i % 2 ? '#fff3' : '#19122331';
    g.beginPath();
    g.ellipse(x, y, r, 0.21 * r, rng.range(-0.96, 0.19), 0, Math.PI * 2);
    g.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  return map;
}

const CUT = .44, ANISOTROPY = 4;
const FOLD_START = .76, FOLD_END = 1.79;

export async function loadFeathered(ctx: GameContext, url: string) {
  const asset = await ctx.loadModel(url), root = new T.Group();
  const mesh = asset.getObjectByProperty('isSkinnedMesh', true) as T.SkinnedMesh;
  root.add(asset);
  const skeleton = skeletonOf(root, mesh.skeleton.bones);
  const source = mesh.material as T.MeshStandardMaterial;
  const map = source.map;
  if (map) map.anisotropy = ANISOTROPY;
  const fold = mesh.geometry.hasAttribute('_fold');
  const tuck = new T.Vector2();
  const defines = { ...(map && { PLUMAGE: 1 }), ...(fold && { FOLD: 1 }) };
  const alphaTest = map ? source.alphaTest || CUT : 0;
  const uniforms = { paper: { value: paperOf(ctx) }, clock: { value: 0 }, power: { value: 0 }, wind: { value: 0 }, detail: { value: 1 }, scorch: { value: 0 }, flush: { value: 0 }, worn: { value: 0 } };
  const shared = { ...uniforms, map: { value: map }, alphaTest: { value: alphaTest }, tuck: { value: tuck }, trunk: { value: skeleton.index('govde') } };
  const body = new T.ShaderMaterial({
    vertexColors: true, side: T.DoubleSide, defines, alphaTest, alphaToCoverage: !!map,
    vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...paintUniforms, ...shared },
  });
  const cast = new T.ShaderMaterial({
    side: T.DoubleSide, defines, alphaTest, uniforms: shared,
    vertexShader: `${DEFORM}\nvoid main() { gl_Position = projectionMatrix * viewMatrix * posed(position); }`,
    fragmentShader: `${CUTOUT}\nvoid main() { gl_FragColor = sampleInk(); }`,
  });
  mesh.material = body;
  mesh.customDepthMaterial = cast;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  return {
    root, uniforms, ...skeleton,
    settle() {
      skeleton.settle();
      if (fold) tuck.set(
        T.MathUtils.smoothstep(skeleton.bone('dirsek_p').rotation.y, FOLD_START, FOLD_END),
        T.MathUtils.smoothstep(-skeleton.bone('dirsek_n').rotation.y, FOLD_START, FOLD_END),
      );
    },
    dispose() {
      root.removeFromParent();
      mesh.geometry.dispose();
      mesh.skeleton.dispose();
      map?.dispose();
      source.dispose();
      body.dispose();
      cast.dispose();
      uniforms.paper.value.dispose();
    },
  };
}
