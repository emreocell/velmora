/** Sahaya konan siperler: tek listeden hem hakemin katıları hem görüntünün taşları çıkar. Resim bilmez. */
import type { Solid } from '../../contracts';

/** `column` kırık sütun, `wall` baştan bele inen yıkık duvar, `ledge` bel hizasında örgü, `arch` geçilen sivri kemer, `drum` yatık sütun, `slab` dikili anıt taş, `lying` yatık anıt taş. */
export type StandKind = 'column' | 'wall' | 'ledge' | 'arch' | 'drum' | 'slab' | 'lying';
export interface Stand { readonly kind: StandKind; readonly x: number; readonly z: number; /** Radyan. */ readonly yaw: number }

/** Parçanın kendi ölçüsünde kutu: yarı en ve derinlik içinde, alt ve üst, m. */
type Box = readonly [x0: number, x1: number, z0: number, z1: number, y0: number, y1: number];
/** Gövdenin altı toprağa bu kadar iner, m. */
const ROOT = 1.2;
export const COLUMN = { radius: 0.95, tall: 6 } as const;
export const LEDGE = { half: 2.2, thick: 0.42, tall: 1.1 } as const;
export const DRUM = { half: 2.3, radius: 0.72 } as const;
export const SLAB = { half: 1.25, thick: 0.5, tall: 4.6 } as const;
export const LYING = { half: 2.7, thick: 0.95, tall: 1.25 } as const;
const BOXES: Record<Exclude<StandKind, 'column'>, readonly Box[]> = {
  wall: [[-3, -1, -0.45, 0.45, 0, 2.7], [-1, 1.2, -0.45, 0.45, 0, 1.5], [1.2, 2.9, -0.45, 0.45, 0, 0.7]],
  arch: [[-2.5, -1.6, -0.6, 0.6, 0, 4.2], [1.6, 2.5, -0.6, 0.6, 0, 4.2], [-1.7, 1.7, -0.4, 0.4, 5.4, 7.3]],
  ledge: [[-LEDGE.half, LEDGE.half, -LEDGE.thick, LEDGE.thick, 0, LEDGE.tall]],
  drum: [[-DRUM.half, DRUM.half, -DRUM.radius, DRUM.radius, 0, DRUM.radius * 1.8]],
  slab: [[-SLAB.half, SLAB.half, -SLAB.thick, SLAB.thick, 0, SLAB.tall]],
  lying: [[-LYING.half, LYING.half, -LYING.thick, LYING.thick, 0, LYING.tall]],
};

export const stand = (kind: StandKind, x: number, z: number, degrees = 0): Stand => ({ kind, x, z, yaw: (degrees * Math.PI) / 180 });
/** Merkezin çevresinde yarım dönüş: iki oyuncu aynı sahayı görür. */
export const paired = (list: readonly Stand[]): Stand[] => list.flatMap((s) => [s, { ...s, x: -s.x, z: -s.z, yaw: s.yaw + Math.PI }]);

export const standSolids = (list: readonly Stand[], heightAt: (x: number, z: number) => number): Solid[] => list.flatMap(({ kind, x, z, yaw }): Solid[] => {
  const y = heightAt(x, z); if (kind === 'column') return [{ x, z, bottom: y - ROOT, top: y + COLUMN.tall, radius: COLUMN.radius }];
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return BOXES[kind].map(([x0, x1, z0, z1, y0, y1]) => { const u = (x0 + x1) / 2, v = (z0 + z1) / 2; return { x: x + u * c + v * s, z: z - u * s + v * c, bottom: y + (y0 > 0 ? y0 : -ROOT), top: y + y1, halfX: (x1 - x0) / 2, halfZ: (z1 - z0) / 2, yaw }; });
});
