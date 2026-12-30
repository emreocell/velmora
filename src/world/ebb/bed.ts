/** Koyun yatağı: rıhtımdan açığa hafif eğimle inen kum düzlüğü. Yükseklik verisi yüklenirken bir kez yükseltilir; böylece çizim, gölge ve çarpışma aynı yeri görür. */
const SHORE_X = 645, SHELF_END = 872;
/** Kıyıdaki derinlik, metre başına iniş, düzlüğün bittiği yerdeki yamaç. */
const START = 1.9, SLOPE = 0.0243, FALL = 0.4;
/** Kuzey ve güney sınırı; ötesi eski derinliğinde kalır. */
const NORTH = 186, SOUTH = 486;
/** Kum setleri ve suyun oyduğu yarık, m. */
const BARS = 0.55, GULLY = 0.6, GULLY_WIDE = 5;
/** İki yüzeyin kaynaştığı kalınlık, m. */
const BLEND = 1.1;
export const BED_AREA = { x0: 636, x1: 960, z0: 150, z1: 530 } as const;

const wave = (x: number, z: number): number => Math.sin(x * 0.083 + Math.sin(z * 0.041) * 2.1) * 0.5 + Math.sin(z * 0.067 + x * 0.031 + Math.sin(x * 0.052) * 1.4) * 0.5;
/** Yarığın orta çizgisi. */
export const gullyAt = (x: number): number => 306 + 19 * Math.sin(x * 0.034) + 7 * Math.sin(x * 0.081 + 1);

/** Düzlüğün yüksekliği, m. */
export function bedAt(x: number, z: number): number {
  const out = Math.max(0, x - SHORE_X), far = Math.min(1, out / 40), cut = (z - gullyAt(x)) / GULLY_WIDE;
  return -START - SLOPE * out + (BARS * wave(x, z) - GULLY * Math.exp(-cut * cut)) * far - FALL * (Math.max(0, x - SHELF_END) + Math.max(0, NORTH - z) + Math.max(0, z - SOUTH));
}

/** `heights`: n×n köşe, `cell` aralıklı, dünyanın ortasında. Yalnız deniz altındaki derin yer yükselir; karaya dokunmaz. */
export function raiseBed(heights: Float32Array, n: number, cell: number): void {
  const half = ((n - 1) * cell) / 2, at = (v: number): number => Math.min(n - 1, Math.max(0, Math.round((v + half) / cell)));
  for (let j = at(BED_AREA.z0); j <= at(BED_AREA.z1); j++) for (let i = at(BED_AREA.x0); i <= at(BED_AREA.x1); i++) {
    const k = j * n + i, old = heights[k]!; if (old >= 0) continue;
    const bed = bedAt(i * cell - half, j * cell - half), gap = Math.max(0, 1 - Math.abs(old - bed) / BLEND);
    heights[k] = Math.max(old, bed) + gap * gap * BLEND * 0.25;
  }
}
