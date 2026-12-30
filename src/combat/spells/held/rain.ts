/** Kor Yağmuru'nun parçaları: yanan bulut girdabı, gökten inen alev okları ve saplanan dev ok. */
import { Figure, Sheet } from './figure';
import type { StrandLook } from './strands';

/** Yağan okun havada kaldığı süre, sn */
export const COMET_FLIES = 0.3;
/** Bir okun düştüğü yol, m */
const COMET_FALL = 19;
/** Gökten inen ok: s=0 temren, s=1 kuyruk. `way` düştüğü yön, `length` saplandıktan sonra kalan boyu. */
export const COMET: StrandLook = {
  paint: 'fire', order: 14,
  track: /* glsl */ `
vec3 track(float s, float age, float seed) {
  float g = min(age / ${COMET_FLIES.toFixed(2)}, 1.), held = smoothstep(0., .16, age - ${COMET_FLIES.toFixed(2)}), tail = mix(min(g * 3., 1.) * 5.5, aWay.w, held), shiver = held * exp(-(age - ${COMET_FLIES.toFixed(2)}) * 7.) * sin(age * 70.) * .16 * s;
  return aRoot.xyz - aWay.xyz * (${COMET_FALL.toFixed(1)} * (1. - g) + s * tail - .12 * held) + vec3(shiver, 0., shiver) + (1. - held) * vec3(.0, .05, .0) * sin(s * 9. + seed);
}`,
  skin: /* glsl */ `
  float side = abs(v), held = smoothstep(.0, .16, age - ${COMET_FLIES.toFixed(2)}), hair = noise2(vec2(v * 5. + seed * 9., s * 4. - age * 9.)), fine = noise2(vec2(v * 13. + seed, s * 9. - age * 14.));
  float fly = (1. - s) * .62 * smoothstep(-.02, .1, s) - side + (hair - .5) * .5 * s + (fine - .5) * .3, flyA = smoothstep(0., .1, fly) * smoothstep(1., .5, s), flyT = .3 + 1.1 * smoothstep(0., .5, fly) * (1. - s) + .35 * (hair - .5);
  float shaft = smoothstep(.085, .05, side) * step(s, .97), k = clamp((s - .64) / .34, 0., 1.), rung = fract(s * 26. - side * 3.), vane = step(.64, s) * smoothstep(.0, .06, .44 * sin(3.1416 * pow(k, .6)) + .04 - side) * smoothstep(0., .25, rung);
  float lick = (.5 - s * .55) * (.6 + .4 * sin(uTime * 9. + seed * 11.)) - side + (hair - .5) * .9, flame = smoothstep(.0, .12, lick) * smoothstep(.25, .6, fine + hair * .4) * exp(-(age - ${COMET_FLIES.toFixed(2)}) * 1.1);
  float standA = max(max(shaft, vane), flame), standT = mix(.34 + .7 * flame + .3 * hair, .1 + .5 * hair * hair + .3 * vane, max(shaft, vane) * (1. - flame * .7));
  a = mix(flyA, standA, held); t = mix(flyT, standT, held); float ate = gone * 1.25 - noise2(vec2(s * 9. + seed, v * 3.)) * .8 - (1. - s) * .2; t += .4 * smoothstep(-.15, 0., ate); a *= smoothstep(.12, 0., ate);`,
};

const CLOUD_IN = 1.6;
export const CLOUD_OUT = 11;
/** Burulan bulutun kızgın karnı: üst üste iki kat, ortadaki göz ışır. `grow` gözden dışa açılır, `phase` gözün parıltısı. */
export const emberCloud = (): Figure => {
  const sheet = new Sheet();
  for (const [seed, lift, size] of [[0, 1.3, 1], [1, 0, 0.8]] as const) sheet.grid(20, 84, seed, 0, (s, v, out) => { const turn = v * Math.PI, r = (CLOUD_IN + (CLOUD_OUT - CLOUD_IN) * s) * size; out.set(Math.cos(turn) * r, lift + 1.8 * (1 - s) ** 2, Math.sin(turn) * r); });
  return new Figure(sheet.build(), {
    paint: 'fire', order: 11, solid: false,
    shape: /* glsl */ `float r0 = length(p.xz); vec2 way = p.xz / r0; float turn = r0 * .34 - uTime * .55, cs = cos(turn), sn = sin(turn); vec2 roll = mat2(cs, sn, -sn, cs) * way; float puff = noise2(roll * 2.4 + aRun.z * 5.) * .6 + noise2(roll * 5.5 + r0 * .4) * .4; p.y -= (puff - .3) * 2.2 * smoothstep(0., .3, aRun.x) * smoothstep(1., .7, aRun.x); p.xz *= .35 + .65 * g;`,
    skin: /* glsl */ `
  float r = length(vLocal.xz); vec2 way = vLocal.xz / max(r, .01); float turn = r * .34 - uTime * .55, cs = cos(turn), sn = sin(turn); vec2 roll = mat2(cs, sn, -sn, cs) * way;
  vec2 q = roll * (2.2 + r * .32); float lump = noise2(q * 1.3 + seed * 7.), curl = noise2(q * 3. + lump * 2.2 + seed), dab = noise2(vec2(atan(roll.y, abs(roll.x)) * 9. + lump * 5., r * 3.4)), hair = noise2(q * 9. + curl * 3.);
  float belly = lump * .55 + curl * .45, vein = smoothstep(.09, .0, abs(belly - .47)) , eye0 = exp(-s * 4.2);
  t = .06 + .3 * belly * belly + .16 * (hair - .5) + .14 * (dab - .5) + .55 * vein * (.35 + .65 * (1. - s)) + eye0 * (.42 + .5 * uPhase) + .22 * uFlash * (1. - s);
  float edge = (1. - s) * 1.5 + (lump - .5) * 1.5 + (curl - .5) * .7 + (hair - .5) * .25; a = smoothstep(.12, .42, edge) * smoothstep(0., .12, s + (hair - .5) * .06) * smoothstep(0., .25, uGrow * 1.25 - s) * (seed > .5 ? .9 : 1.);`,
  });
};

