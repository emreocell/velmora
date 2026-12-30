/** Buzdan Çan'ın parçaları: oymalı, içi görünen dev çan ve her çalışta genişleyen ses halkası. */
import { Figure, Sheet } from './figure';

/** Askı noktası kökendir; ağız -BELL_HIGH'dadır, m */
export const BELL_HIGH = 6.3;
export const BELL_MOUTH = 3.25;
const LOOP = 0.75;
/** Çan kesiti: yukarıdan ağza yarıçapın payı */
const PROFILE = [0.02, 0.2, 0.36, 0.43, 0.46, 0.485, 0.51, 0.54, 0.58, 0.64, 0.73, 0.86, 1] as const;
const radius = (s: number): number => { const x = Math.min(s, 0.9999) * (PROFILE.length - 1), i = Math.floor(x), k = x - i, a = PROFILE[Math.max(0, i - 1)]!, b = PROFILE[i]!, c = PROFILE[i + 1]!, d = PROFILE[Math.min(PROFILE.length - 1, i + 2)]!; return BELL_MOUTH * (b + 0.5 * k * (c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)))); };

/** `grow` tepeden ağza dondurur; `flash` çınlama; `phase` çatlağın yayılması; `gone` dağılma. Önce arka yarı, sonra ön yarı çizilir (+x öndür). */
export const iceBell = (): Figure => {
  const sheet = new Sheet(), half = (front: number) => (s: number, v: number, out: { set(x: number, y: number, z: number): unknown }): void => { const a = v * Math.PI * 0.5 + (front > 0 ? 0 : Math.PI), r = radius(s); out.set(Math.cos(a) * r, -LOOP - s * (BELL_HIGH - LOOP) - 0.25 * Math.max(0, s - 0.96) * 25 * 0.12, Math.sin(a) * r); };
  sheet.grid(64, 40, 0, (s) => s * 0.6, half(-1));
  sheet.grid(12, 40, 1, 0.6, (s, v, out) => { const a = v * Math.PI, w = s * Math.PI * 2, r = BELL_MOUTH + 0.14 * Math.cos(w); out.set(Math.cos(a) * r, -BELL_HIGH + 0.16 * Math.sin(w), Math.sin(a) * r); }); // kalın dudak
  for (const turn of [0, Math.PI / 2]) sheet.grid(8, 20, 2, 0, (s, v, out) => { const a = ((v + 1) / 2) * Math.PI, w = s * Math.PI * 2, r = 0.62 + 0.13 * Math.cos(w), x = Math.cos(a) * r, z = 0.13 * Math.sin(w); out.set(x * Math.cos(turn) + z * Math.sin(turn), -LOOP - 0.05 + Math.sin(a) * r * 1.15, x * Math.sin(turn) - z * Math.cos(turn)); }); // askı halkaları
  sheet.grid(64, 40, 3, (s) => s * 0.6, half(1));
  return new Figure(sheet.build(), {
    paint: 'ice', order: 15, solid: false,
    shape: /* glsl */ `p.xz *= (.7 + .3 * g) * (1. + uGone * uGone * .5 * (.6 + noise2(p.xy * 1.3))); p.y -= uGone * uGone * 1.6 * noise2(p.zy * .9 + 3.);`,
    skin: /* glsl */ `
  bool wall = seed < .5 || seed > 2.5; float ang = atan(vLocal.z, vLocal.x), rad = length(vLocal.xz), h0 = 0., h1 = 0., inkd = 0.; vec2 q = vec2(ang * 2.2, vLocal.y);
  if (wall) for (int k = 0; k < 2; k++) { // oyma: iki örneğin farkı kabartmanın ışığını verir
    float x = ang + float(k) * .012, y = s + float(k) * .006, col = x * 1.27324 + .5, cell = fract(col) - .5; vec2 d = vec2(cell * rad * .785, (y - .47) * 5.55); float r = length(d), ph = atan(d.y, d.x), rose = .3 + .3 * abs(cos(ph * 3.));
    float star = smoothstep(.055, .015, abs(r - rose)) + smoothstep(.05, .015, abs(r - .74)) * .8 + smoothstep(.045, .01, abs(sin(ph * 3. + 1.5708)) * r) * step(r, .68) * step(.1, r) + smoothstep(.1, .06, r);
    float cords = 0.; cords = max(cords, smoothstep(.011, .004, abs(y - .27))); cords = max(cords, smoothstep(.007, .002, abs(y - .295))); cords = max(cords, smoothstep(.011, .004, abs(y - .66))); cords = max(cords, smoothstep(.006, .002, abs(y - .685))); cords = max(cords, smoothstep(.012, .004, abs(y - .915)));
    float leafCell = abs(fract(x * 3.8197) - .5), kk = (y - .7) / .19, leaf = kk > 0. && kk < 1. ? smoothstep(.05, .015, abs(leafCell - .43 * sqrt(1. - kk))) + smoothstep(.04, .01, leafCell) * (1. - kk) * .7 : 0.; float up = (y - .08) / .17, fan = up > 0. && up < 1. ? smoothstep(.05, .015, abs(abs(fract(x * 2.5465) - .5) - .45 * sqrt(up))) : 0.;
    float h = clamp(star + cords + leaf + fan, 0., 1.); if (k == 0) h0 = h; else h1 = h;
    inkd = max(step(r, rose) * (.55 + .45 * r / rose), max(kk > 0. && kk < 1. ? step(leafCell, .43 * sqrt(1. - kk)) * (1. - .7 * kk) : 0., step(.915, y) * .8)); // dolu kabartmalar: buzlu cam
  }
  float emboss = h0 - h1, frost = noise2(q * vec2(1.6, .7) + 4.) * .6 + noise2(q * vec2(5., 2.4)) * .4, hair = noise2(q * vec2(14., 2.5)), dab = noise2(q * vec2(6., 19.)), split = crack(q * .75 + (frost - .5) * .7), reach0 = uPhase * 7. - distance(vLocal, vec3(1.9, -4.6, .6)), line = smoothstep(.055, .008, split) * smoothstep(-.2, .5, reach0);
  float lip = wall ? smoothstep(.93, 1., s) : 1., edge = smoothstep(.35, 1., 1. - near), snow = wall ? smoothstep(.17, .0, s + (hair - .5) * .08) : 0.;
  t = .2 + .22 * frost + .14 * (hair - .5) + .14 * (dab - .5) + .42 * edge + .3 * h0 + .5 * emboss + .4 * lip * (.5 + hair * .6) + .5 * snow + .55 * line + .2 * inkd * (.4 + hair) + uFlash * .16 * (h0 + edge) - .1 * smoothstep(.3, .7, noise2(q * vec2(.9, .5) + 9.));
  a = .3 + .3 * smoothstep(.45, .8, frost) + .3 * inkd + .55 * edge + .4 * h0 + .5 * lip + .6 * snow + .6 * line; if (seed > 2.5) a *= .82; if (seed < .5) { t *= .72; a *= .9; } if (!wall) a = .92; a = min(a, .95) * smoothstep(0., .08, g0);`.replaceAll('g0', 'clamp((uGrow - vRun.w) / .3, 0., 1.)'),
  });
};

