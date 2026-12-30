/** Yakın bulutların yeri ve biçimi. Yer, araziye düşen bulut gölgesinin gürültüsünden çıkar: gölge gerçekten altında gezdiği buluttandır. */
import type { Rng } from '../contracts';
import { latticeAt } from './uniforms';

/** Gölge gürültüsünün göz boyu (m) ve eşiği; `glsl.ts` cloudShade aynı sayıları kullanır. */
export const CLOUD_CELL = 310, CLOUD_ALTITUDE = 420;
export const SHAPES = 4, BLOBS = 14, MAX_CLOUDS = 12;
/** Birim kutunun yarı yüksekliği ve kütlenin düz tabanı; yarı en 1'dir. */
export const BOX_HEIGHT = 0.6, FLOOR = -0.44;
/** Bulutun göründüğü en uzak yer; oraya varmadan çözülür. */
const REACH = 1750, FULL = 1250, CREST = 0.6, RIPE = 0.72;
const SIZE_MIN = 165, SIZE_MAX = 285, BASE_MIN = 255, BASE_MAX = 380, CLEAR_OF_LAND = 95;
/** Sınır dışında kalan ilk buluta bu kadar (m) yaklaşan çözülür; sıra değişince bulut birden kaybolmaz. */
const RANK_FADE = 260, SLOTS = MAX_CLOUDS + 1;
const BLEND = 0.09;

const cubic = (f: number): number => f * f * (3 - 2 * f);
const mix = (a: number, b: number, k: number): number => a + (b - a) * k;
const step01 = (a: number, b: number, x: number): number => cubic(Math.min(1, Math.max(0, (x - a) / (b - a))));
/** glsl.ts `vnoise`in işlemcideki eşi. */
export function vnoise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), u = cubic(x - i), v = cubic(y - j);
  return mix(mix(latticeAt(i, j), latticeAt(i + 1, j), u), mix(latticeAt(i, j + 1), latticeAt(i + 1, j + 1), u), v);
}
export const coverAt = (x: number, y: number): number => vnoise(x, y) * 0.66 + vnoise(x * 2.9 + 7, y * 2.9 + 7) * 0.34;

/** Dört kütle: kule, iki tepeli dağ, uzun sırt, dağınık küme. Her küre xyz ve yarıçap. */
export function makeShapes(rng: Rng): Float32Array {
  const out = new Float32Array(SHAPES * BLOBS * 4);
  const cores = [
    [[0, -0.22, 0, 0.44], [0.12, 0, 0.05, 0.35], [-0.02, 0.2, 0, 0.29], [-0.1, 0.36, 0.04, 0.18]],
    [[-0.24, -0.2, 0, 0.4], [0.3, -0.24, 0.1, 0.35], [-0.2, 0.08, -0.05, 0.31], [0.32, -0.02, 0.08, 0.24]],
    [[-0.4, -0.28, -0.08, 0.31], [0, -0.22, 0, 0.38], [0.4, -0.28, 0.1, 0.31], [0.08, 0.02, 0, 0.29]],
    [[-0.26, -0.27, 0.14, 0.31], [0.22, -0.24, -0.1, 0.36], [0.2, -0.02, -0.08, 0.26], [-0.26, -0.08, 0.14, 0.21]],
  ];
  cores.forEach((core, s) => {
    for (let b = 0; b < BLOBS; b++) {
      const k = (s * BLOBS + b) * 4, own = core[b];
      if (own) { out.set(own, k); continue; }
      const turn = (b / (BLOBS - core.length)) * Math.PI * 2 + rng.range(-0.3, 0.3), far = rng.range(0.4, 0.66), r = rng.range(0.14, 0.26);
      out.set([Math.cos(turn) * far, FLOOR + r * rng.range(0.15, 0.6), Math.sin(turn) * far * 0.85, r], k);
    }
  });
  return out;
}

export class CloudField {
  readonly shapes: Float32Array;
  /** Kutu merkezi ve boyu (m). */ readonly at = new Float32Array(SLOTS * 4);
  /** x biçim, y görünürlük, z tohum; uzaktan yakına sıralı. */ readonly look = new Float32Array(SLOTS * 4);
  count = 0;
  private readonly far = new Float32Array(SLOTS);

  constructor(rng: Rng) { this.shapes = makeShapes(rng); }

