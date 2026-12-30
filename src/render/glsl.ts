/** Paylaşılan GLSL parçaları: gürültü, rüzgâr, fırça, gölge, sis ve boyalı ışık. */
import { CASCADES, LATTICE_SIZE } from './uniforms';

export const NOISE = /* glsl */`
const float LATTICE = ${LATTICE_SIZE.toFixed(1)};
float hash12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
uniform highp sampler2D uLattice;
/** Değer gürültüsü: düğümler dokuda durur, dört komşuyu ekran kartının süzgeci tek okumada karıştırır. */
float vnoise(vec2 p){ vec2 i = floor(p), f = p - i; return textureLod(uLattice, (i + f * f * (3. - 2. * f) + .5) / LATTICE, 0.).r; }
/** Uzaklıkla biten her ayrıntı (ot, fırça boyu, kabartı) bu çarpanla uzaklaşır: sınır kameranın çevresinde çember çizmez, dünyada öbek öbek durur. 1..FAR_DRIFT */
const float FAR_DRIFT = 1.6;
float farDrift(float broad){ return mix(1., FAR_DRIFT, smoothstep(.15, .85, broad)); }
float farDrift(vec2 p){ return farDrift(vnoise(p * .1 + 2.)); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3; a *= .5; } return s / .9375; }
`;

/** Rüzgâr bandı: hem başağın yatışını hem uzaktan görülen parlaklığı sürer, bu yüzden tek yerde durur. */
export const WIND = /* glsl */`
uniform float uTime; uniform vec4 uWind;
float gust(vec2 xz){
  vec2 d = uWind.xy, along = vec2(dot(xz, d), dot(xz, vec2(-d.y, d.x)));
  along.x -= uWind.w;
  float bend = vnoise(along * .021) * 9.;
  float front = vnoise(vec2((along.x + bend) * .062, along.y * .017));
  float ripple = vnoise(vec2((along.x + bend) * .21, along.y * .07) + 40.);
  return smoothstep(.34, .8, front * .74 + ripple * .26);
}
`;

/** Darbe boyu ekranda sabit kalır, yeri dünyada sabittir: uzaklığa göre iki oktav arasında geçilir.
 *  Dönen: x kıl yüksekliği, y darbe tonu, z kabartı eğimi; hepsi -0.5..0.5 */
export const BRUSH = /* glsl */`
uniform sampler2D uBrush;
const float BRUSH_NEAR = 5.; const float BRUSH_TILE = 2.6;
/** Pikselin yüzeyde örttüğü boy, log2. Süzgeç kademesi elle verilir: dalın içindeki okuma ancak böyle gerçekten atlanır. Yatık bakışta en çok BRUSH_SHARP kademe keskin tutulur. */
const float BRUSH_SHARP = .8;
float brushFine = 0.;
void brushSpan(vec3 p){
  vec3 gx = dFdx(p), gy = dFdy(p), across = cross(gx, gy); float wide = max(dot(gx, gx), dot(gy, gy)) + 1e-12;
  brushFine = .5 * log2(wide) - min(BRUSH_SHARP, .5 * log2(wide / (length(across) + 1e-12)));
}
/** f: büyük darbeye geçiş payı; bant dışında tek okuma yeter. brushSpan'den sonra çağrılır. */
vec3 brushPlane(vec2 uv, float level, float f){
  float s = 1. / (BRUSH_TILE * exp2(level)), fine = brushFine + log2(float(textureSize(uBrush, 0).x) * s); uv *= s;
  vec3 b = vec3(0);
  if (f < 1.) b = textureLod(uBrush, uv, fine).rgb * (1. - f);
  if (f > 0.) b += textureLod(uBrush, uv * .5 + .37, fine - 1.).rgb * f;
  return b - .5;
}
/** İki darbe boyu arasındaki sınır dünyada öbek öbek kayar; yoksa kameranın çevresinde halka görünür. */
float brushDrift = 0.;
float brushLod(float dist){ return max(0., log2(max(dist, .01) / BRUSH_NEAR) + brushDrift); }
vec3 brushAt(vec3 p, vec3 n, float dist, float scale){
  float lod = brushLod(dist), level = floor(lod), f = smoothstep(.12, .88, lod - level);
  p /= scale; brushSpan(p);
  vec3 w = pow(abs(n), vec3(5.)); w /= w.x + w.y + w.z;
  vec3 b = vec3(0);
  // Yerde darbe çapraz gider; dünya eksenine paralel iz su gibi görünür.
  if (w.y > .06) b += w.y * brushPlane(mat2(.42, .91, -.91, .42) * p.xz, level, f);
  #ifdef GRAIN_ALONG
    p = p.yxz; vec2 sx = p.xz, sz = p.xy;
  #else
    vec2 sx = p.zy, sz = p.xy;
  #endif
  if (w.x > .06) b += w.x * brushPlane(sx + .31, level, f);
  if (w.z > .06) b += w.z * brushPlane(sz + .67, level, f);
  return b;
}
`;

