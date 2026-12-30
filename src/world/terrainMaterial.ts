/** Boyalı arazi: toprak yol, taş döşeme, çayır, buğday tabanı, kaya, kum, kar, kül, yosun. Uzakta bitkinin kendisi gibi görünür. */
import { GLSL3, RawShaderMaterial, type IUniform, ShaderMaterial, Vector3 } from 'three';
import { BRUSH, EMBER, FOG, LIGHT, NOISE, SHADOW, WIND } from '../render/glsl';
import { paintUniforms } from '../render/uniforms';
import { LAMP_GLSL, lampUniforms } from './ebb/lamp';
import { SEABED_GLSL } from './ebb/sand';
import { ebbUniforms } from './ebb/tide';
import { CLIFF_GLSL, cliffUniforms } from './terrain/cliff';
import { GROUND_GLSL, groundUniforms } from './terrain/ground';
import { SURFACE_GLSL } from './terrain/light';
import { ROAD_GLSL } from './terrain/roads';
import { SOIL_GLSL } from './terrain/soil';
import type { LandTextures } from './vegetation/land';
import { TONES } from './vegetation/tones';

export interface TerrainMaterialOptions {
  land: LandTextures;
  /** Bitki bu uzaklıkta biter; zemin oradan önce bitki rengini almış olur. */ plantRange?: number;
  /** Kar çizgisi, metre. */ snowLine?: number;
  /** Kendi köşe işini yapan arazi için: `vWorld` ve `vN` doldurmalı. */ vertex?: { shader: string; uniforms: Record<string, IUniform> };
  /** land: yükseklik ve yol dokusu olan gerçek arazi, outer: harita dışındaki dağlar, crag: ayrı kaya kütlesi. */ kind?: 'land' | 'outer' | 'crag'; defines?: Record<string, number>;
}

const VERTEX = /* glsl */`
varying vec3 vWorld; varying vec3 vN;
void main(){
  vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAGMENT = /* glsl */`
