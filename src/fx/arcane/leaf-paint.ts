/** Yaprakların boyası. Alev: ak dip, altın kenar bandı, kızıl lif, mürekkep kontur. Buz: yarı saydam gövde, çatlak damar, ak kenar, lacivert uç. */

/** Ateşin ortak renk merdiveni; t 0 kül, 1 ak. Doğrusal renk, ak ucu ekranda parlar. */
export const FIRE_RAMP = /* glsl */ `
vec3 fireRamp(float t) {
  vec3 c = mix(vec3(.030, .006, .020), vec3(.20, .014, .014), smoothstep(.0, .2, t)); c = mix(c, vec3(.60, .062, .008), smoothstep(.2, .42, t));
  c = mix(c, vec3(.98, .22, .014), smoothstep(.42, .62, t)); c = mix(c, vec3(1.3, .60, .075), smoothstep(.62, .84, t)); return mix(c, vec3(2.1, 1.6, .72), smoothstep(.86, 1.12, t));
}`;
/** Buzun merdiveni; t 0 mürekkep, 1 ak. */
export const ICE_RAMP = /* glsl */ `
vec3 iceRamp(float t) {
  vec3 c = mix(vec3(.008, .018, .10), vec3(.022, .10, .42), smoothstep(.0, .22, t)); c = mix(c, vec3(.13, .42, .92), smoothstep(.22, .5, t));
  c = mix(c, vec3(.55, .88, 1.15), smoothstep(.5, .78, t)); return mix(c, vec3(1.45, 1.7, 1.9), smoothstep(.8, 1.1, t));
}`;
/** Dumanın merdiveni; t 0 koyu mor, 1 sıcak gri. */
export const SMOKE_RAMP = /* glsl */ `
vec3 smokeRamp(float t) { return mix(mix(vec3(.030, .020, .034), vec3(.095, .062, .072), smoothstep(.0, .45, t)), vec3(.27, .19, .165), smoothstep(.45, 1., t)); }`;
/** Buharın merdiveni; t 0 lavanta gölge, 1 güneş vurmuş sıcak ak. */
export const STEAM_RAMP = /* glsl */ `
vec3 steamRamp(float t) { return mix(mix(vec3(.17, .12, .30), vec3(.56, .42, .56), smoothstep(.0, .42, t)), vec3(1.14, .92, .70), smoothstep(.4, .95, t)); }`;
/** Fırtına bulutunun merdiveni; t 0 mürekkep moru, 1 şimşek vurmuş leylak. */
export const STORM_RAMP = /* glsl */ `
vec3 stormRamp(float t) { return mix(mix(vec3(.010, .007, .032), vec3(.075, .048, .17), smoothstep(.0, .42, t)), vec3(.46, .34, .74), smoothstep(.45, 1., t)); }`;
/** Çatlak: iki yakın hücre merkezinin orta çizgisine uzaklık */
export const CRACK = /* glsl */ `
#ifdef ICE_CELLS
uniform sampler2D uCells;
vec2 cell(vec2 p) {
  ivec2 at = ivec2(p) + ICE_CELLS;
  if (any(lessThan(at, ivec2(0))) || any(greaterThanEqual(at, textureSize(uCells, 0)))) return hash22(p);
  return texelFetch(uCells, at, 0).xy;
}
#else
#define cell hash22
#endif
float crack(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), d = g + cell(i + g) - f; float l = dot(d, d);
    b = min(b, max(a, l)); a = min(a, l);
  }
  return sqrt(b) - sqrt(a);
}
float shardId(vec2 p) {
  vec2 i = floor(p), f = fract(p); float a = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), d = g + cell(i + g) - f; float l = dot(d, d); if (l < a) { a = l; id = hash21(i + g + 7.); } }
  return id;
}`;

const HEAD = /* glsl */ `
uniform float uTime, uFlash; uniform vec3 uSun, uSky, uSunDir; varying vec4 vRun; varying vec4 vLeaf; varying vec3 vWorld, vNormal;`;