export const SHADOW = /* glsl */`
uniform highp sampler2DShadow uCsm[${CASCADES}]; uniform mat4 uCsmMatrix[${CASCADES}]; uniform vec3 uCsmFar; uniform vec3 uCsmTexel; uniform vec3 uCsmUv;
uniform sampler2D uLandShade; uniform vec3 uLandShadeAt, uCloudShade;
/** Sürüklenen bulutların yere düşen gölgesi. */
float cloudShade(vec3 p){
  if (uCloudShade.z <= 0.) return 1.;
  vec2 q = (p.xz + uSunDir.xz / max(uSunDir.y, .3) * (420. - p.y) - uCloudShade.xy) / 310.;
  return 1. - uCloudShade.z * smoothstep(.5, .7, vnoise(q) * .66 + vnoise(q * 2.9 + 7.) * .34);
}
/** Dağların, kayalıkların ve bulutların gölgesi; her uzaklıkta geçerlidir. */
float landShade(vec3 p){
  if (uLandShadeAt.z == 0.) return 1.;
  vec2 uv = (p.xz - uLandShadeAt.xy) * uLandShadeAt.z, e = step(vec2(.002), uv) * step(uv, vec2(.998)), s = textureLod(uLandShade, uv, 0.).rg;
  float soft = 1.4 + s.g * .035;
  return mix(1., smoothstep(-soft, soft, p.y - s.r), e.x * e.y) * cloudShade(p);
}
float csmTap(int i, vec3 p, vec2 o){
  vec3 c = (uCsmMatrix[i] * vec4(p, 1.)).xyz; c.xy += o;
  if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1. || c.z > 1.) return 1.;
  return i == 0 ? texture(uCsm[0], c) : i == 1 ? texture(uCsm[1], c) : texture(uCsm[2], c);
}
float csmFive(highp sampler2DShadow map, vec3 c, mat2 m){
  return .2 * (texture(map, c) + texture(map, vec3(c.xy + m * vec2(.9, .1), c.z)) + texture(map, vec3(c.xy + m * vec2(-.2, .8), c.z)) + texture(map, vec3(c.xy + m * vec2(-.7, -.4), c.z)) + texture(map, vec3(c.xy + m * vec2(.4, -.75), c.z)));
}
/** Yumuşak gölge: 5 örnek; soft yarıçapı metre. Kademe bir kez seçilir, her örnekte değil. */
float csmSoft(int i, vec3 p, float turn, float soft){
  vec3 at = (uCsmMatrix[i] * vec4(p, 1.)).xyz; if (at.z > 1. || at.xy != clamp(at.xy, 0., 1.)) return 1.;
  float c = cos(turn), s = sin(turn); mat2 m = mat2(c, s, -s, c) * (max(soft, uCsmTexel[i] * 1.2) * uCsmUv[i]);
  return i == 0 ? csmFive(uCsm[0], at, m) : i == 1 ? csmFive(uCsm[1], at, m) : csmFive(uCsm[2], at, m);
}
float sunShadow(vec3 p, vec3 n, float dist, vec2 warp, float turn){
  float land = landShade(p + n * 3.);
  if (dist > uCsmFar.z || land < .02) return land;
  // Kademe sınırı da öbeklenir: gölgenin keskinliği bir çember boyunca değişmez.
  float hop = dist * (1.15 + .15 * sin(p.x * .83) * sin(p.z * .71)); int i = hop < uCsmFar.x ? 0 : hop < uCsmFar.y ? 1 : 2;
  float soft = .05 + dist * .0012; vec3 q = p + n * (uCsmTexel[i] * 1.8 + soft * .5); q.xz += warp;
  float s = csmSoft(i, q, turn, soft);
  float edge = i == 0 ? uCsmFar.x : i == 1 ? uCsmFar.y : uCsmFar.z, k = smoothstep(edge * .7, edge, hop);
  if (k > 0.) s = mix(s, i == 2 ? 1. : csmTap(i + 1, p + n * uCsmTexel[i + 1] * 1.8, vec2(0)), k);
  return min(s, land);
}
/** Köşe başına tek örnek: ot ve başak için. */
float sunShadowVertex(vec3 p, float dist){
  float land = landShade(p + vec3(0, 1.5, 0));
  if (dist > uCsmFar.z) return land;
  float hop = dist * (1.15 + .15 * sin(p.x * .83) * sin(p.z * .71)); int i = hop < uCsmFar.x ? 0 : hop < uCsmFar.y ? 1 : 2;
  return min(land, mix(csmTap(i, p + uSunDir * uCsmTexel[i] * 2., vec2(0)), 1., smoothstep(uCsmFar.z * .7, uCsmFar.z, hop)));
}
`;

