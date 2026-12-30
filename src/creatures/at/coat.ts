/** Atın boyası: üç doku tek ağda. `nature` ve `magic` 0..1 paylarıdır; geçiş boyanmış sıraya göre yayılır. */
import * as T from 'three';
import { FOG, LIGHT, NOISE, SHADOW } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

/** _aux: x doğa sırası (kılda büyü sırası da odur, ışık izinde evre), y savrulma payı, z tür (0 deri, .33 göz, .66 kıl, 1 ışık izi), w koyuluk. */
const DEFORM = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>
  attribute vec4 _aux;
  #ifdef GROW
    attribute vec3 _grow;
    uniform float grown;
  #endif
  uniform float clock, breeze, drift;
  varying vec4 aux; varying vec2 inkUv; varying float life;
  vec4 posed() {
    aux = _aux; inkUv = uv; life = 0.;
    vec3 transformed = position;
    #ifdef GROW
      transformed += _grow * grown;
    #endif
    #ifdef STREAK
      life = fract(clock * .42 + _aux.x);
      transformed.z += drift * (life * .75 + _aux.y * .35);
      transformed.y += .12 * life + .05 * sin(clock * 2.1 + _aux.x * 20. + _aux.y * 3.) * _aux.y;
    #else
      float sway = _aux.y * breeze;
      transformed.x += sway * .045 * sin(clock * 1.9 + position.y * 5. + position.z * 3.);
      transformed.z += sway * (.02 + .035 * sin(clock * 1.5 + position.y * 4. + position.x * 6.));
    #endif
    #include <skinbase_vertex>
    #include <skinning_vertex>
    return modelMatrix * vec4(transformed, 1.);
  }`;
const VERTEX = /* glsl */ `${DEFORM}
  varying vec3 n, at, local;
  void main() {
    vec4 p = posed();
    vec3 objectNormal = normal;
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    n = mat3(modelMatrix) * objectNormal;
    at = p.xyz; local = position;
    gl_Position = projectionMatrix * viewMatrix * p;
  }`;
const INK = /* glsl */ `
  uniform sampler2D plain, wild, holy, spread;
  uniform float nature, magic, whole, cut;
  varying vec4 aux; varying vec2 inkUv; varying float life;
  float natureShare() { return smoothstep(0., aux.z > .5 ? .42 : .16, nature - aux.x); }
  float magicShare(float order) { float w = aux.z > .5 ? .2 : .09; return smoothstep(-w, w, magic * 1.4 - .2 - order); }

  float cutout(float a) {
    #ifdef ALPHA_TO_COVERAGE
      float w = clamp(fwidth(a), .02, .4);
      return smoothstep(cut - w, cut + w, a);
    #else
      return step(cut, a);
    #endif
  }`;
const FRAGMENT = /* glsl */ `${INK}
  uniform float stars, clock, drift;
  varying vec3 n, at, local;
  ${NOISE}${LIGHT}${SHADOW}${FOG}
  const vec3 GOLD = vec3(1., .53, .07), LILAC = vec3(.36, .20, .72), BAY = vec3(.82, .9, .82);
  // Dokunun kızılı kestane doruya iner; yeşil örtü, maden ve altın filizler olduğu gibi kalır.
  vec4 bay(vec4 c, float keep) {
    float red = smoothstep(.0, .13, c.r - 1.7 * max(c.g, c.b));
    return vec4(mix(c.rgb, mix(vec3(luma(c.rgb)), c.rgb, keep) * BAY, red), c.a);
  }
  // Boyanma sırası: baştan kuyruğa uzun fırça hamleleri; kılların kimi önde, kimi geride kalır.
  float stroke(vec3 p) { float lane = p.y * 15. + p.x * 8.; return .66 * clamp((p.z + 1.5) / 2.9, 0., 1.) + .24 * vnoise(vec2(lane, p.z * 1.4)) + .1 * vnoise(vec2(lane * 3.7, p.z * 3.)); }
  void main() {
    vec4 mask = texture2D(spread, inkUv), base = bay(texture2D(plain, inkUv), .58);
    float wildness = natureShare(), order = (aux.z > .5 ? aux.x : mask.r) + .05 * (vnoise(local.zy * 38. + local.x * 11.) - .5), white = magicShare(order);
    vec4 ink = mix(base, bay(texture2D(wild, inkUv), .7), wildness);
    ink = mix(ink, texture2D(holy, inkUv), white);
    #ifdef STREAK
      float show = smoothstep(0., .18, life) * (1. - smoothstep(.45, 1., life)) * smoothstep(.96, 1., magic) * whole * mix(.16, 1., clamp(drift - 1., 0., 1.));
      gl_FragColor = vec4(paintFog(ink.rgb * vec3(1.05, .86, .8), at), ink.a * show * .8 * (1. - .55 * aux.y));
      if (gl_FragColor.a < .01) discard;
      #include <colorspace_fragment>
      return;
    #endif
    ink.a = cutout(ink.a);
    if (ink.a <= .01) discard;
    float seam = 0.;
    if (whole < 1.) {
      float gap = whole * 1.02 - stroke(local);
      if (gap < 0.) discard;
      ink.a *= smoothstep(0., .012, gap); seam = smoothstep(.09, 0., gap);
    }
    bool eye = aux.z > .2 && aux.z < .45, strand = aux.z > .5;
    vec3 paint = ink.rgb * mix(1., aux.w, .8);
    // Suluboya kenarı: beyaz ilerlerken önünde mor bir su izi birikir.
    float wash = white * (1. - white) * 4.;
    paint = mix(paint, mix(paint, LILAC, .62), wash * .8);
    vec3 N = normalize(n), V = cameraPosition - at;
    float far = length(V);
    V /= far;
    if (dot(N, V) < 0.) N = -N;
    float fleck = vnoise(local.zy * vec2(26., 60.) + local.x * 19.) - .5;
    paint *= 1. + fleck * .07;
    float facing = dot(N, uSunDir), sun = facing + .16 * fleck, shade = sunShadow(at, N, far, vec2(0.), hash12(gl_FragCoord.xy) * 6.283);
    // Kıl ışığı geçirir: arkası da aydınlanır.
    if (strand) { shade = mix(1., shade, .55); sun = max(sun, .25 - .5 * facing); }
    float tone = .72 * smoothstep(-.45, .75, sun) + .28 * smoothstep(-.08, .22, sun), lit = tone * mix(.1, 1., shade);
    // Beyaz, gün batımının rengini yarı yarıya alır; pembeye boyanmaz.
    vec3 sunTone = mix(uSunColor, vec3(luma(uSunColor)) * vec3(1.06, 1., .93), .55 * white), amb = mix(uAmbientGround, uAmbientSky, N.y * .5 + .5);
    // Doru renk ısısını gölgede de korur; beyaz gölgeyi mor toplar.
    vec3 c = paint * mix(vec3(luma(amb)), amb, mix(.2, .06, white)) * mix(vec3(1.75, 2., 1.3), vec3(1.36, 1.27, 1.29), white);
    c = mix(c, paintShade(paint, N, 1.), mix(.1, .02, white));
    c += paint * mix(vec3(.97, 1.2, 1.02), vec3(1., 1.02, 1.1), white) * sunTone * lit * mix(.185, .24, white);
    // Resmin kendi ışığı: gölgede de boyanmış renk seçilir.
    c += paint * mix(vec3(1.05, .98, 1.), vec3(1.06, 1.01, .97), white) * (luma(uAmbientSky) * .34 + luma(uSunColor) * .035);
    float rim = pow(1. - clamp(dot(N, V), 0., 1.), 3.);
    c += (paint * .7 + .1) * sunTone * rim * max(.06, facing + .3) * mix(.3, 1., shade) * mix(.26, .16, white);
    if (eye) c = mix(c, paint * (.55 + luma(uAmbientSky)) + smoothstep(.75, .95, luma(ink.rgb)) * .5, .6);
    c += flashLight(paint, N, at);
    c *= 1. - uWet * .22;
    float line = mask.g * smoothstep(0., .045, stars * 1.05 - mask.b) * step(aux.z, .2);
    if (line > .003) {
      float head = smoothstep(.1, 0., abs(stars * 1.05 - mask.b)) * step(stars, .999);
      float pulse = .88 + .12 * sin(clock * 1.7 + mask.b * 24.);
      c = mix(c, GOLD * (.62 + .3 * luma(uAmbientSky)), min(1., line * 1.7));
      c += (GOLD * line * .35 + vec3(1., .86, .5) * pow(line, 4.) * 1.3) * pulse * (1. + 2.5 * head);
    }
    // Taze boya: hamlenin ucu ıslak ve ılıktır.
    c = mix(c, (ink.rgb * .5 + vec3(.5, .3, .13)) * (.3 + luma(uAmbientSky) + luma(uSunColor) * .16), seam * .8);
    gl_FragColor = vec4(paintFog(c, at), ink.a);
    #include <colorspace_fragment>
  }`;
const SHADOW_FRAGMENT = /* glsl */ `${INK}
  varying vec3 local;
  void main() { if (texture2D(plain, inkUv).a < cut || whole < .5) discard; gl_FragColor = vec4(1.); }`;

const CUT = 0.42, ANISOTROPY = 8;
export type Coat = ReturnType<typeof makeCoat>;

export function makeCoat(source: T.MeshStandardMaterial) {
  const maps = { plain: source.map!, wild: source.emissiveMap!, holy: source.aoMap!, spread: source.normalMap! };
  for (const [name, map] of Object.entries(maps)) {
    map.colorSpace = name === 'spread' ? T.NoColorSpace : T.SRGBColorSpace;
    map.anisotropy = ANISOTROPY; map.needsUpdate = true;
  }
  const knobs = { nature: { value: 0 }, magic: { value: 0 }, stars: { value: 0 }, grown: { value: 0 }, whole: { value: 1 }, clock: { value: 0 }, breeze: { value: 0.6 }, drift: { value: 1 } };
  const shared = { ...knobs, plain: { value: maps.plain }, wild: { value: maps.wild }, holy: { value: maps.holy }, spread: { value: maps.spread }, cut: { value: CUT } };
  const made: T.Material[] = [];
  const material = (o: T.ShaderMaterialParameters): T.ShaderMaterial => {
    const m = new T.ShaderMaterial({ side: T.DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...paintUniforms, ...shared }, ...o });
    made.push(m);
    return m;
  };
  const solid = { alphaTest: CUT, alphaToCoverage: true };
  const cast = (defines: Record<string, number>) => material({ defines, vertexShader: `${DEFORM}\nvarying vec3 local;\nvoid main() { local = position; gl_Position = projectionMatrix * viewMatrix * posed(); }`, fragmentShader: SHADOW_FRAGMENT, uniforms: shared });
  return {
    knobs,
    body: material(solid), growing: material({ ...solid, defines: { GROW: 1 } }), castBody: cast({}), castGrowing: cast({ GROW: 1 }),
    streak: material({ defines: { STREAK: 1 }, transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
    dispose() { for (const m of made) m.dispose(); for (const m of Object.values(maps)) m.dispose(); source.dispose(); },
  };
}
