/** Uzun Kış'ın ağacı: gövdeden sürgüne dallanan buz tüpleri, uçlarında kırağı yelpazeleri ve sarkıtlar. Dal dal büyür. */
import * as THREE from 'three';
import type { Rng } from '../../../contracts';
import { createRng } from '../../../core/rng';
import { TAU } from '../../kit';
import { Figure, Sheet } from './figure';

export const TREE_HIGH = 14;
/** Dal kuşakları gövdeden sürgüne: çatal sayısı, boy (m), kesit, boğum, dışa açılma (rad) */
const FORKS = [
  { n: 1, length: 4, sides: 12, rows: 14, spread: 0 },
  { n: 7, length: 6.4, sides: 9, rows: 12, spread: 1.12 },
  { n: 4, length: 3.9, sides: 6, rows: 8, spread: 0.8 },
  { n: 4, length: 2.2, sides: 4, rows: 5, spread: 0.95 },
] as const;
const BASE_RADIUS = 1.05;
const SEED = 4127;
/** Yüzey türleri: `vRun.z` bu eşiğin üstündeyse kırağı yelpazesi, iki katının üstündeyse sarkıt */
const FROND = 100;
const UP = new THREE.Vector3(0, 1, 0);

/** Hedef ağacın -x yanındadır: önüne sarkan dal ve yelpaze yoktur, m */
const CLEAR = { from: -1.5, half: 2.8, high: 7 } as const;
const veils = (at: THREE.Vector3): boolean => at.x < CLEAR.from && Math.abs(at.z) < CLEAR.half && at.y < CLEAR.high;

interface Limb { from: THREE.Vector3; way: THREE.Vector3; length: number; radius: number; level: number; born: number }