/** Göğün düz rengi: kubbe, sudaki yansıma ve uzakta eriyen dağ aynı işlevi okur, bu yüzden ufukta çizgi kalmaz. */
export const SKY_TONE = /* glsl */`
uniform vec3 uSkyTop, uSkyMid, uSkyEdge, uSkyGlow, uSunDisc;
/** e: darbeyle oynatılmış yükseliş */
vec3 skyTone(vec3 d, float e){
  float sunSide = dot(normalize(d.xz + 1e-4), normalize(uSunDisc.xz + 1e-4));
  vec3 c = mix(uSkyEdge, uSkyMid, smoothstep(-.02, .3, e));
  c = mix(c, uSkyTop, smoothstep(.2, .85, e));
  c = mix(c, uSkyGlow, exp(-max(e, 0.) * 5.) * smoothstep(.1, 1., sunSide) * .7);
  float near = max(0., dot(d, uSunDisc));
  return c + uSkyGlow * (pow(near, 8.) * .07 + pow(near, 60.) * .28 + pow(near, 500.) * .7);
}
`;

export const FOG = /* glsl */`
uniform vec3 uFogColor; uniform vec3 uFogSun; uniform vec4 uFogShape; uniform vec3 uFogFar; uniform vec4 uCloudSea; uniform float uCloudTop;
${SKY_TONE}
/** Bulut kütlesinin rengi; lit 0 gölgede, 1 güneşte. */
vec3 cloudTone(vec3 sky, vec3 sun, float lit){ return mix(sky * vec3(1.02, .98, 1.06), vec3(1., .94, .85) * (sun * .3 + sky * .5), lit); }
/** Mesafe ve yükseklik sisi; güneşe bakarken ısınır. */
vec3 paintFog(vec3 color, vec3 world){
  vec3 ray = world - cameraPosition; float d = length(ray); vec3 v = ray / max(d, .001);
  float fall = uFogShape.y, base = exp(-max(0., cameraPosition.y - uFogShape.z) * fall), dy = ray.y * fall;
  float h = base * (abs(dy) > 1e-3 ? (1. - exp(-dy)) / dy : 1.);
  float amount = (1. - exp(-d * uFogShape.x * (.35 + 1.5 * clamp(h, 0., 2.)))) * uFogShape.w;
  float toSun = pow(max(0., dot(v, uSunDisc)), 5.);
  color = mix(color, mix(uFogColor, uFogSun, toSun * .7), amount * (1. - toSun * .18));
  // Bulut denizine giren her şey yüzeye varmadan erir.
  if (world.y < uCloudTop + 20.) {
    float lump = sin(world.x * .061 + sin(world.z * .047) * 2.) * 5.;
    color = mix(color, uFogColor * 1.12, smoothstep(1.12, .85, length((world.xz - uCloudSea.xy) / uCloudSea.zw)) * smoothstep(uCloudTop + 16., uCloudTop - 4., world.y + lump) * .96);
  }
  if (d > uFogFar.x) { vec3 far = normalize(vec3(v.x, max(v.y, 0.), v.z)); color = mix(color, mix(skyTone(far, far.y), uFogColor * 1.6, uFogFar.z * .85), smoothstep(uFogFar.x, uFogFar.y, d)); }
  return color;
}
`;