  /** amount 0..1 bölge ve fırtınanın izin verdiği bulut; limit kalite sınırı. */
  update(eyeX: number, eyeZ: number, shiftX: number, shiftZ: number, amount: number, limit: number, heightAt: (x: number, z: number) => number): void {
    this.count = 0;
    if (amount < 0.02) return;
    const ci = Math.round((eyeX - shiftX) / CLOUD_CELL), cj = Math.round((eyeZ - shiftZ) / CLOUD_CELL), span = Math.ceil(REACH / CLOUD_CELL);
    for (let j = cj - span; j <= cj + span; j++) for (let i = ci - span; i <= ci + span; i++) {
      const v = latticeAt(i, j), x = i * CLOUD_CELL + shiftX, z = j * CLOUD_CELL + shiftZ, away = Math.hypot(x - eyeX, z - eyeZ);
      if (away > REACH || v < CREST || !this.crest(i, j, v)) continue;
      const fade = step01(REACH, FULL, away) * step01(CREST, RIPE, coverAt(i, j)) * amount;
      if (fade > 0.01) this.insert(i, j, x, z, away, fade, limit + 1, heightAt);
    }
    if (this.count > limit) this.fadeRank();
  }

  /** En uzaktaki yedeği düşürür, ona yakın duranları inceltir. */
  private fadeRank(): void {
    const edge = this.far[0]!; this.shift(1, 0, this.count - 1); this.count--;
    for (let n = 0; n < this.count; n++) this.look[n * 4 + 1]! *= step01(edge, edge - RANK_FADE, this.far[n]!);
  }

  private crest(i: number, j: number, v: number): boolean {
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && latticeAt(i + a, j + b) > v) return false;
    return true;
  }

  /** Uzaktan yakına dizer; yer kalmazsa en uzaktaki düşer. */
  private insert(i: number, j: number, x: number, z: number, away: number, fade: number, limit: number, heightAt: (x: number, z: number) => number): void {
    if (this.count >= limit) {
      if (away > this.far[0]!) return;
      this.shift(1, 0, this.count - 1); this.count--;
    }
    let n = this.count;
    while (n > 0 && this.far[n - 1]! < away) n--;
    this.shift(n, n + 1, this.count - n); this.count++;
    const a = latticeAt(i * 7 + 3, j * 5 + 1), b = latticeAt(i * 3 + 91, j * 11 + 17), size = mix(SIZE_MIN, SIZE_MAX, a) * (0.8 + 0.2 * fade), k = n * 4;
    const base = Math.max(mix(BASE_MIN, BASE_MAX, b), heightAt(x, z) + CLEAR_OF_LAND);
    this.far[n] = away;
    this.at[k] = x; this.at[k + 1] = base - FLOOR * size; this.at[k + 2] = z; this.at[k + 3] = size;
    this.look[k] = Math.floor(latticeAt(i * 13 + 5, j * 17 + 29) * (SHAPES - 0.01)); this.look[k + 1] = fade; this.look[k + 2] = a;
  }

  private shift(from: number, to: number, length: number): void {
    if (length <= 0) return;
    this.far.copyWithin(to, from, from + length);
    this.at.copyWithin(to * 4, from * 4, (from + length) * 4); this.look.copyWithin(to * 4, from * 4, (from + length) * 4);
  }

  /** Noktanın bulut içinde olma payı, 0..1; pürüzsüz kütleden hesaplanır. */
  inside(x: number, y: number, z: number): number {
    let most = 0;
    for (let n = 0; n < this.count; n++) {
      const k = n * 4, size = this.at[k + 3]!, px = (x - this.at[k]!) / size, py = (y - this.at[k + 1]!) / size, pz = (z - this.at[k + 2]!) / size;
      if (Math.abs(px) > 1 || Math.abs(py) > BOX_HEIGHT || Math.abs(pz) > 1) continue;
      most = Math.max(most, step01(0.04, -0.12, this.distance(this.look[k]!, px, py, pz)) * this.look[k + 1]!);
    }
    return most;
  }

  private distance(shape: number, x: number, y: number, z: number): number {
    let d = 9;
    for (let b = 0; b < BLOBS; b++) {
      const k = (shape * BLOBS + b) * 4, s = this.shapes, e = Math.hypot(x - s[k]!, y - s[k + 1]!, z - s[k + 2]!) - s[k + 3]!, h = Math.max(0, BLEND - Math.abs(d - e)) / BLEND;
      d = Math.min(d, e) - h * h * BLEND * 0.25;
    }
    return Math.max(d, FLOOR - y);
  }
}
