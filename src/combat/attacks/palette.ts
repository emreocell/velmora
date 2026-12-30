/** Yüklü saldırıların ışığı: ak özden aleve, alevden mürekkebe. Doğrusal değerler; 1 üstü ışımaya girer. */
import * as THREE from 'three';
import type { Element } from '../../contracts';
import type { Act, Stage } from '../act';

export interface Tone { core: THREE.Color; gold: THREE.Color; flame: THREE.Color; ink: THREE.Color; lamp: THREE.Color }
/** Silahın kademesi */
export type Rank = 1 | 2 | 3 | 4;
export const RANKS: readonly Rank[] = [1, 2, 3, 4];
const rgb = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);

const GOLD: Tone = { core: rgb(1.4, 0.93, 0.38), gold: rgb(0.78, 0.26, 0.022), flame: rgb(0.36, 0.055, 0.006), ink: rgb(0.03, 0.01, 0.011), lamp: rgb(1, 0.5, 0.16) };
const TONES: Record<Element, Tone> = {
  fire: { core: rgb(1.55, 0.85, 0.3), gold: rgb(0.9, 0.2, 0.02), flame: rgb(0.42, 0.035, 0.008), ink: rgb(0.035, 0.008, 0.01), lamp: rgb(1, 0.36, 0.1) },
  frost: { core: rgb(1, 1.35, 1.55), gold: rgb(0.16, 0.55, 0.95), flame: rgb(0.03, 0.12, 0.45), ink: rgb(0.01, 0.016, 0.055), lamp: rgb(0.45, 0.75, 1) },
  wind: { core: rgb(1.2, 1.35, 0.7), gold: rgb(0.42, 0.68, 0.14), flame: rgb(0.07, 0.22, 0.07), ink: rgb(0.01, 0.024, 0.016), lamp: rgb(0.75, 1, 0.45) },
  storm: { core: rgb(1.35, 1.1, 1.6), gold: rgb(0.52, 0.22, 1.05), flame: rgb(0.17, 0.045, 0.5), ink: rgb(0.02, 0.008, 0.045), lamp: rgb(0.65, 0.45, 1) },
};
/** Silah işlendikçe ışığı: saman ve çelik · altın · inci ve gül bakırı · gece moru üstünde altın */
const RANK_TONES: Record<Rank, Tone> = {
  1: { core: rgb(1.36, 0.9, 0.38), gold: rgb(0.74, 0.28, 0.04), flame: rgb(0.28, 0.075, 0.016), ink: rgb(0.034, 0.018, 0.013), lamp: rgb(1, 0.68, 0.36) },
  2: GOLD,
  3: { core: rgb(1.42, 0.94, 0.49), gold: rgb(0.94, 0.3, 0.075), flame: rgb(0.52, 0.075, 0.075), ink: rgb(0.013, 0.012, 0.044), lamp: rgb(1, 0.6, 0.38) },
  4: { core: rgb(1.4, 1, 0.48), gold: rgb(0.86, 0.34, 0.08), flame: rgb(0.17, 0.04, 0.32), ink: rgb(0.014, 0.009, 0.055), lamp: rgb(0.95, 0.56, 0.5) },
};
/** Sahnenin kendi tonu: element sindikçe bütün parçaları birlikte değişir */
const worn = new WeakMap<Act, Tone>();
const tinged = new WeakSet<Act>();
/** Kademenin rengini giydirilmiş sahne. */
export const ranked = (rank: Rank, stage: Stage): Stage => (a) => { const t = RANK_TONES[rank]; worn.set(a, { core: t.core.clone(), gold: t.gold.clone(), flame: t.flame.clone(), ink: t.ink.clone(), lamp: t.lamp.clone() }); return stage(a); };
/** Hedefte bekleyen elementin vuruşa sinen payı: öz altın kalır, kenarlar boyanır; her yere eşit sinse altınla mavi ağarır */
const TINGE = { core: 0, gold: 0.04, flame: 0.5, ink: 0.7, lamp: 0.35 } as const;
/** İlk değen element boyar; kalabalıkta renkler çamurlaşmaz. */
export const tinge = (a: Act, element: Element): void => { const own = worn.get(a), by = TONES[element]; if (!own || tinged.has(a)) return; tinged.add(a); for (const k of ['core', 'gold', 'flame', 'ink', 'lamp'] as const) own[k].lerp(by[k], TINGE[k]); };

/** Kademeli sahnede kendi tonu, büyüde satırın öğesi, ötekilerde altın. */
export const toneOf = (a: Act): Tone => { const { element } = a.num; return worn.get(a) ?? (element ? TONES[element as Element] : GOLD); };

/** Gölgelendiricilerin ortak renk değişkenleri; malzeme başına bir takım. */
export const toneUniforms = (): Record<'uCore' | 'uGold' | 'uFlame' | 'uInk', THREE.IUniform<THREE.Color>> => ({ uCore: { value: new THREE.Color() }, uGold: { value: new THREE.Color() }, uFlame: { value: new THREE.Color() }, uInk: { value: new THREE.Color() } });
/** Renkler tona bağlanır, kopyalanmaz. */
export const dye = (u: Record<string, THREE.IUniform>, t: Tone): void => { u.uCore!.value = t.core; u.uGold!.value = t.gold; u.uFlame!.value = t.flame; u.uInk!.value = t.ink; };

/** Isıdan renge: 0 alev kenarı, 1 ak öz */
export const HEAT = /* glsl */ `
uniform vec3 uCore, uGold, uFlame, uInk;
vec3 heat(float h) { return h < .5 ? mix(uFlame, uGold, h * 2.) : mix(uGold, uCore, h * 2. - 1.); }
`;