const grown = (): THREE.BufferGeometry => {
  const sheet = new Sheet(), rng: Rng = createRng(SEED), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), stack: Limb[] = [{ from: new THREE.Vector3(0, -0.4, 0), way: new THREE.Vector3(0.08, 1, 0).normalize(), length: FORKS[0].length, radius: BASE_RADIUS, level: 0, born: 0 }];
  const frond = (at: THREE.Vector3, way: THREE.Vector3, size: number, born: number): void => { // iki çapraz yelpaze: her yandan dolu görünür
    for (let i = 0; i < 2; i++) { const across = new THREE.Vector3().crossVectors(way, v0.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1))).normalize().multiplyScalar(size * 0.62), from = at.clone().addScaledVector(way, -size * 0.12), along = way.clone().multiplyScalar(size); sheet.grid(3, 2, FROND + rng.range(0, 60), born, (s, v, out) => { out.copy(from).addScaledVector(along, s).addScaledVector(across, v * (0.35 + 0.65 * s)); out.y -= size * 0.3 * s * s; }); }
  };
  const icicle = (at: THREE.Vector3, length: number, born: number): void => { const w = 0.035 + length * 0.035, x = at.x, y = at.y, z = at.z; sheet.grid(4, 4, FROND * 2 + rng.range(0, 60), born, (s, v, out) => out.set(x + Math.cos(v * Math.PI) * w * (1 - s), y - s * length, z + Math.sin(v * Math.PI) * w * (1 - s))); };
  while (stack.length) {
    const b = stack.pop()!, form = FORKS[b.level]!, bend = new THREE.Vector3(rng.range(-1, 1), 0, rng.range(-1, 1)).multiplyScalar(b.length * 0.16), droop = b.level > 1 ? -0.34 * b.length : b.level ? -0.02 * b.length : 0, tip = b.level === 3 ? 0.12 : 0.58, seed = rng.range(0, 40), last = b.level === FORKS.length - 1;
    const line = (s: number, out: THREE.Vector3): THREE.Vector3 => { out.copy(b.from).addScaledVector(b.way, b.length * s).addScaledVector(bend, Math.sin(s * Math.PI * 1.3) * (b.level ? 1 : 0.7)); out.y += droop * s * s; return out; };
    const born = (s: number): number => b.born + s * 0.24, thick = (s: number): number => b.radius * (1 + (tip - 1) * s) * (b.level ? 1 + 0.35 * Math.exp(-s * 9) : 1 + 1.25 * Math.exp(-s * 7));
    sheet.grid(form.rows, form.sides, seed, born, (s, v, out) => {
      line(s, out); line(Math.min(1, s + 0.03), v1); line(Math.max(0, s - 0.03), v0); v1.sub(v0).normalize(); side.crossVectors(v1, Math.abs(v1.y) > 0.9 ? v0.set(1, 0, 0) : UP).normalize(); up.crossVectors(side, v1); const turn = v * Math.PI, knot = 1 + (b.level < 2 ? 0.2 * Math.sin(turn * 5 + s * 4 + seed) * (1 - s * 0.5) + 0.1 * Math.sin(s * 23 + seed) : 0);
      out.addScaledVector(side, Math.cos(turn) * thick(s) * knot).addScaledVector(up, Math.sin(turn) * thick(s) * knot);
    });
    const next = FORKS[b.level + 1], roll = rng.range(0, TAU);
    if (next) for (let i = 0; i < next.n; i++) {
      const s = b.level ? 0.4 + (0.6 * (i + 1)) / next.n : rng.range(0.78, 1), at = line(s, new THREE.Vector3()), way = b.way.clone(), axis = new THREE.Vector3().crossVectors(b.way, Math.abs(b.way.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize().applyAxisAngle(b.way, roll + (i / next.n) * TAU + rng.range(-0.3, 0.3)); way.applyAxisAngle(axis, next.spread * rng.range(0.6, 1.15)); if (b.level) way.y += 0.12; way.normalize();
      if (b.level && veils(v0.copy(at).addScaledVector(way, next.length))) continue;
      stack.push({ from: at, way, length: next.length * rng.range(0.75, 1.2) * (b.level ? 1 : 1.05), radius: Math.max(0.03, thick(s) * (b.level ? 0.62 : 0.6)), level: b.level + 1, born: born(s) });
    }
    if (b.level >= 2) for (let i = last ? 0 : 1; i < 3; i++) { const s = 0.45 + i * 0.27; line(s, v1); if (veils(v1)) continue; frond(v1.clone(), b.way.clone().addScaledVector(UP, rng.range(-0.3, 0.3)).normalize(), rng.range(1.1, 2.1), Math.min(0.95, born(s))); }
    if (b.level && !last) for (let i = 0; i < 5; i++) { const s = rng.range(0.25, 1); line(s, v1).y -= thick(s) * 0.7; icicle(v1.clone(), rng.range(0.4, 1.7), Math.min(0.95, born(s) + 0.08)); }
  }
  return sheet.build();
};

/** `grow` 0..1 dallanma; `phase` 0..1 kırağının açması; `flash` çınlama. */
export const frostTree = (): Figure => new Figure(grown(), {
  paint: 'ice', order: 10, solid: true,
  shape: /* glsl */ `if (aRun.z > ${FROND}.) p.xz += vec2(sin(uTime * 1.3 + aRun.z), cos(uTime * 1.1 + aRun.z * 2.)) * .05 * (aRun.z < ${FROND * 2}. ? aRun.x : 0.);`,
  skin: /* glsl */ `
  float born = vRun.w, high = clamp(vLocal.y / ${TREE_HIGH}., 0., 1.), sunny = max(dot(n, uSunDir), 0.), fresh = smoothstep(.12, .0, uGrow - born); if (uGrow < born + .001) discard;
  if (seed < ${FROND}.) {
    vec2 q = vec2(v * 3.2 + seed, vLocal.y * .5 + s * 2.); float bend = noise2(q * .7) - .5, bark = noise2(vec2(v * 7. + bend * 5. + seed, s * 5. + bend)), hair = noise2(vec2(v * 26. + bark * 5., s * 13.)), split = crack(vec2(v * 2.4 + bend, s * 4. + seed)), line = smoothstep(.09, .01, split) * smoothstep(.35, .7, bark), snow = smoothstep(.25, .6, n.y + (hair - .5) * .6);
    t = .12 + .34 * bark * bark + .2 * (hair - .5) + .26 * rim + .4 * line + .16 * sunny + .12 * high; t = mix(t, .8 + .3 * (hair - .3) + .2 * sunny, snow * .85);
  } else if (seed < ${FROND * 2}.) {
    float lane = abs(v), slant = s * 9. - lane * 3.4, barb = noise2(vec2(slant * 1.3, sign(v) * 5. + seed)), comb = abs(fract(slant + seed) - .5), fine = abs(fract(slant * 2.7 + barb) - .5), open = clamp(uPhase * 1.5 - s * .5, 0., 1.), edge = (1. - s * s) * .95 * open * (.55 + .7 * barb);
    float f = min(edge - lane, max(max(.3 - comb, .05 * step(fine, .3)), .09 - lane)); a = smoothstep(.0, .03, f) * step(.02, open); if (a < .4) discard; a = 1.;
    t = .52 + .3 * (1. - lane) * smoothstep(.02, .22, f) + .4 * (barb - .5) + .34 * high + .2 * sunny - .24 * smoothstep(.4, 1., s) * (1. - high) + .22 * fract(seed * .37) - .1;
  } else { if (uPhase < .3) discard; t = .44 + .5 * rim + .3 * (1. - s) + .2 * noise2(vec2(v * 3., s * 9. + seed)); }
  t += fresh * .55;`,
});
