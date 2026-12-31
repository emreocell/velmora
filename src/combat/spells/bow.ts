/** Yayın ortak nişanı: hedefi bulur, çizgiye dik eksenleri verir. Büyüler `fire/`, `frost/`, `wind/`, `storm/`, `grand/` altındadır. */
import * as THREE from 'three';
import type { Combatant } from '../../contracts';
import type { Act } from '../act';

const CHEST = 1.35;
/** Okun hedefi ararken baktığı çevre, m */
const SEEK = 1.2;
/** En uzun düşmanın boyu, m: ayağı uzakta kalan bossun gövdesi de aranır */
const TALLEST = 14;
const UP = new THREE.Vector3(0, 1, 0);

export interface Shot { from: THREE.Vector3; to: THREE.Vector3; way: THREE.Vector3; length: number; unit: Combatant | null }
/** Nişan: noktaya en yakın düşmanın gövdesi; yoksa noktanın kendisi. */
export const aim = (a: Act): Shot => {
  const from = a.origin.clone().addScaledVector(a.dir, 0.5); from.y += CHEST; const to = a.target.clone(); let unit: Combatant | null = null, best = SEEK;
  for (const team of ['enemy', 'neutral'] as const) for (const u of a.ctx.combat.query(a.target, SEEK + TALLEST, team, [])) { const d = Math.max(0, Math.hypot(u.position.x - to.x, to.y - Math.min(Math.max(to.y, u.position.y), u.position.y + u.height), u.position.z - to.z) - u.radius); if (d < best && a.sees(from, u)) { best = d; unit = u; } }
  if (unit) { const up = to.y - unit.position.y, h = unit.height; to.copy(unit.position); to.y += up < h * 0.15 ? h * 0.6 : Math.min(up, h * 0.92); } else to.y = Math.max(to.y, a.ground(to.x, to.z) + 0.08);
  const way = to.clone().sub(from), length = way.length(); return { from, to, way: way.divideScalar(length), length, unit };
};
/** Çizgiye dik iki eksen. */
export const across = (way: THREE.Vector3, side: THREE.Vector3, top: THREE.Vector3): void => { side.crossVectors(way, UP).normalize(); top.crossVectors(side, way); };
