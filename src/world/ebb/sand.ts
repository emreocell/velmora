/** Çekilen denizin kumu: arazi boyasına takılan katman. Dalga izi, birikinti, seri akıntı damarı, yosun ve ıslak parıltı. */
import { BERTH, EBB_GLSL } from './tide';

/** `ground()` ve `vnoise`dan sonra gelir. */
export const SEABED_GLSL = /* glsl */ `
${EBB_GLSL}
const mat2 LAIN_TURN = mat2(${Math.cos(BERTH.yaw).toFixed(4)}, ${Math.sin(BERTH.yaw).toFixed(4)}, ${(-Math.sin(BERTH.yaw)).toFixed(4)}, ${Math.cos(BERTH.yaw).toFixed(4)}); const vec2 LAIN_AT = vec2(${BERTH.x.toFixed(1)}, ${BERTH.z.toFixed(1)});
/** Yatan gövde bir elips gibi okunur: göğsün ortası ve yarıçapları, m. */
const vec3 LAIN_HEART = vec3(0., 2.2, 0.), LAIN_SIZE = vec3(4.7, 4.6, 15.8);
struct Bed { vec3 albedo; float height, ahead, basin, wet, sheen, share; };
/** Dalga izi: çatallanan sırtlar kıyıya koşut uzar. 0..1 */
float rippleAt(vec2 p, float bend) {
  float a = p.x * 11.5 + bend, k = .5 + .5 * sin(a); return k * k * (3. - 2. * k);
}
float rippleBend(vec2 p) { return vnoise(p * vec2(.55, .3)) * 9. + vnoise(p * vec2(1.7, .8) + 9.) * 2.6 + p.y * .9; }
Bed seaBed(vec3 at, vec3 s, float reach, float soft) {
  Bed b; vec2 p = at.xz; b.share = uEbb.z <= 0. ? 0. : smoothstep(.25, -.45, at.y + s.y * .5 + (vnoise(p * .4) - .5) * .5) * step(distance(p, uEbb.xy), EBB_EDGE);
  if (b.share <= 0.) return b;
  float broad = vnoise(p * .045 + 3.), patchy = vnoise(p * .17 + 11.), near = 1. - soft, fine = smoothstep(60., 14., reach);
  // Alçak yer su tutar: geniş gölcükler ve aralarındaki sığ çanaklar.
  float hollow = vnoise(p * vec2(.052, .034) + 21.) * .66 + vnoise(p * vec2(.21, .13) + 5.) * .27 + vnoise(p * vec2(.9, .5)) * .07;
  float bend = rippleBend(p), bold = smoothstep(.3, .55, patchy + s.y * .2) * smoothstep(.75, .55, hollow), ridge = rippleAt(p, bend);
  float grain = vnoise(p * vec2(3.1, 1.1)) * .5 + vnoise(p * 1.9 + 4.) * .5;
  b.height = ridge * .05 * bold * fine + grain * .015; b.ahead = rippleAt(p + groundToSun, bend + groundToSun.y * .9) * .05 * bold * fine + grain * .015;
  // Uzakta tek tek iz seçilmez, yerine geniş sırtlar okunur.
  float swell = .5 + .5 * sin(p.x * .92 + vnoise(p * .09) * 11. + vnoise(p * vec2(.3, .12)) * 4.);
  float tone = clamp(.42 + (ridge - .45) * .75 * bold * fine + (swell - .5) * .42 * (1. - .6 * fine) + (broad - .5) * .6 + s.y * .55 + (grain - .5) * .3, 0., 1.);
  vec3 sand = mix(mix(vec3(.17, .145, .15), vec3(.40, .315, .235), smoothstep(0., .55, tone)), vec3(.71, .585, .425), smoothstep(.5, 1., tone));
  sand = mix(sand, sand * vec3(.82, .93, 1.02), smoothstep(.45, .7, vnoise(p * .07 + 40.)) * .7);
  // Çekilen suyun açtığı ince damarlar açığa doğru dallanır.
  float rill = abs(vnoise(p * vec2(.09, .42) + vec2(0., vnoise(p * .21) * 3.)) - .5); rill = smoothstep(.045, .008, rill) * smoothstep(.42, .6, vnoise(p * .06 + 60.));
  sand = mix(sand, vec3(.15, .135, .15) * (1. + s.y), rill * .6);
  // Serilmiş yosun: kıyıda ve gölcük ağzında koyu yeşil, kuruyan kenarı sarımtırak.
  float weed = vnoise(p * .13 + 80.) * .6 + vnoise(p * vec2(.9, .5) + 8.) * .28 + s.y * .3 + smoothstep(-3.1, -1.2, at.y) * .13;
  vec3 green = mix(vec3(.10, .125, .05), vec3(.30, .30, .11), clamp(.5 + s.y * 1.3 + (grain - .5), 0., 1.));
  sand = mix(sand, green, smoothstep(.58, .68, weed) * .85);
  // Kabuk kırıkları.
  vec2 cell = floor(p * 4.3); float shell = step(.984, hash12(cell)) * smoothstep(.12 + .2 * hash12(cell + 3.), .05, length(fract(p * 4.3) - .3 - .4 * hash22(cell))) * fine;
  sand = mix(sand, mix(vec3(.7, .64, .56), vec3(.56, .38, .32), hash12(cell + 7.)), shell);
  float rise = at.y - seaLevel(p);
  b.albedo = sand; // Balinanın ağırlığı kumu çevresinde çökertir; oraya su dolar.
  vec2 lain = LAIN_TURN * (p - LAIN_AT);
  float round_ = length((lain - vec2(0., 1.5)) / vec2(5.6, 18.)) + (patchy - .5) * .5, scour = smoothstep(1.55, 1.15, round_); hollow = mix(hollow, .72 + s.y * .04, scour);
  b.basin = (hollow - .595) * 1.15 + s.y * .02 - (1. - smoothstep(-.05, -.8, at.y)) * 2.;
  b.wet = max(.34 + .3 * (1. - broad) * near, smoothstep(1.1, .02, rise + s.y * .4));
  b.albedo *= 1. - uLain * .62 * exp(-3.6 * max(0., length(lain / LAIN_SIZE.xz) - .86));
  b.sheen = clamp(smoothstep(.5, .64, hollow + s.y * .06) + rill * .6 + smoothstep(.7, .05, rise), 0., 1.); return b;
}
/** Kumdan yansıyan ışın gövdeye değiyorsa payı ve değdiği yerin rengi. */
vec4 lainMirror(vec3 at, vec3 r, vec3 s) {
  vec2 from = LAIN_TURN * (at.xz - LAIN_AT), way = LAIN_TURN * r.xz;
  vec3 o = (vec3(from.x, 0., from.y) - LAIN_HEART) / LAIN_SIZE, d = vec3(way.x, r.y, way.y) / LAIN_SIZE; float dd = dot(d, d), along = -dot(o, d) / dd, miss = length(o + d * along);
  float high = r.y * (along - sqrt(max(0., 1. - miss * miss) / dd)) + s.x * .5;
  return vec4(mix(mix(vec3(.035, .05, .13), vec3(.14, .17, .27), smoothstep(.6, 2.6, high)), vec3(.52, .52, .56), smoothstep(3.1, 4.4, high)), smoothstep(1.04, .93, miss + s.y * .05) * step(0., along));
}
/** Su birikintisi ve ıslak kum göğü tutar. */
vec3 bedShine(vec3 at, vec3 v, vec3 s, float grazing) {
  vec3 r = reflect(-v, normalize(vec3(s.x * .05, 1., s.y * .05))); r.y = abs(r.y);
  // Bulutlar yönle yansır: yürüdükçe birikintide kayarlar, kuma yapışık kalmazlar.
  vec2 q = r.xz / (r.y + .16) * 1.5 + s.yz * .16; float mass = vnoise(q + 11.) * .62 + vnoise(q * 2.7 + 5.) * .38, cloud = smoothstep(.44, .6, mass + s.x * .1), lit = smoothstep(.5, .74, mass + .12 * dot(normalize(r.xz + 1e-3), normalize(uSunDir.xz + 1e-3)));
  vec3 sky = skyTone(r, r.y + s.y * .05); sky = mix(sky, cloudTone(sky, uSunColor, lit), cloud * .7);
  if (uLain > 0.) { vec4 body = lainMirror(at, r, s); sky = mix(sky, body.rgb, body.a * .85 * uLain); }
  return sky * mix(.55, .88, grazing);
}`;
