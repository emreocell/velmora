/** Yolların ve köprülerin geçtiği yerler: nalın ve ayağın sesi, atın yoldaki ek hızı bundan okunur. */
import { BRIDGES, ROAD_LINES } from '../../world/layout';

/** Basılan yüzey; ses adı `step_` ve `hoof_` önüne gelir. */
export type Surface = 'grass' | 'soil' | 'stone' | 'wood' | 'snow' | 'sand' | 'water';

/** Bir kare bu kadar metredir. */
const CELL = 3, SPAN = 4096, BRIDGE_CELL = 1;
const cellOf = (x: number, z: number, cell: number): number => Math.round(x / cell) * SPAN + Math.round(z / cell);
const strip = (into: Set<number>, cell: number, ax: number, az: number, bx: number, bz: number, width: number): void => {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / cell) * 2 || 1, half = Math.ceil(width / 2 / cell);
  for (let k = 0; k <= steps; k++) for (let u = -half; u <= half; u++) for (let v = -half; v <= half; v++) into.add(cellOf(ax + ((bx - ax) * k) / steps + u * cell, az + ((bz - az) * k) / steps + v * cell, cell));
};
const paved = new Set<number>(), planked = new Set<number>();
for (const { width, pts } of ROAD_LINES) for (let i = 1; i < pts.length; i++) strip(paved, CELL, pts[i - 1]![0]!, pts[i - 1]![1]!, pts[i]![0]!, pts[i]![1]!, width);
for (const { kind, a, b, width } of BRIDGES) if (kind !== 'stone') strip(planked, BRIDGE_CELL, a[0], a[2], b[0], b[2], width);

export const onRoad = (x: number, z: number): boolean => paved.has(cellOf(x, z, CELL));
/** Tahta ya da ip köprünün üstü. */
export const onPlanks = (x: number, z: number): boolean => planked.has(cellOf(x, z, BRIDGE_CELL));