/** Göze dönük, iç içe üç fırça halkası; `grow` yarıçapı açar. */
export const TOLL_REACH = 10;
export const tollRing = (): Figure => {
  const sheet = new Sheet(); for (let i = 0; i < 3; i++) sheet.grid(120, 3, i, i * 0.12, (s, v, out) => { const a = s * Math.PI * 2; out.set(Math.cos(a) * (1 + v * 0.001), Math.sin(a) * (1 + v * 0.001), v); });
  return new Figure(sheet.build(), {
    paint: 'ice', order: 13, solid: false,
    shape: /* glsl */ `float open = 1. - pow(1. - g, 2.2), wide = (.75 - aRun.z * .18) * (1. - .55 * open), w0 = p.z, r1 = mix(2.6, ${TOLL_REACH.toFixed(1)} - aRun.z * 1.1, open) + w0 * wide * (.35 + .65 * noise2(p.xy * 2.3 + aRun.z * 7.)); p = vec3(p.xy * r1, 0.);`,
    skin: /* glsl */ `
  float open = clamp((uGrow - vRun.w) / (1. - vRun.w), 0., 1.), turn = s * 6.28318; vec2 way = vec2(cos(turn), sin(turn)); float dash = noise2(way * 2.6 + seed * 5.), hair = noise2(vec2(v * 7. + seed, dash * 6.) + way * 5.), body = 1. - abs(v) + (hair - .5) * .9;
  a = smoothstep(.1, .45, body) * smoothstep(.28, .5, dash) * smoothstep(0., .08, open) * pow(1. - open, 1.2); t = .45 + .5 * body * (1. - open * .5) + .3 * (hair - .5);`,
  });
};