export const FIRE_LEAF = /* glsl */ `${HEAD}${FIRE_RAMP}
void main() {
  float s = vRun.x, v = vRun.y, gone = vRun.z, seed = vRun.w, run = s * vLeaf.x, inside = 1. - abs(v);
  float warp = noise2(vec2(v * 2.1 + seed, run * 1.3 - uTime * 1.3 + seed)), x = v + (warp - .5) * .5 * (1. - .5 * inside);
  float lock = noise2(vec2(x * 5. + seed, run * .75 - uTime * 1.7)), hair = noise2(vec2(x * 24. + seed * 3., run * 1.6 - uTime * 2.3)), dash = noise2(vec2(x * 52. + warp * 6. + seed, run * 4.5 - uTime * 3.2)); dash = mix(.5, dash, smoothstep(1.5, .5, fwidth(x) * 52.)); hair = mix(.5, hair, smoothstep(1., .3, fwidth(x) * 24.)); float torn = smoothstep(.3, 1., s);
  float lick = noise2(vec2(run * 2.6 - uTime * 1.9 + abs(v) * 2.4, sign(v) * 4. + seed)); // kenardan kopan alev uçları
  float f = inside * 1.1 + (warp - .5) * .3 + (lock - .5) * (.3 + 1.1 * torn) + (hair * .6 + dash * .4 - .5) * (.2 + .5 * torn) + (lick - .55) * .55 * smoothstep(.75, .1, inside) * smoothstep(.0, .25, s);
  float burn = noise2(vec2(v * 3. + seed * 2., run * 1.6 - uTime * .8)) * .75 + hair * .25; f -= smoothstep(-.1, .35, gone * 1.7 - burn - s * .25) * 1.6; // sönerken delik delik açılır
  float edge = max(fwidth(f), .02), a = smoothstep(.03, .03 + edge * 2., f); if (a < .12) discard;
  float band = smoothstep(.1, .19, f) * smoothstep(.42, .2, f), root = exp(-s * 5.), face = gl_FrontFacing ? 1. : 0., vein = smoothstep(.55, .72, noise2(vec2(x * 9. + seed * 5., run * .45 - uTime * .9)));
  float t = .16 + .34 * lock * lock + .34 * (hair - .5) + .42 * (dash - .5) + band * (.15 + .5 * hair) + root * .8 + .18 * smoothstep(.6, .95, lock) - .1 * smoothstep(.4, .95, s);
  #ifdef FEATHER
  float slant = run * 7. - abs(v) * 3.6, barb = noise2(vec2(slant * 1.5, sign(v) * 9. + seed)), fine = noise2(vec2(slant * 5., sign(v) * 5. + seed * 2.)), shaft = smoothstep(.12, .02, abs(v + .06 * sin(s * 4.))) * smoothstep(1., .35, s); fine = mix(.5, fine, smoothstep(1., .3, fwidth(slant) * 5.));
  a *= smoothstep(-.02, .06, f - smoothstep(.62, .8, barb) * smoothstep(.75, .1, inside) * .5); if (a < .12) discard; t = t * .45 + .11 + .34 * barb + .34 * (fine - .5) + .5 * shaft + root * .2;
  #endif
  t += mix(-.1, .18, face) - .22 * vein * hair * (1. - root); t *= mix(1., .55, gone) * vLeaf.y; t *= smoothstep(.02, .15, f) * .88 + .12; t = min(t, 1.12); // dış kontur mürekkebe iner
  vec3 c = fireRamp(t); c *= .8 + .4 * hair; gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

/** Sıçradığı anda donan cam: eriyik altın başlar, uçtan dibe soğur; soğuyanı isli mor, yarı saydam, içinde şimşek damarı kalır. */
export const GLASS_LEAF = /* glsl */ `${HEAD}${FIRE_RAMP}${CRACK}
void main() {
  float s = vRun.x, v = vRun.y, gone = vRun.z, seed = vRun.w, run = s * vLeaf.x, inside = 1. - abs(v); vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld); if (dot(n, eye) < 0.) n = -n;
  vec2 q = vec2(v * 1.3 + seed, run * 1.1 + seed); q += (noise2(q * 2.) - .5) * .7; float split = crack(q), lock = noise2(vec2(v * 3. + seed, run * .8 - uTime * .12)), hair = noise2(vec2(v * 19. + seed, run * 1.2));
  float f = inside + (noise2(vec2(run * 2.6 + seed, sign(v) * 3.)) - .5) * .22; if (gone > 0.) f -= smoothstep(.0, .3, gone * 1.35 - shardId(q * 1.8)) * 2.;
  float a = smoothstep(.02, .02 + max(fwidth(f), .015) * 1.4, f); if (a < .02) discard;
  float cool = clamp(vLeaf.w * 1.15 - (1. - s) * 1.25 + (lock - .5) * .8, 0., 1.), rim = smoothstep(.02, .06, f) * smoothstep(.24, .08, f), fres = pow(1. - max(dot(n, eye), 0.), 2.5), vein = smoothstep(.1, .01, split) * smoothstep(.0, .3, inside);
  float melt = .34 + .4 * lock * lock + .3 * (hair - .5) + .5 * exp(-s * 3.5) + .3 * rim; vec3 hot = fireRamp(clamp(melt * vLeaf.y, 0., 1.05));
  float day = clamp(dot(uSky, vec3(.33)) * 1.3, .45, 1.05), glint = pow(max(dot(reflect(-eye, n), uSunDir), 0.), 22.), through = pow(max(dot(-eye, uSunDir), 0.), 3.);
  vec3 cold = mix(vec3(.040, .018, .075), vec3(.26, .11, .30), clamp(lock * lock * 1.3 + (hair - .5) * .4, 0., 1.)) * day; cold = mix(cold, vec3(.86, .56, .78) * day, clamp(rim * .7 + fres * .35, 0., 1.)); cold += uSun * vec3(1., .62, .34) * (glint + through * .45 * lock);
  vec3 c = mix(hot, cold, cool) + mix(vec3(1.5, .7, .2), vec3(.75, .42, 1.7), cool) * vein * (.14 + uFlash); c += fireRamp(.7) * smoothstep(.45, .0, s) * (1. - cool) * .3;
  a *= mix(.94, clamp(.66 + rim * .3 + vein * .2 + fres * .3 + .2 * lock, 0., .95), cool) * smoothstep(0., .05, s); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;