varying vec3 vWorld; varying vec3 vN;
uniform sampler2D uLandA, uLandB, uLand; uniform vec3 uLandAt; uniform vec2 uShape;
${NOISE}${WIND}${BRUSH}${LIGHT}${SHADOW}${FOG}${TONES}${EMBER}${CLIFF_GLSL}${GROUND_GLSL}${SOIL_GLSL}
#ifdef WORLD_MAP
uniform int uTerrain;
${SURFACE_GLSL}${ROAD_GLSL}
#define LAND (uTerrain == 0)
#define OUTER (uTerrain == 1)
#define CRAG (uTerrain == 2)
${SEABED_GLSL}${LAMP_GLSL}
#else
#define LAND false
#define CRAG false
#ifndef OUTER
#define OUTER false
#endif
#endif
const float TURNS = 8.;
/** Bundan ince katman görünmez. */
const float TRACE = .003, FAINT = .04;
/** Karo boyları, metre. */
const float GREEN_SIZE = 2.7, ASH_SIZE = 5., SAND_SIZE = 3.4, SNOW_SIZE = 6.;
/** Zemin kabartısının bittiği uzaklık (m) ve ışığa etkisi. */
const float RELIEF_END = 17., RELIEF_GAIN = 1.5, RELIEF_LEAST = .05;
/** Papatyanın bittiği uzaklık, metre. */
const float DAISY_END = 34.;
/** Yamaçtan aşağı akan darbe. İnişin yönü sekize bölünür, komşu iki yön karışır; doku bu yüzden gerilmez. */
vec3 fallPlane(vec3 p, float k, float level, float f){
  float a = k * 6.2831853 / TURNS; vec2 d = vec2(cos(a), sin(a));
  return brushPlane(vec2(dot(p.xz, d) - p.y, dot(p.xz, vec2(-d.y, d.x))) + k * .37, level, f);
}
/** Düz yerde brushAt'in tek düzlemi, yamaçta inişi izleyen darbe. */
vec3 brushGround(vec3 p, vec3 n, float dist, float scale){
  float steep = smoothstep(.95, .84, n.y), lod = brushLod(dist), level = floor(lod), f = smoothstep(.12, .88, lod - level); vec3 b = vec3(0);
  p /= scale; brushSpan(p);
  if (steep < 1.) b = brushPlane(mat2(.42, .91, -.91, .42) * p.xz, level, f) * (1. - steep);
  if (steep > 0.) {
    float a = atan(n.z, n.x) / 6.2831853 * TURNS, k = floor(a), near = smoothstep(.2, .8, a - k), odd = mod(k, 2.);
    vec3 q = p / 1.35;
    b += steep * mix(fallPlane(q, k + odd, level, f), fallPlane(q, k + 1. - odd, level, f), odd > .5 ? 1. - near : near);
  }
  return b;
}
/** Bitkinin marksAt'iyle aynı iz haritası; dişleyen gürültü (fine) dışarıdan gelir, iki kez okunmaz. */
vec4 marksOn(vec2 p){ vec2 uv = (p - uMarksAt.xy) * uMarksAt.z; return uMarksAt.z == 0. || uv != clamp(uv, 0., 1.) ? vec4(0) : textureLod(uMarks, uv, 0.); }
/** Tarla ekseni: pulluk izi ve ekin sırası bu yönde uzar. */
vec2 alongField(vec2 p){ return vec2(p.x * .913 + p.y * .408, p.y * .913 - p.x * .408); }
void main(){
  vec3 n = normalize(vN), toCam = cameraPosition - vWorld; float dist = length(toCam); vec3 v = toCam / dist; vec2 p = vWorld.xz, road = vec2(-6., 0.); float bend = 0., hollow = 1., verge = 0.;
  groundStart(p, uSunDir);
  #ifdef WORLD_MAP
  if (LAND) {
    vec4 form = surfaceAt(p); n = vec3(form.x, sqrt(max(.01, 1. - dot(form.xy, form.xy))), form.y); bend = clamp(form.z * 1.6, -1., 1.);
  }
  #endif
  // Uzaklığa bağlı her geçiş reach ile sürer. soft: doku ayrıntısının yerini ortalamasına bırakması, paint: dokunun yerini büyük fırçaya bırakması.
  float drift = farDrift(groundBroad), reach = dist * drift, soft = smoothstep(35., 150., reach), paint = smoothstep(4., 55., reach); brushDrift = (drift - 1.3) * 2.2;
  vec3 s = brushGround(vWorld, n, dist, 1.1);
  vec2 fine = vec2(vnoise(p * 1.1 + 4.), vnoise(p * 1.1 + 31.)), warp = (fine - .5) * .5 + s.xy * .35;
  vec2 uv = (p + warp * min(1., 14. / dist) - uLandAt.xy) * uLandAt.z;
  vec4 la = texture2D(uLandA, uv), lb = texture2D(uLandB, uv), lc = texture2D(uLand, uv);
  if (bool(OUTER)) {
    // Harita dışı: karışım haritası yok, örtü eğimden ve yükseklikten gelir.
    float height = vWorld.y + (vnoise(p * .006) - .5) * 150. + s.y * 60.;
    la = vec4(0, .1, max(smoothstep(.93, .76, n.y + s.x * .1), smoothstep(210., 330., height) * .7), smoothstep(7., 2., vWorld.y));
    lb = vec4(smoothstep(300., 400., height) * smoothstep(.6, .8, n.y), 0, smoothstep(.5, .75, vnoise(p * .013 + 7.)) * .7, 0); lc = vec4(0, .7, .5, 0);
  }
  #ifdef WORLD_MAP
  if (CRAG) {
    // Ayrı kaya: haritadaki örtü yerin örtüsüdür, kaya yalnız üst düzlüğünde otlanır.
    la = vec4(0, 0, smoothstep(.9, .7, n.y + s.y * .12), 0); lb = vec4(0, lb.g, .25, 0); lc = vec4(0, .7, .5, 0);
    hollow = mix(.45, 1., smoothstep(-1., 10., vWorld.y - max(surfaceAt(p).a, 0.)));
  }
  #endif
  float trod = lb.a;
  #ifdef WORLD_MAP
  if (LAND) {
    road = roadAt(p + warp * .6); float near = dist * .0016, edge = road.x + warp.x * 1.3 + s.y * .4;
    lb.a = smoothstep(-.3 - near * 2., .35 + near, edge) * smoothstep(.5, .7, n.y); hollow = clamp(lc.g * 1.42, 0., 1.); verge = smoothstep(-2.4, -.1, edge + s.y * 1.2) * (1. - lb.a);
  }
  #endif
  float ploughed = smoothstep(.55, .8, la.g) * smoothstep(.95, .985, n.y) * smoothstep(.3, .05, trod); lb.a = max(lb.a, verge * .42); la *= 1. - lb.a; lb.rgb *= 1. - lb.a;
  vec3 g = vec3(la.r, max(0., 1. - dot(la, vec4(1)) - dot(lb, vec4(1))), la.g + lb.a);
  vec4 tone = rockTone(p);
  float rock = max(la.b, smoothstep(.8, .62, n.y + s.y * .08)), snow = smoothstep(uShape.y, uShape.y + 60., vWorld.y + s.y * 70. + n.y * 40. - 40.) * smoothstep(.45, .72, n.y + s.x * .2);

  float total = g.r + g.g + g.b + .001;
  // Karışım fırça tonuna göre keskinleşir: kenar bulanık değil, darbeli. Her katman yalnız payı olduğu yerde hesaplanır.
  vec3 w = max(g.rgb / total + vec3(0, s.y * .3, -s.y * .3) * step(.02, g.b), 0.); w *= w; w /= w.x + w.y + w.z + 1e-4;
  // Toprağın içindeki belirsiz ot payı zaten görünmez; okunmaz.
  if (w.y < FAINT * w.z) { w.z += w.y; w.y = 0.; }
  float cover = smoothstep(7., 42., reach), rocky = smoothstep(.35, .65, rock + s.y * .3), stripe = 0., ledge = 0.;
  vec4 face = vec4(0); if (rocky > TRACE) { face = cliffAt(vWorld, n, dist) * rocky; ledge = smoothstep(.16, .5, face.y + s.y * .3); }
  vec2 q = alongField(p); if (max(w.x, w.z * ploughed) > TRACE) stripe = vnoise(q * vec2(.014, .34)) + vnoise(q * vec2(.04, 1.1)) * .5 - .75;
  // Kum, kül, yosun ve kar üst üste fırça darbesiyle örter; ince olduğu yerde altı görünür. open altta kalan boyanın payıdır.
  vec4 coat = smoothstep(vec4(.3), vec4(.62), vec4(la.a, lb.g, lb.b, lb.r) + s.y * vec4(.45, .5, .6, .4) * step(vec4(.02), vec4(la.a, lb.g, lb.b, lb.r)));
  snow = max(snow, coat.w * smoothstep(.55, .78, n.y + s.y * .2 + face.y * .3)) * (1. - tone.a);
  #ifdef WORLD_MAP
  if (LAND) {
    // Soğuk yamaçta kar, kayanın çıkıntılarına da tutunur.
    float cold = smoothstep(.04, .26, textureLod(uLandB, uv, 5.5).r); if (cold > 0.) snow = max(snow, cold * smoothstep(.5, .62, n.y * .55 + (vnoise(vec2(vWorld.y * .16, p.x * .02 + p.y * .02)) - .5) * .4 + face.y * .75 + bend * .4 + s.y * .4 + .2));
  }
  #endif
  float open = (1. - snow) * (1. - rocky * (1. - coat.w * .5)), relief = 0., ahead = 0., basin = -1.;
  // Yakında taş ve çakıl ışığı tutar: yükseklik güneşe doğru bir kez daha okunur.
  float tactile = smoothstep(RELIEF_END, RELIEF_END * .3, reach) * (1. - rocky);
  vec3 albedo = vec3(0);

  float patchy = max(trod, road.y) > 0. ? vnoise(p * .2 + 30.) : 0.;
  #ifdef WORLD_MAP
  if (LAND) {
    // Meydanda basılmayan köşeler yeşerir; ot, döşemenin seyrek yerindedir.
    float lawn = trod * (1. - road.y) * smoothstep(.5, .28, patchy + warp.x * .3) * (1. - tone.a) * .75; if (lawn > TRACE) { lawn *= smoothstep(.3, .8, grassDepth(p)); w.y += w.z * lawn; w.z *= 1. - lawn; }
  }
  #endif
  // Ot dokusu bir kez okunur: çayır, ekin dibi ve yosun aynı karoyu paylaşır. Toprak sınırında ot tutam tutam biter.
  vec4 green = vec4(1., 1., 1., .5); if (max(max(w.x, w.y) * open, coat.z) > TRACE) green = ground(coat.z > .4 ? FOREST : MEADOW, p, GREEN_SIZE, 2.4);
  vec3 meadow = w.y * open > TRACE ? meadowTone(p) * mix(vec3(1.), vec3(.84, 1.03, .92), trod) : vec3(0);
  float lush = w.y / (w.y + w.z + 1e-4); if (min(w.y, w.z) * open > TRACE) { float both = w.y + w.z; w.y = both * reveal(lush, green.a, soft); w.z = both - w.y; }

  #ifndef LITE
    groundRelief = tactile > RELIEF_LEAST;
  #endif
  if (max(w.z, w.y * step(.02, road.y)) * open > TRACE) {
    // Ot taşın arasından çıkar, üstüne taşmaz; gür yerde döşeme seyrelir.
    vec3 moss = textureLod(uGrassTint, (p - uTintAt.xy) * uTintAt.z, 0.).rgb;
    Earth e = earthAt(p, s, warp, fine.y, road.x, lb.a, road.y * (1. - lush * .8), patchy, trod, tone.rgb, moss, reach, soft); vec3 soil = mix(e.albedo, moss * .55, lush * (1. - e.slab) * .6);
    float bare = w.y * e.slab; w.y -= bare; w.z += bare; e.basin -= tone.a * 2.;
    relief += e.height * w.z; ahead += e.ahead * w.z; basin = e.basin - ploughed - snow * 2. + w.z - 1.;
    // Sürülü tarla: yakında karık, uzakta pulluğun yatırdığı geniş şeritler. Kimi tarla yeni ekilmiştir: karıkların sırtı yeşerir.
    if (ploughed > 0.) {
      float row = sin(q.y * 7.2 + (vnoise(q * vec2(.12, .5)) - .5) * 2.) * smoothstep(120., 25., reach);
      soil = mix(soil, mix(vec3(.16, .105, .07), vec3(.42, .32, .195), clamp(.5 + row * .32 + stripe * .9 + s.y * .7, 0., 1.)) * mix(1., e.height / .015, .35 * (1. - soft)), ploughed);
      soil = mix(soil, vec3(.2, .27, .07) * (1. + s.y), ploughed * smoothstep(.46, .54, vnoise(p * .011 + 5.)) * smoothstep(-.5, .5, row + stripe) * .7);
    }
    albedo += mix(soil, tone.rgb * .75, smoothstep(.93, .78, n.y) * .6) * w.z;
  }
  // Yakında bitkinin dibi: gölgeli ot ve saman. Uzakta bitkinin tepesi.
  if (max(w.x, w.y) * open > TRACE) {
    float wave = max(cover, w.x) > TRACE ? gust(p) : 0., band = wave * uWind.z * cover, blades = green.a * .03 * (w.x + w.y); relief += blades; ahead += blades;
    if (w.x > TRACE) {
      vec3 wheat = wheatTone(p) * mix(vec3(.3, .27, .32), vec3(.9, .82, .66), cover);
      float tuft = smoothstep(700., 120., dist) * cover; if (tuft > 0.) wheat *= 1. + (vnoise(p * vec2(.8, 1.1)) * .6 + vnoise(p * 2.3) * .4 - .5) * tuft * .75;
      wheat *= (1. + stripe * .34 * cover) * mix(green.rgb, vec3(1.), .3);
      wheat *= mix(vec3(.78, .74, .79), vec3(1.2, 1.18, 1.1), mix(.45, wave, min(1., uWind.z * 1.4) * cover)); albedo += mix(wheat, vec3(1., .74, .34), band * .2) * w.x;
    }
    if (w.y > TRACE) albedo += meadow * green.rgb * mix(mix(.82, .48, smoothstep(.4, 1., grassDepth(p)) * (1. - trod)), 1., cover) * (1. + band * .2) * w.y;
    #if defined(WORLD_MAP) && !defined(LITE)
      // Basılan yerin kıyısındaki kısa otta papatya biter.
      if (LAND && reach < DAISY_END && w.y * max(trod, verge) > .1) { vec4 daisy = daisyAt(p); albedo = mix(albedo, daisy.rgb * .8, daisy.a * smoothstep(DAISY_END, DAISY_END * .5, reach) * smoothstep(.5, .62, vnoise(p * .33 + 22.)) * w.y); }
    #endif
  }
  // Örtü üstte: kum, kaya, kül, yosun, kar. Rüzgârın dizdiği sırt dokudan, uzaktaki geniş dalga gürültüden gelir.
  vec4 drift4 = vec4(1., 1., 1., .5); float ridge = 0.;
  if (max(max(coat.x, coat.y), snow) > TRACE) {
    #ifndef LITE
      groundRelief = tactile > RELIEF_LEAST;
    #endif
    vec3 kind = snow > .02 ? vec3(SNOW, SNOW_SIZE, .35) : coat.y > coat.x ? vec3(ASH, ASH_SIZE, 2.4) : vec3(SAND, SAND_SIZE, .35); drift4 = ground(kind.x, p, kind.y, kind.z);
    vec2 along = vec2(dot(p, uWind.xy), dot(p, vec2(-uWind.y, uWind.x)));
    ridge = (vnoise(along * vec2(.32, .07)) - .5) * .7 + (vnoise(p * .19) - .5) * .5 + s.y * mix(.3, .8, paint) + (drift4.a - .5) * mix(.55, 1.15, snow);
    vec2 high = vec2(drift4.a, groundAhead) * mix(.05, .11, snow), lay = mix(vec2(relief, ahead), high, max(max(coat.x, coat.y), snow)); relief = lay.x; ahead = lay.y;
  }
  if (coat.x > 0.) albedo = mix(albedo, mix(vec3(.6, .45, .29), vec3(.92, .78, .57), clamp(.5 + ridge, 0., 1.)) * drift4.rgb * mix(1., .55, lc.r), coat.x);
  if (rocky * (1. - snow) > TRACE) {
    // Yüzler kabartmadan ton alır; geniş tabakalar sıcak toprak rengiyle soğuk leylak arasında gidip gelir.
    float strata = vnoise(p * .02);
    float bed = vnoise(vec2(vWorld.y * .07 + strata * 2.2, p.x * .006 - p.y * .008));
    vec3 stone = tone.rgb * mix(vec3(.46, .42, .68), vec3(1.64, 1.46, 1.2), clamp(.5 + face.w * 1.6 + s.y * .45 + bend * .4 + (bed - .5) * .5, 0., 1.));
    stone = mix(stone, stone * vec3(1.16, .92, .72), smoothstep(.45, .75, bed + face.w * .4) * .7);
    if (tone.a > TRACE) {
      // Yanardağ taşı kat kattır: pas kırmızısı akıntılar, aralarında soluk tüf.
      float layer = vnoise(vec2(vWorld.y * .07 + strata * 2.5, p.x * .008 + p.y * .011)) + s.y * .35;
      stone = mix(stone, vec3(.44, .2, .11) * (1. + s.y), smoothstep(.56, .74, layer) * tone.a * .75); stone = mix(stone, vec3(.42, .32, .25) * (1. + s.y), smoothstep(.36, .16, layer) * tone.a * .5);
    }
    // Raf toprak ve ot tutar; çorak bölgede ince kalır.
    stone = mix(stone, meadowTone(p + vWorld.y) * mix(.5, .95, s.y + .5), ledge * smoothstep(.2, .7, grassDepth(p)) * (1. - tone.a) * smoothstep(.42, .62, n.y + s.x * .15));
    albedo = mix(albedo, stone, rocky * (1. - coat.w * .5));
  }
  if (coat.y > 0.) albedo = mix(albedo, mix(vec3(.1, .074, .072), mix(vec3(.25, .185, .16), vec3(.5, .41, .33), smoothstep(.56, .8, vnoise(p * .11 + 4.) + s.y * .25)), clamp(.45 + ridge, 0., 1.)) * drift4.rgb, coat.y);
  if (coat.z > 0.) {
    vec3 mossy = meadowTone(p + 40.) * mix(vec3(.5, .62, .6), vec3(1.5, 1.4, .9), clamp(.45 + s.y * mix(.3, .8, paint) + (vnoise(p * .23) - .5) * .8, 0., 1.)) * green.rgb; float on = coat.z * smoothstep(.35, .7, n.y);
    albedo = mix(albedo, mossy, on); tactile *= 1. - on;
  }
  if (snow > 0.) albedo = mix(albedo, mix(vec3(.5, .61, .9), vec3(.93, .89, .92), clamp(.6 + ridge * .95, 0., 1.)) * mix(vec3(1.), drift4.rgb, .8), snow);
  w.xy *= 1. - max(max(coat.x, coat.y), max(coat.z, snow));

  float soaked = 0.;
  #ifdef WORLD_MAP
  Bed bed;
  if (LAND) {
    bed = seaBed(vWorld, s, reach, soft);
    if (bed.share > 0.) { albedo = mix(albedo, bed.albedo, bed.share); relief = mix(relief, bed.height, bed.share); ahead = mix(ahead, bed.ahead, bed.share); basin = mix(basin, bed.basin, bed.share); soaked = bed.wet * bed.share; w *= 1. - bed.share; tactile = max(tactile, bed.share * smoothstep(60., 14., reach)); }
  }
  #endif
  vec4 m = marksOn(p + s.xy * .4 + (fine - .5) * 2.2);
  albedo = mix(albedo, vec3(.03, .02, .024) * (1. + s.y), smoothstep(.12, .6, m.r + s.y * .3));
  if (m.b > 0.) albedo = mix(albedo, wheatTone(p) * vec3(.95, 1., 1.2) * .8, smoothstep(.2, .6, m.b + s.y * .2) * w.x * .8);
  albedo = mix(albedo, vec3(.62, .76, .95), smoothstep(.15, .7, m.g + s.y * .4) * .85);
  // Birikinti çukuru doldurur, taşın tepesi dışarıda kalır; kıyısı ıslak ve koyudur.
  float water = smoothstep(0., .1, basin - relief * 3.) * (1. - rocky), damp = smoothstep(-.55, .05, basin + s.y * .2), wet = max(max(max(m.a, uWet * .8), damp * .75), soaked); albedo *= mix(1., .52, wet);

  // Dokulu düz yerde darbe yakında dokuya bırakır; uzakta geri gelir, yer bu yüzden hiçbir uzaklıkta düz kalmaz.
  float calm = mix(mix(.32, 1., paint), 1., rocky), strokeGain = mix(mix(mix(mix(.36, .2, rocky), .22, lb.a), .5, cover * w.x), .16, snow) * calm, under = (w.x + w.y) * (1. - cover) * (1. - rock) * (1. - verge) * (1. - trod);
  albedo *= 1. + s.y * strokeGain + s.x * mix(.22, .1, lb.a) * calm;
  albedo = mix(albedo, albedo * vec3(1.12, .96, .84), clamp(s.y * 2., -.7, 1.) * calm);
  n = normalize(n + face.xyz * CLIFF_RELIEF * (1. - snow * .6)); vec3 flat_ = n;
  #ifndef LITE
    if (tactile > RELIEF_LEAST) { float slope = (ahead - relief) / GROUND_STEP * RELIEF_GAIN; slope /= 1. + abs(slope); n = normalize(n - vec3(groundToSun.x, 0., groundToSun.y) / GROUND_STEP * slope * (tactile - RELIEF_LEAST) * (1. - water)); }
  #endif
  float facing = dot(n, uSunDir), sunlit = sunShadow(vWorld, flat_, dist, s.xy * min(1.4, .08 + dist * .012), hash12(gl_FragCoord.xy) * 6.283);
  sunlit = smoothstep(.2, .8, sunlit + s.x * mix(.6, .2, lb.a) * calm * (1. - abs(sunlit * 2. - 1.)));
  sunlit *= 1. - under * .6;
  // Alçak güneşte düz tarla da aydınlık kalsın: başaklar ışığı yandan yakalar.
  float plants = (w.x + w.y * .6) * cover * (1. - rock), lit = mix(paintRamp(facing * 1.25 + .06, (s.x * .28 + s.y * .2) * (1. - lb.a * .65) * calm), .62 + .5 * facing + s.y * .3, plants) * sunlit;
  float through = plants * sunlit * pow(max(0., dot(-v, uSunDir) * .5 + .5), 4.) * 1.3;
  vec3 c = paintLight(albedo, n, v, clamp(lit, 0., 1.2), mix(1., .86, plants) * mix(.6, 1., hollow), .25, through);
  // Kar, alçak göğün sıcak yanından pay alır.
  c += snow * uSkyGlow * .13 * clamp(dot(n, normalize(vec3(uSunDisc.x, .2, uSunDisc.z))) + .15 + ridge, 0., 1.);
  c += c * s.z * mix(.34, .12, max(max(cover * w.x, lb.a), rocky * .6)) * calm;
  c *= 1. + min(bend, 0.) * .2 + clamp(face.w, -.8, .8) * .5;
  c += flashLight(albedo, n, vWorld);
  float grazing = pow(1. - clamp(dot(flat_, v), 0., 1.), 3.);
  c += mix(uAmbientSky, uSunColor, .25) * wet * grazing * .2 * max(w.z, soaked);
  #ifdef WORLD_MAP
  if (LAND) {
    if (bed.share > 0.) c = mix(c, bedShine(vWorld, v, s, grazing), bed.share * max(water * (.55 + .4 * grazing), bed.sheen * grazing * .55));
    water *= 1. - bed.share;
    if (uLampFrom.w > 0.) c += (albedo + bed.share * .06) * lampLight(vWorld, s.x + .5) * (.4 + .6 * clamp(dot(n, -uLampWay.xyz) * 2.5, 0., 1.));
  }
  #endif
  if (water > 0.) c = mix(c, skyInWater(v, s, p) * mix(.35, 1., hollow * hollow), water * (.72 + .24 * grazing));
  // Karda tek tük parlayan kristal, kayada kor damarı.
  if (snow > 0. && dist < 16.) { vec2 grain = floor(p * 34.); c += uSunColor * snow * sunlit * step(.9965, hash12(grain)) * smoothstep(16., 5., reach) * (.5 + .5 * sin(hash12(grain + 3.) * 40. + dot(v, vec3(60.)))) * .8; }
  float heat = tone.a * max(coat.y, rock) * smoothstep(.62, .9, n.y) * (1. - m.g);
  // Uzaktan bakınca ince ağ silinir; onun yerini geniş yarıklar alır.
  float wide = smoothstep(70., 170., reach);
  // Yakında kor, külün kendi çatlağından ışır.
  if (heat > .01 && wide < 1.) c += emberLight(emberVein(p * .2, s.xy * .25, dist)) * heat * (1. - wide) * mix(1., mix(.35, 1.6, smoothstep(.55, .15, drift4.a)), coat.y * (1. - paint));
  if (heat > .01 && wide > 0.) c += emberLight(emberVein(p * .062, s.xy * .3, dist * .22)) * heat * wide;
  // Yanık yerin koru: gürültünün orta çizgisini izleyen ince çatlaklar, yer yer sönük.
  if (m.r > .7) {
    float ember = smoothstep(.7, 1., m.r) * smoothstep(.45, .8, vnoise(p * .9 + 17.) + s.y * .3) * (1. - smoothstep(0., .1, abs(vnoise(p * 2.6 + s.xy * .5) - .5))) * (.6 + .4 * sin(uTime * 2.3 + vnoise(p) * 12.));
    c += mix(vec3(.55, .05, .02), vec3(1.7, .5, .08), ember) * ember;
  }
  gl_FragColor = vec4(paintFog(c, vWorld), 1.);
}`;

export function createTerrainMaterial(o: TerrainMaterialOptions): ShaderMaterial {
  const { land } = o;
  const uniforms = {
    ...paintUniforms, ...cliffUniforms, ...groundUniforms, ...ebbUniforms, ...lampUniforms, ...o.vertex?.uniforms, uLandA: { value: land.a }, uLandB: { value: land.b }, uLand: { value: land.land }, uLandAt: { value: new Vector3(land.x, land.z, 1 / land.size) },
    uShape: { value: [o.plantRange ?? 190, o.snowLine ?? 270] },
  };
  if (o.kind && o.vertex) {
    const m = terrainProgram(o.vertex.shader, o.defines);
    m.uniforms = { ...uniforms, uTerrain: { value: { land: 0, outer: 1, crag: 2 }[o.kind] } };
    return m;
  }
  return new ShaderMaterial({ defines: { ...(o.kind === 'outer' ? { OUTER: 1 } : {}), ...o.defines }, uniforms, vertexShader: o.vertex?.shader ?? VERTEX, fragmentShader: FRAGMENT });
}

/** Tek program. Işık sayısı, sis ve geometriye ait otomatik tanımlar bu boyada kullanılmıyor. */
export function terrainProgram(vertex: string, defines?: Record<string, number>): RawShaderMaterial {
  const precision = 'precision highp float; precision highp int; precision highp sampler2D;\n';
  const m = new RawShaderMaterial({
    glslVersion: GLSL3, defines: { WORLD_MAP: 1, ...defines },
    vertexShader: precision + '#define varying out\n#define attribute in\nuniform mat4 projectionMatrix, viewMatrix; in vec3 position, normal;\n' + vertex,
    fragmentShader: precision + '#define varying in\n#define texture2D texture\nuniform vec3 cameraPosition; out vec4 resultColor;\n#define gl_FragColor resultColor\n' + FRAGMENT,
  });
  Object.assign(m.defaultAttributeValues, { aNode: [0, 0, 1, 0], normal: [0, 1, 0] });
  return m;
}
