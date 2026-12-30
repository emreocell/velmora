/// <reference types="node" />
/** Testlerin ortak dünyası: oyunun indirdiği dosyalardan, ekran kartı olmadan kurulur. */
import { readFileSync } from 'node:fs';
import type { Rng } from '../../contracts';
import { HeightField } from '../terrain/field';
import { unpack } from '../terrain/packed';
import { makeOverlay } from '../water/ice';

export const FILES = ['public/world/yukseklik.bin', 'public/world/haritalar.bin'] as const;
export const readData = (path: string): ArrayBuffer => new Uint8Array(readFileSync(path)).buffer;

export const seeded = (seed: number): Rng => {
  let s = seed >>> 0; const next = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  return { next, range: (a, b) => a + (b - a) * next(), fork: (label) => seeded([...label].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), seed ^ 0x9e3779b9)) };
};

/** Buz örtüsü takılı arazi. */
export async function testField(seed = 1): Promise<HeightField> {
  const field = new HeightField(await unpack(readData(FILES[0]))); field.overlay = makeOverlay(field, seeded(seed)).overlay;
  return field;
}