export const ICE_LEAF = /* glsl */ `${HEAD}${ICE_RAMP}${CRACK}
void main() {
  float s = vRun.x, v = vRun.y, gone = vRun.z, seed = vRun.w, run = s * vLeaf.x, inside = 1. - abs(v); vec3 n = normalize(vNormal), eye = normalize(cameraPosition - vWorld); if (dot(n, eye) < 0.) n = -n;
  vec2 q = vec2(v * 1.5 + seed, run * 1.5 + seed);
  float f = inside + (noise2(vec2(run * 3.5 + seed, sign(v) * 3.)) - .5) * .16 * s; if (gone > 0.) f -= smoothstep(.0, .3, gone * 1.35 - shardId(q * vec2(2.4, 1.7))) * 2.; // kırık kırık dökülür
  float edge = max(fwidth(f), .015), a = smoothstep(.02, .02 + edge * 1.4, f); if (a < .02) discard;
  float split = crack(q + (noise2(q * 2.) - .5) * .5), fine = crack(q * 2.7 + 5.), veil = noise2(vec2(v * 7. + seed, run * .7)), hair = noise2(vec2(v * 23. + seed, run * 1.4));
  float rim = smoothstep(.02, .05, f) * smoothstep(.16, .07, f), line = smoothstep(.09, .02, split) * .8 + smoothstep(.05, .01, fine) * .35, fres = pow(1. - max(dot(n, eye), 0.), 2.5);
  float ink = smoothstep(.62, 1., s + (hair - .5) * .35) * .75, mid = smoothstep(.1, .0, abs(v)) * (.3 + .4 * hair) * smoothstep(1., .5, s);
  float t = .34 + .3 * veil + .12 * hair + .34 * exp(-s * 2.6) + .45 * rim + .4 * line * (1. - ink) + .25 * mid + .3 * fres - .4 * ink; t *= vLeaf.y;
  float glint = pow(max(dot(reflect(-eye, n), uSunDir), 0.), 26.), through = pow(max(dot(-eye, uSunDir), 0.), 3.) * .5; float day = clamp(dot(uSky, vec3(.33)) * 1.3, .5, 1.05);
  vec3 c = iceRamp(t) * day + iceRamp(.9) * uFlash * (.3 + line) + uSun * (glint * .8 + through * .3 * veil); float thick = mix(.5, .9, clamp(rim + line * .6 + ink + fres * .6 + .25 * veil, 0., 1.));
  a *= thick * smoothstep(0., .06, s) * smoothstep(.6, 3., distance(vWorld, cameraPosition)); gl_FragColor = vec4(c * a, a);
  #include <colorspace_fragment>
}`;
