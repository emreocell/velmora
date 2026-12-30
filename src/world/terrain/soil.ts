/** Basılmış yer: toprak, araba izi, taş döşeme, döküntü, papatya ve su birikintisi. `ground.ts` ve `TONES`tan sonra gelir. */
export const SOIL_GLSL = /* glsl */ `
/** Karo boyları, metre. */
const float SOIL_SIZE = 3.2, STONE_SIZE = 3.1, LITTER_SIZE = 3.1;
/** Kabartı, metre: toprağın çakılı, döşemenin topraktan yüksekliği ve taşın kendi bombesi. */
const float SOIL_HIGH = .02, SLAB_LIFT = .035, SLAB_HIGH = .03;
/** Döküntünün bittiği uzaklık, metre. */
const float LITTER_END = 34.;
/** Birikinti hücresi, metre; hücre başına en çok bir birikinti. */
const float PUDDLE_CELL = 11., PUDDLE_CHANCE = .5;
/** Papatya hücresi ve yarıçapı, metre. */
const float DAISY_CELL = .36, DAISY_SIZE = .042;
/** height, ahead: burada ve güneşe doğru bir adım ötede yükseklik. basin: birikintinin içi artı, kıyısı 0. slab: taşın örttüğü pay. */
struct Earth { vec3 albedo; float height, ahead, basin, slab; };

float puddleAt(vec2 p, vec2 wobble){
  vec2 cell = floor(p / PUDDLE_CELL), r = hash22(cell + 17.);
  if (hash12(cell + 3.) > PUDDLE_CHANCE) return -1.;
  vec2 d = p - (cell + .3 + r * .4) * PUDDLE_CELL + wobble; float a = r.x * 6.283, c = cos(a), s = sin(a);
  d = mat2(c, s, -s, c) * d; d.y *= 1.7 + r.y;
  return 1. - length(d) / (1.1 + 1. * r.y);
}
/** fine: metrelik gürültü, line: yolun kenarından içeri uzaklık (m), road: yol örtüsü, pave: döşeme payı, patchy: döşemenin öbekleri, trod: çiğnenmişlik, meadow: ot rengi, soft: ayrıntının ortalamaya dönüşü. */
Earth earthAt(vec2 p, vec3 s, vec2 warp, float fine, float line, float road, float pave, float patchy, float trod, vec3 tone, vec3 meadow, float reach, float soft){
  Earth e; float broad = groundBroad, dust = broad * .55 + fine * .45, packed = max(road, trod);
  vec4 dirt = ground(SOIL, p, SOIL_SIZE, 2.4); vec3 regional = tone / vec3(.367, .314, .305);
  e.albedo = mix(vec3(.185, .122, .082), vec3(.41, .305, .205), clamp(dust * 1.15 - .12 + s.y * .5 + packed * .06, 0., 1.)) * mix(vec3(1.), dirt.rgb, .82);
  e.height = dirt.a * SOIL_HIGH; e.ahead = groundAhead * SOIL_HIGH; e.basin = -1.; e.slab = 0.;
  if (road > 0.) {
    // Tekerlek izi çukur, koyu ve ıslak durur; ikinci iz yer yer yoldan çıkar.
    float at = line + warp.y * .5 + (dust - .5) * .5, wheel = max(smoothstep(.36, .05, abs(at - .74)), smoothstep(.17, .03, abs(at - 1.14)) * smoothstep(.45, .6, broad) * .7) * road;
    float crown = smoothstep(1.25, 1.7, at) * smoothstep(2.5, 1.9, at) + smoothstep(.95, 1.02, at) * smoothstep(1.4, 1.2, at) * .5;
    e.albedo *= mix(vec3(1.), vec3(.54, .48, .5), wheel) * (1. + road * (.3 + crown * .3)); e.height -= wheel * .02; e.ahead -= wheel * .02;
    e.albedo = mix(e.albedo, meadow * dirt.rgb * .8, smoothstep(1.2, 1.7, at) * road * smoothstep(.56, .78, dirt.a * .4 + dust * .7) * .45);
  }
  e.albedo *= pow(regional, vec3(.75)) * mix(vec3(1.), vec3(1.04, 1.12, 1.16), road);
  // Döşeme öbek öbek ayakta kalmıştır; seyreldiği yerde taşlar tek tek kalır.
  float share = clamp(pave * (.04 + 1.15 * smoothstep(.26, .85, patchy * .75 + broad * .25)) + warp.x * .55 * step(.02, pave), 0., 1.) + packed * .13 * smoothstep(.5, .75, broad);
  if (share > .02) {
    vec4 slab = ground(STONE, p, STONE_SIZE, 2.4); float on = reveal(share, slab.a, soft), next = reveal(share, groundAhead, soft);
    vec3 grey = mix(slab.rgb, vec3(dot(slab.rgb, vec3(.333))), .35);
    vec3 stone = mix(vec3(.23, .195, .16), vec3(.46, .39, .305), clamp(broad * .5 + s.y * .7 + .2, 0., 1.)) * mix(grey, grey * grey, .35) * pow(regional, vec3(.5));
    // Ayak toprağı taşın üstüne taşır.
    stone = mix(stone, e.albedo * 1.12, clamp(.62 - share * .3 - slab.a * .45 + (dust - .5) * .7 + s.x * .7, .06, .8));
    // Az basılan döşemenin arası yosun ve ot tutar.
    float mossy = min(share, .6) * smoothstep(.55, .3, fine) * (1. - on);
    e.albedo = mix(mix(e.albedo * mix(1., .8, share), meadow * dirt.rgb * .85, mossy), stone, on);
    e.height = mix(e.height, SLAB_LIFT + slab.a * SLAB_HIGH, on); e.ahead = mix(e.ahead, SLAB_LIFT + groundAhead * SLAB_HIGH, next); e.slab = on;
  }
  #ifndef LITE
  if (reach < LITTER_END && packed > .1 && dust < .62) {
    groundRelief = false; vec4 bits = ground(LITTER, p, LITTER_SIZE, 1.7); float on = bits.a * smoothstep(.38, .62, 1. - dust) * smoothstep(LITTER_END, LITTER_END * .4, reach) * min(1., packed * 1.6);
    e.albedo = mix(e.albedo, bits.rgb * .24, on);
  }
  #endif
  if (packed > .3) e.basin = puddleAt(p, (warp - s.xy * .33) * 2.4) - smoothstep(.75, .3, packed) - pave * .12;
  return e;
}
/** Kısa otta papatya: rgb renk, a örtme. */
vec4 daisyAt(vec2 p){
  vec2 cell = floor(p / DAISY_CELL), r = hash22(cell + 5.), d = p - (cell + .2 + r * .6) * DAISY_CELL; float far = length(d);
  float size = DAISY_SIZE * (.7 + r.y * .6), petal = size * (.8 + .2 * cos(atan(d.y, d.x) * 9. + r.x * 6.)), blur = max(fwidth(far), .002);
  vec3 c = mix(vec3(.95, .55, .06), mix(vec3(.6, .58, .78), vec3(1., .97, .9), smoothstep(.3, .8, far / size)), smoothstep(.26, .36, far / size));
  return vec4(c, smoothstep(petal + blur, petal - blur, far) * step(.45, hash12(cell + 9.)));
}
/** Birikintideki gök: kubbenin rengi ve kenarı kırık birkaç bulut. */
vec3 skyInWater(vec3 v, vec3 s, vec2 p){
  vec3 r = reflect(-v, normalize(vec3(s.x * .06, 1., s.y * .06))); vec2 q = r.xz / (r.y + .4) + p * .9;
  float cloud = smoothstep(.56, .68, vnoise(q * 1.7 + 4.) * .6 + vnoise(q * 4.6) * .4 + s.y * .25);
  vec3 deep = skyTone(r, .4 + r.y * .3 + s.y * .12); deep = mix(vec3(luma(deep)), deep, .75) * vec3(.4, .45, .58);
  return mix(deep, skyTone(r, .1) * vec3(.78, .66, .72), cloud * .65);
}
`;
