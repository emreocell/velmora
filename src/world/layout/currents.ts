/** Kaldıran hava akımları ve oyuncuyu haritaya geri çeviren kenar rüzgârı. */
import { CURRENTS, EDGE_WIND, type CurrentPlan } from './plan';

/** Nokta başına: konum xyz, birim yön xyz */
const STRIDE = 6, SPACING = 7;
export interface CurrentLine { plan: CurrentPlan; pts: Float32Array; count: number; length: number }

const spline = (a: number, b: number, c: number, d: number, t: number): number => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);

function trace(plan: CurrentPlan): CurrentLine {
  const p = plan.path, raw: number[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!, n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / SPACING);
    for (let k = 0; k < n; k++) raw.push(...[0, 1, 2].map((q) => spline(a[q]!, b[q]!, c[q]!, d[q]!, k / n)));
  }
  raw.push(...p.at(-1)!); const count = raw.length / 3, pts = new Float32Array(count * STRIDE); let length = 0;
  for (let i = 0; i < count; i++) {
    const a = Math.max(0, i - 1) * 3, b = Math.min(count - 1, i + 1) * 3, dx = raw[b]! - raw[a]!, dy = raw[b + 1]! - raw[a + 1]!, dz = raw[b + 2]! - raw[a + 2]!, l = Math.hypot(dx, dy, dz) || 1;
    pts.set([raw[i * 3]!, raw[i * 3 + 1]!, raw[i * 3 + 2]!, dx / l, dy / l, dz / l], i * STRIDE); if (i) length += Math.hypot(raw[i * 3]! - raw[i * 3 - 3]!, raw[i * 3 + 1]! - raw[i * 3 - 2]!, raw[i * 3 + 2]! - raw[i * 3 - 1]!);
  }
  return { plan, pts, count, length };
}
export const CURRENT_LINES: readonly CurrentLine[] = CURRENTS.map(trace);

const BOUNDS = CURRENT_LINES.map(({ pts, count, plan }) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < count; i++) for (let q = 0; q < 3; q++) { const v = pts[i * STRIDE + q]!; b[q] = Math.min(b[q]!, v - plan.radius); b[q + 3] = Math.max(b[q + 3]!, v + plan.radius); } return b; });

/** Merkeze doğru hafif çekiş: akıma giren kanat yoldan kolay düşmez. */
const PULL = 0.35;

/**
 * Noktadaki hava hızını (m/sn) `out`a yazar, akım gücünü 0..1 döndürür.
 * Kare başına yüzlerce çağrı içindir; nesne üretmez.
 */
export function currentAt(x: number, y: number, z: number, out: { x: number; y: number; z: number }): number {
  out.x = out.y = out.z = 0; let strength = 0;
  for (let c = 0; c < CURRENT_LINES.length; c++) {
    const b = BOUNDS[c]!; if (x < b[0]! || y < b[1]! || z < b[2]! || x > b[3]! || y > b[4]! || z > b[5]!) continue;
    const { pts, count, plan } = CURRENT_LINES[c]!; let best = Infinity, at = 0; for (let i = 0; i < count * STRIDE; i += STRIDE) { const dx = pts[i]! - x, dy = pts[i + 1]! - y, dz = pts[i + 2]! - z, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; at = i; } }
    const d = Math.sqrt(best); if (d >= plan.radius) continue; const k = 1 - d / plan.radius, w = k * k * (3 - 2 * k), pull = (plan.speed * PULL * w * (1 - k)) / (d || 1), v = plan.speed * w;
    out.x += pts[at + 3]! * v + (pts[at]! - x) * pull; out.y += pts[at + 4]! * v + (pts[at + 1]! - y) * pull; out.z += pts[at + 5]! * v + (pts[at + 2]! - z) * pull; strength = Math.max(strength, w);
  }
  const edge = Math.max(Math.abs(x), Math.abs(z)); if (edge <= EDGE_WIND.inner) return strength;
  const t = Math.min(1, (edge - EDGE_WIND.inner) / (EDGE_WIND.outer - EDGE_WIND.inner)), push = EDGE_WIND.speed * t * t;
  if (Math.abs(x) > EDGE_WIND.inner) out.x -= Math.sign(x) * push; if (Math.abs(z) > EDGE_WIND.inner) out.z -= Math.sign(z) * push;
  return Math.max(strength, t);
}
