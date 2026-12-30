/** Hedefe doğrudan gidilemiyorsa önce varılacak yer: dereyi geçiren köprü ya da yukarı taşıyan hava akımı. */
import type { Localized } from '../contracts';
import { t } from '../story/types';
import { BRIDGES, RIVER_LINES } from '../world/layout';
import { CURRENT_LINES } from '../world/layout/currents';

export interface Stop { x: number; y: number; z: number; name: Localized }
interface Flat { x: number; z: number }

const BRIDGE = t('Köprü', 'Bridge'), CURRENT = t('Hava akımı', 'Air current');
/** Köprünün başına bu kadar yaklaşan artık karşıya bakar, m. */
const AT_BRIDGE = 6, DECK = 1.2;
/** Akım önerisi: tırmanış, hedefe kalan yatay yol, akım ucunun hedeften sapması, m. */
const CLIMB = 70, CLOSE = 420, OVER = 160, BESIDE = 60;
/** Akımın içinde sayılmak için yarıçapın katı. */
const RIDING = 1.4;
const STRIDE = 6;

const gap = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);
const side = (ax: number, az: number, bx: number, bz: number, px: number, pz: number): number => Math.sign((bx - ax) * (pz - az) - (bz - az) * (px - ax));
/** Doğru parçası dereyi tek sayıda kesiyorsa karşı kıyıya geçer. */
const crosses = (a: Flat, b: Flat, pts: readonly number[][]): boolean => {
  let odd = false;
  for (let i = 1; i < pts.length; i++) {
    const [px, pz] = pts[i - 1] as [number, number], [qx, qz] = pts[i] as [number, number];
    if (side(a.x, a.z, b.x, b.z, px, pz) !== side(a.x, a.z, b.x, b.z, qx, qz) && side(px, pz, qx, qz, a.x, a.z) !== side(px, pz, qx, qz, b.x, b.z)) odd = !odd;
  }
  return odd;
};
const offSegment = (p: Flat, a: Flat, b: Flat): number => {
  const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
};

interface Crossing { river: number; a: Flat; b: Flat; width: number }
const CROSSINGS: Crossing[] = BRIDGES.flatMap(({ a: [ax, , az], b: [bx, , bz], width }) => {
  const a = { x: ax, z: az }, b = { x: bx, z: bz }, river = RIVER_LINES.findIndex((r) => crosses(a, b, r.pts));
  return river < 0 ? [] : [{ river, a, b, width }];
});

/** Yürüyen oyuncunun önündeki dere için en kısa dolanışlı köprü. `ground` durağın yüksekliğini verir. */
export function bridgeTo(from: Flat, goal: Flat, ground: (x: number, z: number) => number): Stop | null {
  let best: Flat | null = null, least = Infinity;
  for (let r = 0; r < RIVER_LINES.length; r++) {
    if (!crosses(from, goal, RIVER_LINES[r]!.pts)) continue;
    for (const c of CROSSINGS) {
      if (c.river !== r) continue;
      const flip = crosses(from, c.a, RIVER_LINES[r]!.pts), near = flip ? c.b : c.a, far = flip ? c.a : c.b, way = gap(from, near) + gap(near, far) + gap(far, goal);
      if (way >= least) continue;
      least = way;
      best = gap(from, near) < AT_BRIDGE || offSegment(from, near, far) < c.width ? far : near;
    }
  }
  return best && { x: best.x, y: ground(best.x, best.z) + DECK, z: best.z, name: BRIDGE };
}

/** Çok yukarıdaki hedefe yaklaştıran akımın girişi; akıma binen artık hedefe bakar. */
export function currentTo(from: Flat & { y: number }, goal: Flat & { y: number }): Stop | null {
  if (goal.y - from.y < CLIMB || gap(from, goal) > CLOSE) return null;
  let best: Stop | null = null, least = Infinity;
  for (const { plan, pts, count } of CURRENT_LINES) {
    const end = (count - 1) * STRIDE, over = Math.hypot(pts[end]! - goal.x, pts[end + 2]! - goal.z);
    if (over > OVER || Math.abs(pts[end + 1]! - goal.y) > BESIDE) continue;
    let ridden = Infinity;
    for (let i = 0; i <= end; i += STRIDE) ridden = Math.min(ridden, Math.hypot(pts[i]! - from.x, pts[i + 1]! - from.y, pts[i + 2]! - from.z));
    if (ridden < plan.radius * RIDING) return null;
    const way = Math.hypot(pts[0]! - from.x, pts[1]! - from.y, pts[2]! - from.z) + over;
    if (way < least) { least = way; best = { x: pts[0]!, y: pts[1]!, z: pts[2]!, name: CURRENT }; }
  }
  return best;
}