export const LIGHT = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunColor; uniform vec3 uAmbientSky; uniform vec3 uAmbientGround; uniform vec3 uShadowTint;
uniform vec4 uFlash; uniform vec2 uFlashAt; uniform float uWet;
float luma(vec3 c){ return dot(c, vec3(.2126, .7152, .0722)); }
/** Işığı üç kırık tona ayırır; eşikler fırça izine göre oynar. x -1..1 */
float paintRamp(float x, float brush){
  x += brush;
  return smoothstep(-.12, .1, x) * .5 + smoothstep(.26, .44, x) * .32 + smoothstep(.68, .84, x) * .18;
}
/** Laciverte dönen gölge rengi: siyahlaşmaz, doygunluğu korur. */
vec3 paintShade(vec3 albedo, vec3 n, float ao){
  vec3 amb = mix(uAmbientGround, uAmbientSky, n.y * .5 + .5);
  vec3 tint = uShadowTint * (.5 + luma(albedo) * 2.2) * luma(uAmbientSky) * 2.;
  return mix(albedo * amb, tint, .3) * mix(.42, 1., ao);
}
/** lit: rampa x gölge (0..1). through: ışığın arkadan geçmesi. */
vec3 paintLight(vec3 albedo, vec3 n, vec3 v, float lit, float ao, float rim, float through){
  vec3 c = paintShade(albedo, n, ao);
  vec3 warm = pow(max(albedo, vec3(0)), vec3(.95, 1.01, 1.08));
  c += warm * uSunColor * lit * mix(.7, 1., ao) * .34;
  float edge = lit * (1. - lit) * 4.;
  c *= 1. + edge * vec3(.1, -.01, -.06);
  c += albedo * uSunColor * vec3(1.05, .95, .5) * through * .2;
  float back = pow(1. - clamp(dot(n, v), 0., 1.), 3.) * smoothstep(-.35, .65, dot(-v, uSunDir) + .3 * n.y);
  c += (albedo * .7 + .12) * uSunColor * back * rim * (.25 + .75 * lit) * .5;
  return c;
}
vec3 flashLight(vec3 albedo, vec3 n, vec3 world){
  if (uFlash.a <= 0.) return vec3(0);
  vec3 d = normalize(vec3(uFlashAt.x, 160., uFlashAt.y) - world);
  return albedo * uFlash.rgb * uFlash.a * (.6 + 1.6 * max(0., dot(n, d)));
}
`;

/** Kor damarı: gürültünün orta çizgisini izleyen çatlak. x çatlağın içi, y çevresine yayılan ışık. */
export const EMBER = /* glsl */`
uniform float uGlow;
uniform int uVeinRadius;
vec2 emberVein(vec2 p, vec2 wobble, float dist){
  float alive = smoothstep(.5, .85, vnoise(p * vec2(.13, .24) + 17.) * .7 + vnoise(p * .6 + 3.) * .4) * smoothstep(230., 90., dist) * (.7 + .3 * sin(uTime * .8 + vnoise(p * .5) * 14.));
  if (alive <= 0.) return vec2(0);
  // Çatlak ağı: en yakın iki hücreye uzaklık farkı. Uzakta söner, çizgiye dönüşmez.
  vec2 q = p * 1.5 + wobble + (vec2(vnoise(p * 3.), vnoise(p * 3. + 5.)) - .5) * .7, cell = floor(q); float a = 9., b = 9.;
  for (int j = -uVeinRadius; j <= uVeinRadius; j++) for (int i = -1; i <= 1; i++) { vec2 c = cell + vec2(i, j), d = c + .1 + hash22(c) * .8 - q; float l = dot(d, d); b = l < a ? a : min(b, l); a = min(a, l); }
  float n = sqrt(b) - sqrt(a), thin = (.035 + dist * .0016) * smoothstep(0., .55, alive);
  float core = 1. - smoothstep(0., thin, n);
  return vec2(core, exp(-n * 9.) * .3) * alive;
}
vec3 emberLight(vec2 vein){ return (mix(vec3(.7, .05, .01), vec3(2.6, .85, .16), vein.x) * vein.x + vec3(.5, .09, .02) * vein.y) * (.35 + uGlow); }
`;