/** Dev ok: ucu kökende, gövdesi +y'de */
export const GREAT_LONG = 10.5;
const HEAD_LONG = 2.7;
const VANE_FROM = 6.9;
const VANE_TO = 10.2;
export const greatArrow = (): Figure => {
  const sheet = new Sheet();
  sheet.grid(26, 14, 0, 0, (s, v, out) => { const r = 0.13 * (1 + 0.12 * Math.sin(s * 40)); out.set(Math.cos(v * Math.PI) * r, 1.6 + s * (GREAT_LONG - 1.6), Math.sin(v * Math.PI) * r); });
  // temren: önce genişler, omuzdan geriye kıvrılan iki çengelle biter
  for (const turn of [0, Math.PI / 2]) sheet.grid(22, 12, 1, 0, (s, v, out) => { const wide = 0.86 * Math.sin(Math.min(1, s * 1.18) * Math.PI * 0.62) ** 1.3, back = Math.abs(v) ** 1.6 * 0.95 * s, x = v * wide, z = 0.16 * (1 - Math.abs(v)) * Math.sin(s * Math.PI); out.set(x * Math.cos(turn) + z * Math.sin(turn), s * HEAD_LONG * 0.78 + back, x * Math.sin(turn) - z * Math.cos(turn)); });
  for (let i = 0; i < 3; i++) { const turn = (i / 3) * Math.PI * 2 + 0.5; sheet.grid(30, 8, 2 + i, 0, (s, v, out) => { const k = (v + 1) / 2, wide = 1.25 * Math.sin(Math.PI * Math.min(1, s * 0.82 + 0.05)) ** 0.7, r = 0.1 + k * wide, bow = turn + 0.35 * k * k; out.set(Math.cos(bow) * r, VANE_FROM + s * (VANE_TO - VANE_FROM) + k * 1.1, Math.sin(bow) * r); }); }
  return new Figure(sheet.build(), {
    paint: 'fire', order: 12, solid: true,
    skin: /* glsl */ `
  float y = vLocal.y, hair = noise2(vec2(v * 6. + seed * 5., y * 3. - uTime * 1.5)), fine = noise2(vec2(v * 17. + seed, y * 11.)), heat = noise2(vec2(y * .9 - uTime * 1.8, seed + v));
  if (seed < .5) { float wind = fract(y * 1.3 + v * .5), cord = smoothstep(.0, .2, wind) * smoothstep(.55, .3, wind); t = .06 + .3 * hair * hair + .5 * cord * heat + .3 * rim; }
  else if (seed < 1.5) { float edge = abs(v), ridge = smoothstep(.1, .0, edge), chip = smoothstep(.62, .8, fine); t = .14 + .22 * fine + .75 * smoothstep(.55, 1., edge + (hair - .5) * .25) + .4 * ridge * heat + .16 * chip + .3 * (1. - s) ; }
  else { float k = v * .5 + .5, barb = fract((s * 1.0 - k * .16) * 34. + (hair - .5) * .5), split = noise2(vec2(floor((s - k * .16) * 11.), seed)), torn = 1. - k - .32 * step(.62, split) * smoothstep(.2, 1., barb) - (fine - .5) * .16; a = smoothstep(.0, .06, torn); if (a < .4) discard; t = .26 + .55 * k * heat + .3 * smoothstep(.3, .0, barb) + .3 * (fine - .5) + .5 * exp(-k * 9.); }
  t += uFlash * .5 + .25 * uPhase * heat;`,
  });
};
