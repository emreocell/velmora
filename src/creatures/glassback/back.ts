/** Camsırt'ın yürünen sırtı: derinin üst yüzü bir yükseklik ızgarasına dökülür; aynı ızgara taşıyan güverteyi ve iten silindirleri verir. */
import type { Solid } from '../../contracts';

export interface Relief { readonly heights: Float32Array; readonly x: number; readonly z: number; readonly width: number; readonly depth: number }

const CELL = 0.3;
/** Bu eğimden dik yüzde yürünmez. */
const STEEP = 1.7;
const POST = 0.55, POST_GAP = 0.8, POST_BASE = -3, /** Alçak yüzgeç ucu engel olmaz, üstüne basılır. */ POST_LEAST = 0.45;
const NONE = -Infinity;

/** `corners`: ardışık üçgenler, model uzayında xyz. */
export function reliefOf(corners: ArrayLike<number>): Relief {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < corners.length; i += 3) { x0 = Math.min(x0, corners[i]!); x1 = Math.max(x1, corners[i]!); z0 = Math.min(z0, corners[i + 2]!); z1 = Math.max(z1, corners[i + 2]!); }
  const width = Math.ceil((x1 - x0) / CELL) + 2, depth = Math.ceil((z1 - z0) / CELL) + 2, heights = new Float32Array(width * depth).fill(NONE);
  for (let i = 0; i < corners.length; i += 9) {
    const ax = (corners[i]! - x0) / CELL, ay = corners[i + 1]!, az = (corners[i + 2]! - z0) / CELL, bx = (corners[i + 3]! - x0) / CELL, by = corners[i + 4]!, bz = (corners[i + 5]! - z0) / CELL, cx = (corners[i + 6]! - x0) / CELL, cy = corners[i + 7]!, cz = (corners[i + 8]! - z0) / CELL;
    // Yalnız göğe bakan yüz taşır.
    const area = (bz - az) * (cx - ax) - (bx - ax) * (cz - az); if (area <= 1e-9) continue;
    for (let j = Math.ceil(Math.min(az, bz, cz)); j <= Math.max(az, bz, cz); j++) for (let k = Math.ceil(Math.min(ax, bx, cx)); k <= Math.max(ax, bx, cx); k++) {
      const u = ((cx - k) * (bz - j) - (cz - j) * (bx - k)) / area, v = ((ax - k) * (cz - j) - (az - j) * (cx - k)) / area, w = 1 - u - v;
      if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
      const at = j * width + k; heights[at] = Math.max(heights[at]!, u * ay + v * by + w * cy);
    }
  }
  return { heights, x: x0, z: z0, width, depth };
}

/** Yüzeyin yüksekliği; dışında -Infinity. */
export function reliefAt(r: Relief, x: number, z: number): number {
  const u = (x - r.x) / CELL, v = (z - r.z) / CELL, i = Math.floor(u), j = Math.floor(v);
  if (i < 0 || j < 0 || i >= r.width - 1 || j >= r.depth - 1) return NONE;
  const a = j * r.width + i, h = r.heights, p = h[a]!, q = h[a + 1]!, s = h[a + r.width]!, t = h[a + r.width + 1]!, f = u - i, g = v - j;
  return Math.min(p, q, s, t) === NONE ? NONE : (p * (1 - f) + q * f) * (1 - g) + (s * (1 - f) + t * f) * g;
}

/** Yürünen yüzey: dik yüzde taşımaz. */
export function footholdAt(r: Relief, x: number, z: number): number {
  const y = reliefAt(r, x, z); if (y === NONE) return NONE;
  const dx = reliefAt(r, x + CELL, z) - reliefAt(r, x - CELL, z), dz = reliefAt(r, x, z + CELL) - reliefAt(r, x, z - CELL);
  return Number.isFinite(dx + dz) && Math.hypot(dx, dz) > STEEP * CELL * 2 ? NONE : y;
}

/** Gövdeyi dolduran silindirler. Tepesi ayak izindeki en alçak yüzeydir: sırtta yürüyeni itmez, yandan geleni durdurur. */
export function postsOf(r: Relief): Solid[] {
  const out: Solid[] = [];
  for (let z = r.z; z < r.z + r.depth * CELL; z += POST_GAP) for (let x = r.x; x < r.x + r.width * CELL; x += POST_GAP) {
    let top = reliefAt(r, x, z);
    for (let i = 0; i < 8; i++) top = Math.min(top, reliefAt(r, x + Math.cos(i * Math.PI / 4) * POST, z + Math.sin(i * Math.PI / 4) * POST));
    if (top > POST_LEAST) out.push({ x, z, radius: POST, bottom: POST_BASE, top });
  }
  return out;
}
