/** Öğle Güneşi'nin gövdesi: göze dönük küre (önce arka, sonra ön yarısı) ve çevresinde dalgalı ışınlardan taç. */
import * as THREE from 'three';
import { Figure, Sheet } from './figure';

export const SUN_RADIUS = 6.2;
/** Tacın dışı, güneşin yarıçapına oranla */
const CORONA = 1.95;
const RAYS = 18;

const globe = (): THREE.BufferGeometry => {
  const half = (front: number) => (s: number, v: number, out: THREE.Vector3): void => { const turn = s * Math.PI * 2, tilt = ((v + 1) / 2) * Math.PI * 0.5; out.set(Math.cos(turn) * Math.sin(tilt), Math.sin(turn) * Math.sin(tilt), front * Math.cos(tilt)).multiplyScalar(SUN_RADIUS); };
  return new Sheet().grid(56, 12, 0, 0, half(-1)).grid(56, 12, 1, 0, half(1)).build();
};
/** `grow`: tutulmadan aydınlığa; `phase`: ön yüz ortadan kenara açılır, içi görünür. */
export const sunCore = (): Figure => new Figure(globe(), {
  paint: 'fire', order: 13, solid: false,
  skin: /* glsl */ `
  vec2 d = vLocal.xy / ${SUN_RADIUS.toFixed(1)}; float r = length(d); vec2 q = d * (1.6 + r * r * 1.5) + seed * 3.; vec2 flow = vec2(noise2(q * 1.4 + uTime * .22), noise2(q * 1.4 + 7. - uTime * .18)) - .5; q += flow * 1.5;
  float grain = crack(q * 2.6 + uTime * .1), swirl = noise2(q * vec2(2.2, 6.) + uTime * .3), hair = noise2(q * vec2(9., 24.)), dab = noise2(vec2(q.x * 17. + flow.x * 6., q.y * 48.)), limb = sqrt(max(1. - r * r, 0.)), edge = smoothstep(.9, .985, r + (dab - .5) * .06);
  t = .34 + .3 * limb + .4 * (swirl - .5) + .34 * (hair - .5) + .36 * (dab - .5) - .2 * smoothstep(.16, .02, grain) * swirl + .14 * smoothstep(.62, .8, swirl); t = mix(t, .95, edge * .75);
  float lit = smoothstep(-.12, .12, uGrow * 1.3 - .12 - (1. - r) + (swirl - .5) * .25); t = mix(.05 + .1 * hair + .9 * edge, t, lit);
  if (seed > .5) a = 1. - smoothstep(-.1, .12, uPhase * 1.25 - r + (swirl - .5) * .34) ; else { t = mix(t, t * .72 + .2 * r * r, uPhase); a = .97; } a *= smoothstep(0., .04, uGrow) * smoothstep(1.005, .95, r + (dab - .5) * .09 + (hair - .5) * .05);`,
});
/** Taç, kenarın altından başlar */
const UNDER = 0.86;
const ring = (): THREE.BufferGeometry => new Sheet().grid(96, 6, 2, 0, (s, v, out) => { const turn = s * Math.PI * 2, r = SUN_RADIUS * (UNDER + ((v + 1) / 2) * (CORONA - UNDER)); out.set(Math.cos(turn) * r, Math.sin(turn) * r, 0); }).build();
/** `grow` ışınları uzatır. */
export const sunCorona = (): Figure => new Figure(ring(), {
  paint: 'fire', order: 12, solid: false,
  skin: /* glsl */ `
  float k = v * .5 + .5, turn = s * ${RAYS.toFixed(1)}; vec2 way = normalize(vLocal.xy); float gust = noise2(way * 3.2 + vec2(0., uTime * .5)), bend = sin(k * 7. - uTime * 3.2 + gust * 5.) * .16 * smoothstep(0., .5, k) + (gust - .5) * .5 * k;
  float at = turn + bend, id = mod(floor(at), ${RAYS.toFixed(1)}), lane = fract(at) - .5, big = mod(id, 2.), tall = (big > .5 ? .95 : .55) * (.72 + .28 * sin(id * 5.3 + uTime * 1.4)) * uGrow, hair = noise2(vec2(lane * 17. + id * 9., k * 5. - uTime * 2.6)), dash = noise2(vec2(lane * 42. + id * 5., k * 11. - uTime * 3.4));
  float f = (big > .5 ? .5 : .36) * (1. - k / max(tall, .01)) - abs(lane) + (hair - .5) * .16 * k + (dash - .5) * .1; float skirt = .1 + .12 * gust - k; f = max(f, skirt * 1.4); a = smoothstep(.0, .03, f) * smoothstep(0., .06, uGrow);
  t = .3 + .55 * smoothstep(.0, .3, f) * (1. - k) + .36 * (hair - .5) + .3 * (dash - .5) + .4 * exp(-k * 7.) + .16 * smoothstep(.16, .05, f) * smoothstep(.04, .08, f); t *= smoothstep(-.01, .09, f) * .85 + .15;`,
});
