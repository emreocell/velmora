/** Yüzen adalar ve aralarındaki rüzgâr: üst yüzey, alttaki kaya, akımın gücü. Hem hakem hem görüntü buradan okur; resim bilmez. */
import type { Solid } from '../../contracts';
import type { Deck } from '../../core/solids';

export interface Isle { readonly x: number; readonly z: number; /** Üstünün yüksekliği. */ readonly y: number; readonly r: number; /** Altındaki kayanın boyu, m. */ readonly deep: number; readonly seed: number; /** Yarım dönmüş eş. */ readonly turned?: true; /** Yarım dönüşte kendisidir. */ readonly even?: true }
export interface Wind { readonly x: number; readonly z: number; readonly r: number; readonly from: number; readonly to: number; /** m/s */ readonly up: number }
/** Gökte kurulu arena. */
export interface Sky { /** Bulut denizinin düzeyi, m. */ readonly cloud: number; readonly isles: readonly Isle[]; readonly winds: readonly Wind[] }

const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Ortanın kabarması ve kenarın eğilmesi, m. */
const MOUND = 0.45, LIP = 0.3;
/** Üst yüzey kenardan bu payda başlar eğilmeye. */
const BEND = 0.8;
/** Katı diskler: yarıçapın payı, üstü ve altı (kayanın boyuna oran). Üsttekinin tepesi yüzeyin hemen altındadır. */
const DISCS = [[0.92, 0, 0.16], [0.74, 0.16, 0.4], [0.47, 0.4, 0.68], [0.2, 0.68, 0.95]] as const;
const UNDER = 0.32;

/** Kıyının merkeze uzaklığı: girintili ama yumuşak. */
export const shore = ({ r, seed, even }: Isle, a: number): number => r * (even ? 1 + 0.045 * Math.sin(4 * a + seed) + 0.03 * Math.sin(8 * a + seed * 2) + 0.03 * Math.sin(2 * a) : 1 + 0.09 * Math.sin(2 * a + seed) + 0.06 * Math.sin(3 * a + seed * 2) + 0.035 * Math.sin(7 * a + seed * 3));
/** Merkezden kıyıya pay: 0 orta, 1 kıyı. */
export const share = (s: Isle, x: number, z: number): number => { const k = s.turned ? -1 : 1, u = (x - s.x) * k, v = (z - s.z) * k; return Math.hypot(u, v) / shore(s, Math.atan2(v, u)); };
/** `d` payındaki üst yüzey, m. */
export const crest = (s: Isle, d: number): number => s.y + MOUND * (1 - d * d) - LIP * smooth(BEND, 1, d);
const surface = (s: Isle, x: number, z: number): number => { const d = share(s, x, z); return d > 1 ? -Infinity : crest(s, d); };

export const isleDecks = (list: readonly Isle[]): Deck[] => list.map((s) => ({ x: s.x, z: s.z, reach: s.r * WIDEST, surface: (x, z) => surface(s, x, z) }));
export const isleSolids = (list: readonly Isle[]): Solid[] => list.flatMap((s) => DISCS.map(([k, top, bottom]) => ({ x: s.x, z: s.z, radius: s.r * k, top: s.y - (top === 0 ? UNDER : s.deep * top), bottom: s.y - s.deep * bottom })));
/** Yarım dönmüş eşiyle birlikte. */
export const twins = (list: readonly Isle[]): Isle[] => list.flatMap((s) => [s, { ...s, x: -s.x, z: -s.z, turned: true as const }]);

/** Kıyının ada yarıçapına göre en geniş yeri. */
export const WIDEST = 1.2;
/** Büyünün ve otun gördüğü yer: adanın üstü, kıyının dışında hızla buluta iner. */
const FALL = 9, RISE = 2;
export const surfaceOf = ({ isles, cloud }: Sky): ((x: number, z: number) => number) => {
  // Bu uzaklığın ötesinde ada buluttan yüksek değildir; kıyısı hesaplanmaz.
  const reach = isles.map((s) => ((s.r + (s.y + RISE - cloud) / FALL) * WIDEST) ** 2);
  return (x, z) => {
    let y = cloud; for (let i = 0; i < isles.length; i++) { const s = isles[i]!, u = x - s.x, v = z - s.z; if (u * u + v * v > reach[i]!) continue; const d = share(s, x, z); y = Math.max(y, d <= 1 ? crest(s, d) : crest(s, 1) - (d - 1) * s.r * FALL); } return y;
  };
};
/** Akım içindekini ortasına çeker: her metre için, m/s. */
const DRAW = 0.8;
/** Akımın gücü, 0..1: kenarda ve iki ucunda söner. Hızını `out`a yazar. */
export const windAt = (winds: readonly Wind[], x: number, y: number, z: number, out: { x: number; y: number; z: number }): number => {
  out.x = out.y = out.z = 0; for (const w of winds) { const k = smooth(w.r, w.r * 0.55, Math.hypot(x - w.x, z - w.z)) * smooth(w.from - 2, w.from + 2, y) * smooth(w.to, w.to - 5, y); if (k > 0) { out.x = (w.x - x) * DRAW * k; out.y = w.up * k; out.z = (w.z - z) * DRAW * k; return k; } } return 0;
};
/** Düşenin bırakıldığı yer: en yakın adanın ona bakan yanı. */
export const refuge = ({ isles }: Sky, x: number, z: number): { x: number; y: number; z: number } => {
  let best = isles[0]!, least = Infinity; for (const s of isles) { const far = Math.hypot(x - s.x, z - s.z) - s.r; if (far < least) { least = far; best = s; } }
  const far = Math.hypot(x - best.x, z - best.z) || 1, d = Math.min(SAFE, far / best.r), u = best.x + ((x - best.x) / far) * best.r * d, v = best.z + ((z - best.z) / far) * best.r * d; return { x: u, y: surface(best, u, v), z: v };
};
const SAFE = 0.55;
