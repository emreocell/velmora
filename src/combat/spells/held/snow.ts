/** Üst buz yeteneklerinin taneleri: gölgede de ışıyan pul, kırık ve tipi çizgisi, yumuşak buz tozu. */
import * as THREE from 'three';
import { particleSpec } from '../../../fx/particles/particles';
import { MOTE } from '../../kit';

const tone = (r: number, g: number, b: number): THREE.Color => new THREE.Color(r, g, b);
export const SNOW = {
  flake: particleSpec({ ...MOTE.flake, color: tone(0.8, 1, 1.35), glow: 1 }),
  shard: particleSpec({ ...MOTE.chip, color: tone(0.5, 0.95, 1.4), glow: 1, gravity: 8 }),
  streak: particleSpec({ ...MOTE.sleet, color: tone(0.7, 0.85, 1.15), glow: 1, stretch: 0.05 }),
  mist: particleSpec({ ...MOTE.rime, color: tone(1.5, 1.6, 1.95), alpha: 0.32 }),
} as const;
