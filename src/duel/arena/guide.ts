/** Robotun ayağı: önündeki siperin çevresinden dolaşan yönü bulur. Engelsiz arenada hiç sorulmaz. */
import type { Triple } from '../protocol';
import type { Field } from './fields';
import { EYE, wallsOf, type Walls } from './walls';

/** Yürüyen bedenin yarı eni ve dizinin yüksekliği, m. */
const WIDE = 0.55, KNEE = 0.6;
/** Bakılan yön sayısı ve adımlar, m; yeniden bakma arası, sn. */
const WAYS = 16, STEPS = [2.5, 5, 8] as const, REST = 0.3;
/** Görülmeyen yerin, dönmenin ve rakibe uzaklığın bedeli. */
const COST = { blind: 9, turn: 1.6, far: 0.5 };
const MARGIN = 1;
/** Yürürken bakılan aralık ve göze alınan en derin iniş, m. */
const PACE = 0.8, DROP = 1.7;

export class Guide {
  readonly walls: Walls;
  private readonly radius: number;
  private at = -Infinity;
  private way = 0;
  private open = true;
  readonly field: Field;
  constructor(field: Field) { this.field = field; this.walls = wallsOf(field.id); this.radius = field.radius - MARGIN; }

  /** Rakip buradan görülüyor mu. */
  sees(p: Triple, foe: Triple): boolean { return this.walls.sees([p[0], p[1] + EYE, p[2]], foe); }
  /** Yürünecek yön, radyan (0 = +x, z'ye doğru); yol zaten açıksa null. */
  toward(p: Triple, foe: Triple, time: number): number | null {
    if (time - this.at < REST) return this.open ? null : this.way; this.at = time;
    if (this.open = this.walk(p, foe[0], foe[2])) return null;
    let best = Infinity, found = this.way;
    for (let i = 0; i < WAYS; i++) for (const step of STEPS) {
      const a = (i / WAYS) * Math.PI * 2, x = p[0] + Math.cos(a) * step, z = p[2] + Math.sin(a) * step; if (Math.hypot(x, z) > this.radius || !this.walk(p, x, z)) continue;
      const here: Triple = [x, this.walls.floor(x, z, p[1]), z], cost = step + COST.far * Math.hypot(foe[0] - x, foe[2] - z) + (this.sees(here, foe) ? 0 : COST.blind) + COST.turn * Math.abs(Math.sin((a - this.way) / 2)); if (cost < best) { best = cost; found = a; }
    }
    this.way = found; return found;
  }
  /** Bu yöne birkaç adım boş mu. */
  free(p: Triple, a: number, step: number): boolean { return this.walk(p, p[0] + Math.cos(a) * step, p[2] + Math.sin(a) * step); }
  private walk(p: Triple, x: number, z: number): boolean {
    const u = x - p[0], v = z - p[2], len = Math.hypot(u, v) || 1; if (this.field.sky) for (let k = PACE; k < len + PACE; k += PACE) { const t = Math.min(1, k / len); if (this.walls.floor(p[0] + u * t, p[2] + v * t, p[1]) < p[1] - DROP) return false; }
    const sx = (-v / len) * WIDE, sz = (u / len) * WIDE, y = this.walls.floor(x, z, p[1]) + KNEE;
    return this.walls.open([p[0] + sx, p[1] + KNEE, p[2] + sz], x + sx, y, z + sz) === 1 && this.walls.open([p[0] - sx, p[1] + KNEE, p[2] - sz], x - sx, y, z - sz) === 1;
  }
}
