/** Modelde işaretli olmayan küçük yerler: baca ağızları ve gece ışıyan pencereler (parçanın kendi ölçüsünde). */
import type { RegionId } from '../../contracts';
import { partInfo, type Vec } from './parts';
import { toWorld } from './plan';
import type { LampSpot, Placed, Smoke } from './types';

const CHIMNEY: Record<string, readonly [Vec, size: number]> = {
  'koy2/ev': [[2.85, 7.6, 0.55], 1], 'koy2/kucuk': [[2.9, 7.85, -0.92], 0.9], 'koy2/atolye': [[3.75, 8.6, -0.2], 1.25], 'koy2/han': [[3.25, 9.8, -0.1], 1.05],
  'koy/su-degirmeni': [[1.5, 5.8, -0.7], 0.9],
  'koy3/koy-dukkan': [[-1.77, 9.1, 0.6], 0.9],
  'koy/firin': [[0.45, 2.9, -0.5], 0.8], 'bolge/ashcrown/ocak': [[0, 1.4, 0], 1.3],
};
/** Elde kurulmuş yapıların camları: ortası ve yarıçapı. Gece cam kendisi ışır, büyükleri uzaktan da parlar. */
export const PANES: Record<string, readonly (readonly [...Vec, radius: number])[]> = {
  'koy2/ev': [[-2.1, 1.9, 2.64, 0.5], [-1.6, 4.75, 3.8, 0.55], [2.25, 4.7, 2.46, 0.3], [1.8, 3.9, -2.41, 0.42], [-3, 3.9, -3.49, 0.4], [-4.1, 4.2, -2, 0.45], [-4.08, 4.2, 1.45, 0.45], [-4.19, 1.75, -0.75, 0.5]],
  'koy2/kucuk': [[-1, 2.75, 3.04, 0.95], [0, 2, -3.03, 0.85], [-3.48, 2, 0, 0.85], [3.5, 2, 0, 0.85]],
  'koy2/atolye': [[-3.5, 3.2, 2.79, 0.55], [2.75, 5.65, 2.41, 0.42], [3, 2.45, -2.73, 0.5], [-3, 2.45, -2.73, 0.5], [-5.34, 2.45, 0, 0.55]],
  'koy2/han': [[-2.35, 2.3, 3.26, 0.5], [-2.4, 5.5, 3.46, 0.42], [0.35, 5.5, 3.47, 0.75], [2.75, 5.5, 3.46, 0.42], [-2.1, 7.45, 3.65, 0.35], [-0.2, 7.5, 3.09, 0.32], [2.05, 7.4, 3.09, 0.32], [3.78, 5, 1.85, 0.42], [1.4, 2.15, -3.11, 0.5], [-2, 2.15, -3.11, 0.5], [2.4, 5.25, -3.41, 0.42], [0, 5.2, -3.42, 0.7], [-2.4, 5.25, -3.41, 0.42], [-3.48, 2.15, -1.25, 0.5], [-3.58, 2.15, 1.7, 0.5], [-3.78, 5.25, -2.6, 0.42], [-3.79, 5.2, 0.05, 0.7], [-3.78, 5.25, 2.4, 0.42]],
  'koy2/degirmen': [[-0.05, 2.8, 3.5, 0.42], [-1.4, 5.65, 3.03, 0.42], [2.65, 7.25, 1.88, 0.32], [3.24, 2.55, -1.7, 0.42], [2.98, 5.65, 1.5, 0.42], [-1.05, 2.4, -3.53, 0.42], [1.5, 5.6, -2.98, 0.42], [-2, 7.2, -2.47, 0.32], [-3.66, 2.4, 0.1, 0.42], [-3.12, 5.6, -1.2, 0.42]],
  'koy3/koy-ev': [[-2.43, 2.16, 2.65, 0.42], [0.5, 2.15, 2.64, 0.42], [-2.07, 2.12, -2.85, 0.38], [-3.21, 2.12, 1.27, 0.38], [-3.21, 2.12, -1.33, 0.38], [-1.03, 4.17, -2.83, 0.32]],
};
const SEEN_PANE = 0.42, PANE_HALO = 0.16;
const WINDOWS: Record<string, readonly Vec[]> = {
  'koy/ev-konak': [[-1.9, 1.5, 2.8], [2, 1.5, 2.8], [-1.3, 3.9, 2.9], [1.4, 3.9, 2.9]],
  'koy/su-degirmeni': [[-1.6, 1.5, 2.8], [1.9, 1.5, 2.8], [0, 3.8, 2.8]],
  'koy3/koy-dukkan': [[-1, 2, 1], [0.3, 5.1, 2]], 'koy3/dis-ev': [[-3.75, 8.86, 0.3], [3.65, 9, 0.2], [1.15, 6.36, 4.7], [-1.9, 6.47, 2.9]],
  'bolge/froststrait/gemi-1': [[0, 4.4, -4.3]],
};
/** Atölyenin ocağı modelde de parlar; ışığı bu payla kısılır. */
const HEARTH = 'koy2/atolye', HEARTH_POWER = 0.6;
const FIRES: Record<string, Vec> = { [HEARTH]: [3.25, 2.25, 1.05], 'koy/firin': [0, 1.15, 1.1], 'koy/mabet': [0, 1.8, 0] };
/** Yapının kendi fenerleri; camın parıltısı modeldedir. */
const PORCH_LIGHT = 0.3;
const LANTERNS: Record<string, readonly Vec[]> = { 'koy2/han': [[-0.96, 2.5, 3.8], [2.01, 2.5, 3.8]], 'koy2/degirmen': [[3.7, 3.2, 2.1]], 'koy3/koy-ev': [[1.92, 3.9, -1.95]], 'koy3/koy-dukkan': [[-5.08, 2.3, 2.28], [2.65, 2.3, 2.65], [-1.24, 2.2, -4.7]] };
const COLOR = { fire: '#ff8a3a', lantern: '#ffc065', window: '#ffab52', beacon: '#ffe2a0' } as const, POWER = { fire: 1.35, lantern: 1, window: 0.5, beacon: 2.4 } as const;

