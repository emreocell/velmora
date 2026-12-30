/** Kayıttan dönen oyuncunun ayak bastığı yer. Harita kayıttan sonra değişmiş olabilir: su, uçurum ve bulut denizi yerine en yakın düz ve kuru toprağa bırakır. */
import { Vector3 } from 'three';
import type { SolidField, Terrain } from '../../contracts';
import { CLOUD_LEVEL, REGIONS, WORLD_HALF } from './plan';

interface Spot { x: number; z: number }
type Land = Pick<Terrain, 'heightAt' | 'waterAt' | 'normalAt'>;

/** Ayakta durulan en dik zeminin normali, ıslanmadan basılan derinlik (m), arama halkalarının arası ve erimi (m). */
const LEVEL = 0.86, WADE = 0.15, RING = 4, REACH = 60, DIRECTIONS = 16;
const normal = new Vector3(), teeth = REGIONS.find((r) => r.id === 'windteeth')!;
const inClouds = (x: number, y: number, z: number): boolean => y < CLOUD_LEVEL && Math.hypot((x - teeth.x) / teeth.rx, (z - teeth.z) / teeth.rz) < 1;

export function standable(land: Land, solids: Pick<SolidField, 'topAt'>, { x, z }: Spot): boolean {
  if (Math.max(Math.abs(x), Math.abs(z)) > WORLD_HALF) return false;
  const ground = land.heightAt(x, z);
  // Köprü, güverte ve kat: altındaki su ya da boşluk önemsizdir.
  if (solids.topAt(x, z, Infinity) > Math.max(ground, land.waterAt(x, z))) return true;
  return ground > land.waterAt(x, z) - WADE && !inClouds(x, ground, z) && land.normalAt(x, z, normal).y > LEVEL;
}

/** Yer uygunsa kendisi, değilse yakınındaki ilk uygun yer, o da yoksa `havens`in en yakını. */
export function arrival<S extends Spot>(land: Land, solids: Pick<SolidField, 'topAt'>, at: S, havens: readonly Spot[]): S {
  if (standable(land, solids, at)) return at;
  for (let r = RING; r <= REACH; r += RING) for (let k = 0; k < DIRECTIONS; k++) {
    const a = (k / DIRECTIONS) * Math.PI * 2, near = { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r };
    if (standable(land, solids, near)) return { ...at, ...near };
  }
  const { x, z } = havens.reduce((a, b) => (Math.hypot(b.x - at.x, b.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? b : a));
  return { ...at, x, z };
}
