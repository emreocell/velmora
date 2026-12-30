/** Elementsiz vuruşların ortak fırçası: kesik katları, değen yerin parıltısı, boşa giden vuruşun esintisi. */
import * as THREE from 'three';
import type { Combatant } from '../../contracts';
import type { Particles } from '../../fx/particles/particles';
import { strokeSpec, type Strokes } from '../../fx/strokes';
import type { Act } from '../act';
import { MOTE, TAU, motes, strokes } from '../kit';

export const UP = new THREE.Vector3(0, 1, 0);
export const ink = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
/** Günün son ışığı: 0.4 kuru toprak, 1 yanan altın. Akşam pozu parlaktır; 1.3 üstü ekranda aklaşır. */
export const gilt = (k: number): THREE.Color => ink(k, 0.56 * k, 0.21 * k);
const p = new THREE.Vector3();
const q = new THREE.Vector3();
const side = new THREE.Vector3();
const top = new THREE.Vector3();

/** Sahne kurulurken bir kez alınır; sonradan alınan parça ekran kartında takılma yapar. */
export interface Paint { brush: Strokes; dust: Particles }
export const paint = (a: Act): Paint => ({ brush: strokes(a), dust: motes(a) });

const BLADE = strokeSpec({ flat: 1 });
/** Bir kesiğin üç katı: arkada mor gölge, üstünde çelik, dışta ince güneş kenarı */
const LAYERS = [
  { grow: -0.25, width: 0.75, delay: 0.022, hold: 0, fade: 0.2, glow: 0, ink: new THREE.Color('#35202f'), edge: new THREE.Color('#6b4540') },
  { grow: 0, width: 0.42, delay: 0.004, hold: 0.01, fade: 0.16, glow: 0, ink: new THREE.Color('#7d5a44'), edge: ink(0.5, 0.33, 0.17) },
  { grow: 0.08, width: 0.09, delay: 0, hold: 0.02, fade: 0.13, glow: 0.2, ink: gilt(0.7), edge: ink(1.15, 0.8, 0.42) },
] as const;
/** `linger` asılı kalma ve silinme süresini uzatır. */
export interface Swing { r0: number; r1: number; from: number; sweep: number; draw: number; wide: number; linger?: number; delay?: number }

/** Yayı üç kat boyar; `x`, `y` yayın düzlemi. */
export const swing = ({ brush }: Paint, center: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, s: Swing): void => {
  const { linger = 1, delay = 0 } = s; BLADE.center.copy(center); BLADE.x.copy(x).normalize(); BLADE.y.copy(y).normalize();
  for (const { grow, width, ...layer } of LAYERS) brush.add(Object.assign(BLADE, layer, { r0: s.r0 + grow, r1: s.r1 + grow, from: s.from, sweep: s.sweep, draw: s.draw, width: width * s.wide, delay: layer.delay + delay, hold: layer.hold * linger, fade: layer.fade * linger }));
};

const SMEAR = strokeSpec({ sweep: 0, draw: 0.035, hold: 0.025, fade: 0.14, ink: gilt(0.75), edge: ink(1.3, 0.9, 0.46), glow: 0.3 });
const SPLAT = strokeSpec({ sweep: 0, draw: 0.06, hold: 0.02, fade: 0.24, ink: new THREE.Color('#3a2230'), edge: gilt(0.34), glow: 0 });
const SMEARS = 5;
const SPLATS = 7;
/** Boyanın vuruş yönüne açıldığı koni, yarım açı tanjantı */
const CONE = 0.95;
/** Değen vuruş: boya vuruşun gittiği yana saçılır; birkaç yanan kıl, altında koyu sıçrama. `size` m. */
export const flare = (a: Act, { brush }: Paint, at: THREE.Vector3, way: THREE.Vector3, size: number): void => {
  const { rng } = a; side.crossVectors(way, UP); if (side.lengthSq() < 0.01) side.copy(a.right); side.normalize(); top.crossVectors(side, way).normalize();
  for (let i = 0; i < SMEARS + SPLATS; i++) {
    const dark = i >= SMEARS, m = dark ? SPLAT : SMEAR, s = i * 2.4 + rng.range(-0.5, 0.5), open = CONE * rng.range(0.15, dark ? 1.5 : 0.9), long = size * rng.range(0.5, 1.5) * (dark ? 1.15 : 0.85);
    m.x.copy(way).addScaledVector(side, Math.cos(s) * open).addScaledVector(top, Math.sin(s) * open).normalize(); m.y.copy(UP); m.center.copy(at).addScaledVector(m.x, size * rng.range(-0.2, 0.35)).addScaledVector(side, size * rng.range(-0.22, 0.22)).addScaledVector(top, size * rng.range(-0.22, 0.22)); brush.add(Object.assign(m, { r0: long, r1: rng.range(-0.12, 0.12) * long, width: size * rng.range(0.04, dark ? 0.15 : 0.11) }));
  }
};

