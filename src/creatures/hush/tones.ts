/** Suskun'un öğrendiği elemente göre renkleri: derin su, ışık alan su, çekirdeğin ışığı. */
import { Color } from 'three';
import type { Element } from '../../contracts';

export interface Tone { deep: Color; water: Color; glow: Color }
const tone = (deep: [number, number, number], water: [number, number, number], glow: [number, number, number]): Tone => ({ deep: new Color(...deep), water: new Color(...water), glow: new Color(...glow) });
export const TONES: Record<Element | 'none', Tone> = {
  none: tone([0.016, 0.085, 0.085], [0.13, 0.4, 0.34], [0.42, 0.95, 0.82]),
  fire: tone([0.055, 0.022, 0.016], [0.34, 0.13, 0.06], [1.6, 0.42, 0.08]),
  frost: tone([0.016, 0.095, 0.1], [0.2, 0.5, 0.47], [0.4, 0.86, 1.25]),
  wind: tone([0.014, 0.1, 0.05], [0.22, 0.52, 0.24], [0.7, 1.45, 0.4]),
  storm: tone([0.05, 0.022, 0.12], [0.3, 0.17, 0.52], [1.5, 0.92, 0.42]),
};
/** Gölgelendiricideki etki payları bu sıradadır. */
export const KINDS: readonly Element[] = ['fire', 'frost', 'wind', 'storm'];
