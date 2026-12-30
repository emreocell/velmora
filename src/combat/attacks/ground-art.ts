/** Kademelere özel yer resimleri; `sigil` diskinde çizilir. */

/** `rays` phase: yıldız yarığın açılan payı 0..1; `seal` phase: mührün açıklığı 0..1; `night` phase: gece gölünün yarıçap payı 0..1 */
export type GroundArt = 'rays' | 'seal' | 'night';

export const GROUND_ART: Record<GroundArt, string> = {
  rays: /* glsl */ `
  float N = 7., a = atan(vP.y, vP.x) + (noise2(vec2(r * .9, uSeed)) - .5) * .5 + (abs(fract(r * .6 + uSeed) - .5) - .25) * .28, u = a * N / 6.28318, cell = mod(floor(u + .5), N), g = hash21(vec2(cell, uSeed)), off = (fract(u + .5) - .5 + (g - .5) * .35) * 6.28318 / N;
  float reach = uEdge * (.55 + .42 * g), x = r / reach, y = abs(sin(off)) * r, front = uPhase * 1.05, along = smoothstep(front, front - .06, x), taper = pow(max(1. - x, 0.), .75);
  float wide = (.06 + .5 * taper * smoothstep(0., .25, x + .1)) * (.6 + .8 * noise2(vec2(r * 2.1, cell + uSeed))), gash = smoothstep(wide, wide * .5, y), side = noise2(vec2(r * 2.4 + y, cell * 3.)), limb = noise2(vec2(r * 6. - y * 2., cell * 5.));
  float burn = exp(-max(y - wide, 0.) / (.14 + .75 * side * side)) * (.35 + limb) * (1. - .75 * gash), lit = exp(-y * 1.1) * .22 * step(x, 1.), cold = smoothstep(1., .5, uPower);
  float h = gash * (1.35 - .5 * smoothstep(0., wide, y)) + burn * .8 + lit; h *= along; col = heat(clamp(h * mix(.85, .42, cold), 0., 1.)) * min(h, 1.3); cover = clamp(gash + burn * .7 + lit * .4, 0., 1.) * along;
  col = mix(col, uInk * gash * along, gash * smoothstep(wide * .9, wide * .3, y) * (.2 + .75 * cold)); float rim = smoothstep(.09, 0., abs(y - wide * 1.8 - side * .25)) * smoothstep(.5, .72, limb) * along * step(x, .95); col = mix(col, uInk, rim * .8); cover = max(cover, rim * .8);`,
  seal: /* glsl */ `
  float open = max(uPhase, .02) * uEdge * .94, turn = uTime * .5 + uSeed; vec2 w = vP + (vec2(noise2(vP * 1.7 + uSeed), noise2(vP * 1.7 - uSeed)) - .5) * .22; vec2 P = w / open; float R = length(P), dry = noise2(vP * 5.5 + uSeed) * .6 + noise2(vP * 15.) * .4, px = 1. / open, ring = 0., glow = 0.;
  #define LINE(d, w) { float e = abs(d); ring += smoothstep(w * px, w * px * .25, e + (dry - .5) * .05 * px * 2.) * (.55 + .6 * dry); glow += exp(-e * open * 2.6) * .16; }
  LINE(R - .97, .11) LINE(R - .88, .05) LINE(R - .5, .07) LINE(R - .2, .09)
  for (int i = 0; i < 2; i++) { float f = float(i), b = turn * (1. - 2. * f) + f * .52, c = cos(b), s = sin(b); vec2 q = mat2(c, -s, s, c) * P; float k = atan(q.y, q.x), n = 2.0944, l = cos(mod(k + n * .5, n) - n * .5) * R; if (R < .9) LINE(l - .44, .065) } // ters dönen iki üçgen
  float k = atan(P.y, P.x) - turn * .4, t = k * 24. / 6.28318, cell = floor(t), rune = hash21(vec2(cell, uSeed)), bar = abs(fract(t) - .5); ring += smoothstep(.36, .2, bar + (dry - .5) * .4) * step(.89, R) * step(R, .89 + .07 * rune) * .9; // kenarda okunmaz yazı
  float six = (fract((atan(P.y, P.x) + turn * .3) * 6. / 6.28318) - .5) * 6.28318 / 6.; vec2 o = R * vec2(cos(six), sin(six)) - vec2(.69, 0.); LINE(length(o) - .1, .05) ring += smoothstep(.05, .02, length(o)) * .9;
  float gone = smoothstep(.75, .15, uPower), keep = smoothstep(gone - .1, gone + .15, dry + .1), wash = exp(-R * R * 1.6) * .12 * step(R, 1.) + smoothstep(.12, 0., abs(R - .93)) * .16;
  float h = (ring * (.5 + .6 * dry) + glow) * keep + wash; col = heat(clamp(h * .85, 0., 1.)) * min(h * 1.1, 1.25); cover = clamp(ring * .75 * keep + glow * .3 + wash, 0., 1.) * smoothstep(uEdge, uEdge * .97, r); col *= smoothstep(uEdge, uEdge * .97, r);`,
  night: /* glsl */ `
  float R = uPhase * uEdge * .9, wob = (noise2(way * 2.4 + uSeed) - .5) * .28 * R + (noise2(way * 8. + r * .4) - .5) * .5, d = R + wob * min(uPhase * 2., 1.) - r, lick = noise2(way * 21. + r * 1.4);
  float pool = smoothstep(-.05, .55, d + (lick - .5) * .5), rim = smoothstep(.42, 0., abs(d - .1 + (lick - .5) * .35)) * smoothstep(.25, .6, noise2(way * 4. + uSeed)), cloud = fbm2(vP * .55 + uTime * .06 + uSeed), veil = fbm2(vP * 1.3 - uTime * .1);
  vec2 g = vP * 1.5 + uSeed, c = floor(g), j = fract(g) - .25 - .5 * hash22(c); float n = hash21(c + 3.), tw = .6 + .4 * sin(uTime * (3. + n * 5.) + n * 40.), size = .35 + .65 * n * n, star = step(.45, n) * (smoothstep(.11 * size, 0., length(j)) + smoothstep(.62 * size, .0, sqrt(abs(j.x)) + sqrt(abs(j.y))) * 1.2) * tw, orbit = 0.;
  for (int i = 0; i < 3; i++) { float f = float(i), at = R * (.34 + f * .21), w = atan(vP.y, vP.x) + uTime * (.5 - .3 * f) * (mod(f, 2.) * 2. - 1.) + f * 2.1; vec2 bead = r * vec2(cos(w), sin(w)) - vec2(at, 0.); orbit += smoothstep(.055, .015, abs(r - at + (cloud - .5) * .12)) * smoothstep(.2, .5, noise2(way * 3. + f * 5.)) * .55 + smoothstep(.16, .06, length(bead)) * 1.4 + exp(-length(bead) * 6.) * .4; } // altınla çizilmiş yörüngeler
  vec2 g2 = vP * 4.; float dust = step(.86, hash21(floor(g2) + uSeed)) * smoothstep(.3, .05, length(fract(g2) - .5)) * .6;
  col = (uInk * 1.3 + uFlame * smoothstep(.45, .85, cloud * .7 + veil * .3) * .42 + uGold * (smoothstep(.62, .8, veil) * .14 + orbit) + uCore * (star + dust + orbit * .35)) * pool; cover = pool * .93;
  float h = rim * (.45 + .6 * lick); col += heat(clamp(h, 0., 1.)) * h; cover = clamp(cover + rim * .6, 0., 1.);`,
};
