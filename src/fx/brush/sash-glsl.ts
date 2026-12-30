/** Kaligrafi kuşağının gölgelendiricisi: eğri köşede çözülür, boya katları piksel başına sürülür. */
import { NOISE2 } from '../particles/glsl';

export const SASH_LANES = ['aOrigin', 'aB', 'aC', 'aD', 'aTime', 'aLook', 'aPaint', 'aPlace'] as const;

export const SASH_VERT = /* glsl */ `
attribute vec4 aOrigin, aB, aC, aD, aTime, aLook, aPaint, aPlace; // yer+doğum | x+r0 | y+r1 | baş,açı,yükselme,tür | en,çiz,kal,sil | dönüş,yatıklık,ton,tohum | ışı,kuruluk,titreme,kıvrım | taban,akış,açılım,katman
uniform float uTime, uHeight, uSway, uSide; uniform vec3 uShift;
varying vec4 vRun, vMix; varying vec3 vOut; varying vec4 vState; varying float vWide;
const float BEZIER = 1.;
float soft(float x) { return sin(x) * .6 + sin(x * 2.3 + 1.7) * .4; }
vec3 at(float s, float age) {
  vec3 p;
  if (aD.w == BEZIER) { float k = 1. - s; p = k * k * k * aOrigin.xyz + 3. * k * k * s * aB.xyz + 3. * k * s * s * aC.xyz + s * s * s * aD.xyz; }
  else if (aD.y == 0.) p = aOrigin.xyz + aB.xyz * aB.w * s + aC.xyz * aC.w * 4. * s * (1. - s);
  else { float a = aD.x + aD.y * s + aLook.x * age, r = mix(aB.w, aC.w, pow(s, aPlace.z)); p = aOrigin.xyz + (aB.xyz * cos(a) + aC.xyz * sin(a)) * r + cross(aB.xyz, aC.xyz) * aD.z * s; }
  p += vec3(soft(s * 4. + aLook.w + age * 3.), soft(s * 3.4 + aLook.w * 2. - age * 2.6), soft(s * 4.4 + aLook.w * 3. + age * 2.2)) * aPaint.z * (.25 + s) + vec3(0., aPaint.w * s * s, 0.);
  float h = max(p.y - aPlace.x, 0.); return p + vec3(sin(h * .26 + uTime * 1.7) - sin(uTime * 1.7), 0., cos(h * .21 + uTime * 1.3) - cos(uTime * 1.3)) * uSway * h * .1;
}
void main() {
  float age = uTime - aOrigin.w, ends = aTime.y + aTime.z + aTime.w;
  if (age < 0. || age >= ends || (uSide < 0. && aPlace.w < 1.)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float head = clamp(age / aTime.y, 0., 1.), gone = clamp((age - aTime.y - aTime.z) / aTime.w, 0., 1.);
  head = mix(1. - pow(1. - head, 3.), head, aPlace.y); float tail = mix(gone * gone * .7, gone, aPlace.y), q = position.x, s = mix(tail, head, q);
  vec3 p = at(s, age), t = at(s + .006, age) - at(s - .006, age); p = (modelMatrix * vec4(p + uShift, 1.)).xyz; t = mat3(modelMatrix) * t; t /= max(length(t), 1e-5);
  vec3 eye = cameraPosition - p; float away = length(eye); eye /= away; vec3 bill = cross(t, eye); bill /= max(length(bill), .12);
  bool orbit = aD.w == 0. && aD.y != 0.; float turn = aD.x + aD.y * s + aLook.x * age;
  vec3 out_ = orbit ? normalize(mat3(modelMatrix) * (aB.xyz * cos(turn) + aC.xyz * sin(turn))) : normalize(cross(bill, t) + vec3(0., .4, 0.));
  vec3 leaf = aLook.y < 0. ? normalize(cross(out_, t)) : orbit ? out_ * -sign(aD.y) : normalize(mat3(modelMatrix) * aC.xyz); if (aLook.y != 0. && dot(leaf, bill) < 0.) bill = -bill; // yüz dönünce boya ters çevrilmesin
  vec3 across = normalize(mix(bill, leaf, abs(aLook.y)));
  float len = aD.w == BEZIER ? distance(aOrigin.xyz, aB.xyz) + distance(aB.xyz, aC.xyz) + distance(aC.xyz, aD.xyz) : aD.y == 0. ? aB.w : abs(aD.y) * max(aB.w, aC.w) + abs(aD.z);
  float body = pow(smoothstep(0., .5, q), .8) * (1. - .75 * pow(smoothstep(.62, 1., q), 1.6)), w = aTime.x * body * (1. - gone * .4 * (1. - aPlace.y)); w *= min(1., (head - tail) * len / (aTime.x * 9.)); // kısa vuruş ince olur
  if (aLook.y < 0. && orbit) w *= mix(.22, 1., smoothstep(0., .75, abs(dot(normalize(out_.xz), normalize(eye.xz))))); // gövdenin kenarını dönerken incelir
  float pixel = away * 2. / (projectionMatrix[1][1] * uHeight), drawn = max(w, pixel * 1.5 * step(.001, body)); p += across * drawn * .5 * position.y;
  vWide = max(drawn, 1e-4); vRun = vec4(s * len / max(aTime.x, len * .015), position.y * vWide, q, aLook.w * 7.3); // en değişirken boya kırılmasın diye enle çarpılıp parçada bölünür
  vMix = vec4(aLook.z, aPaint.x, aPaint.y, clamp(aTime.x * 13., 4., 24.)); vOut = out_;
  vec2 hub = (modelMatrix * vec4(aOrigin.xyz, 1.)).xz; float side = aPlace.w > 0. ? dot(p.xz - hub, normalize(cameraPosition.xz - hub)) : 1.;
  vState = vec4(gone, min(1., w / max(drawn, 1e-5)) * smoothstep(1.4, 4.2 + 2.6 * clamp(aTime.x, 0., 2.), away), p.y - aPlace.x, side);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

export const SASH_FRAG = /* glsl */ `
uniform float uSide, uFade, uLight; uniform vec3 uCore, uBody, uShade, uAccent, uInk, uSun, uSky, uSunDir;
varying vec4 vRun, vMix; varying vec3 vOut; varying vec4 vState; varying float vWide;
${NOISE2}
void main() {
  if (vState.w * uSide < 0.) discard;
  float v = clamp(vRun.y / max(vWide, 1e-4), -1., 1.), q = vRun.z, seed = vRun.w, gone = vState.x, rim = 1. - abs(v), x = vRun.x, hairs = vMix.w;
  float broad = noise2(vec2(x * .16 + seed, v * hairs * .28 + seed)), hair = noise2(vec2(x * .3 - seed, v * hairs + seed * 3.)), fine = noise2(vec2(x * .8 + seed, v * hairs * 2.7 - seed)), wide = noise2(vec2(x * .33 + seed * 2., v * .9 + seed));
  float grain = v * hairs * 7.5, close = clamp(1.3 - fwidth(grain) * 1.6, 0., 1.), thread = (noise2(vec2(x * .55 + seed * 5., grain)) - .5) * close, wisp = (noise2(vec2(x * 1.7 - seed, grain * 2.3)) - .5) * clamp(1.3 - fwidth(grain) * 3.7, 0., 1.); // yakından bakınca kıllar tek tek ayrılır
  float ends = smoothstep(.45, .0, q) * .62 + smoothstep(.74, 1., q) * .5, dry = vMix.z * .55 + ends + gone * .55; // iki uçta kıl kıl açılır
  float fibre = hair * .5 + fine * .3 + broad * .35 + thread * .5 + wisp * .25, cover = smoothstep(dry - .06, dry + .14, fibre + rim * .16) * smoothstep(0., .22, rim + (hair - .5) * .5);
  float load = .47 + (broad - .5) * 1.25 + (hair - .5) * .55 + (fine - .5) * .24 + thread * .5 + wisp * .22 + v * .22 + (vMix.x - .25) * .42; // fırçaya birlikte yüklenmiş boyalar
  vec3 paint = mix(uShade, uBody, smoothstep(.16, .34, load)); paint = mix(paint, mix(uBody, uCore, .75), smoothstep(.36, .5, load)); paint = mix(paint, uAccent, smoothstep(.70, .80, load));
  paint *= mix(vec3(1.16, 1.04, .8), vec3(.62, .84, 1.12), smoothstep(-.9, .9, v + (wide - .5) * 1.6)); // bir kenarı sıcak, öteki serin
  float lit = dot(normalize(vOut * vec3(1., .5, 1.)), uSunDir) * .5 + .5; vec3 air = uSky * .7 + uSun * lit * .55; float lum = dot(air, vec3(.3, .6, .1)); air = mix(air / max(lum, .02), vec3(1.), .5) * clamp(lum * (.62 + .6 * lit), uLight, 1.08);
  vec3 c = paint * air * (.82 + .36 * fine + thread * .55 + wisp * .3); float core = smoothstep(.62, .2, abs(v + (broad - .5) * 1.1)) * smoothstep(.36, .62, hair * .55 + wide * .5) * smoothstep(.1, .5, q);
  c = mix(c, uCore * mix(air, vec3(1.), .5), core * min(1., .35 + vMix.y * .7)); c += uCore * core * max(0., vMix.y - .6) * .8;
  float line = smoothstep(.36, .16, rim + (fine - .5) * .36) * smoothstep(.44, .52, noise2(vec2(x * .15 + seed, sign(v) * 3. + seed))); c = mix(c, uInk, line * .92);
  if (uSide < 0.) c = mix(c, uShade * air * .9, .5 * smoothstep(0., -2.5, vState.w)); // arka yarı geride kalsın
  float a = cover * vState.y * uFade * smoothstep(.0, .5, vState.z + hair * .3) * (1. - gone * gone);
  gl_FragColor = vec4(c * a, a * .97);
  #include <colorspace_fragment>
}`;