const lift = (p: Placed, [x, y, z]: Vec): Vec => { const [u, v] = toWorld(p, x, z); return [u, p.y + y * p.scale[1], v]; };
const BY_DAY = { fire: 0.55, lantern: 0.12, window: 0, beacon: 0.25 } as const;
/** Gölgesi derin bölgelerde fener gündüz de yanar. */
const GLOOM: Partial<Record<RegionId, number>> = { rootlibrary: 0.7, froststrait: 0.45, ashcrown: 0.4 };

export function lampsOf(p: Placed, region: RegionId): LampSpot[] {
  const lamp = (kind: LampSpot['kind'], [x, y, z]: Vec, power: number = POWER[kind]): LampSpot => ({ x, y, z, kind, color: COLOR[kind], power, day: Math.max(BY_DAY[kind], GLOOM[region] ?? 0) });
  const out: LampSpot[] = [], fire = FIRES[p.part];
  if (fire) out.push(lamp('fire', lift(p, fire), p.part === HEARTH ? HEARTH_POWER : undefined));
  for (const [x, y, z, r] of PANES[p.part] ?? []) if (r >= SEEN_PANE) out.push(lamp('window', lift(p, [x, y, z]), PANE_HALO));
  for (const at of WINDOWS[p.part] ?? []) out.push(lamp('window', lift(p, at)));
  for (const at of LANTERNS[p.part] ?? []) out.push(lamp('lantern', lift(p, at), PORCH_LIGHT));
  for (const at of partInfo(p.part).lights) out.push(lamp(p.part.endsWith('ocak') ? 'fire' : p.part.endsWith('deniz-feneri') ? 'beacon' : 'lantern', lift(p, at)));
  return out;
}

export function smokeOf(p: Placed): Smoke & { y: number } | null {
  const c = CHIMNEY[p.part]; if (!c) return null;
  const [x, y, z] = lift(p, c[0]);
  return { x, y, z, up: 0, size: c[1] };
}