const NICK = strokeSpec({ sweep: 0, draw: 0.03, hold: 0.03, fade: 0.13, ink: gilt(0.8), edge: ink(1.35, 1, 0.56), glow: 0.3 });
/** Çeliğin değdiği yer: kesik yönünde tek ince çizgi, parıltı ve kopan parçalar. */
export const nick = (a: Act, paints: Paint, u: Combatant, way: THREE.Vector3, weight: number): void => {
  const { brush, dust } = paints, { rng } = a; q.copy(u.position).addScaledVector(a.dir, -u.radius * 0.7).setY(u.position.y + u.height * rng.range(0.5, 0.68));
  for (const k of [1, 0.55]) { NICK.x.copy(way).applyAxisAngle(a.dir, k < 1 ? 0.5 : 0); NICK.y.copy(UP); NICK.center.copy(q).addScaledVector(NICK.x, -0.8 * k * weight); brush.add(Object.assign(NICK, { r0: 1.6 * k * weight, r1: 0.04, width: 0.1 * k * weight, delay: k < 1 ? 0.02 : 0 })); }
  flare(a, paints, q, way, 0.55 * weight);
  for (let i = 0; i < a.count(10 * weight * weight); i++) { const v = rng.range(2, 7) * weight; MOTE.ash.roll = rng.range(0, TAU); dust.fling(MOTE.ash, q.x, q.y, q.z, way.x * v + rng.range(-1.5, 1.5), way.y * v + rng.range(0, 3), way.z * v + rng.range(-1.5, 1.5), rng.range(0.3, 0.8)); }
};

const GASP = strokeSpec({ draw: 0.14, hold: 0, fade: 0.26, flat: 1, ink: new THREE.Color('#6e5a5e'), edge: new THREE.Color('#9a8268'), glow: 0 });
/** Boşa giden vuruş: çelik yok, yalnız kesiğin ardından süzülen iki kuru hava teli. */
export const gasp = (a: Act, { brush }: Paint, center: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, s: Swing): void => {
  GASP.center.copy(center); GASP.x.copy(x).normalize(); GASP.y.copy(y).normalize();
  for (let i = 0; i < 2; i++) brush.add(Object.assign(GASP, { r0: s.r0 * (0.8 + i * 0.28), r1: s.r1 * (0.86 + i * 0.3), from: s.from + s.sweep * 0.45, sweep: s.sweep * 0.75, width: 0.06 - i * 0.02, delay: i * 0.03, rise: a.rng.range(-0.12, 0.12) }));
};

/** Vuruşun altında yatan otun tozu. */
export const breath = (a: Act, { dust }: Paint, n: number, v: number, reach = 2.2): void => {
  const { rng } = a;
  for (let i = 0; i < a.count(n); i++) { const s = rng.range(-1, 1); a.spot(rng.range(1, reach), s * reach * 0.72, p); MOTE.dust.roll = s * 4; MOTE.dust.alpha = 0.26; dust.fling(MOTE.dust, p.x, p.y + 0.15, p.z, a.dir.x * v + a.right.x * s * v, 0.4, a.dir.z * v + a.right.z * s * v, rng.range(0.4, 0.8)); } MOTE.dust.alpha = 0.45;
};
/** Noktadan çevreye saçılan sap ve kuru toprak. */
export const scatter = (a: Act, { dust }: Paint, at: THREE.Vector3, n: number, v: number): void => {
  const { rng } = a;
  for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), k = rng.range(0.3, 1) * v; MOTE.straw.roll = s; MOTE.straw.size = rng.range(0.16, 0.42); dust.fling(MOTE.straw, at.x, at.y + 0.2, at.z, Math.cos(s) * k, rng.range(0.4, 1.3) * v, Math.sin(s) * k, rng.range(0.6, 1.3)); } MOTE.straw.size = 0.4;
};
