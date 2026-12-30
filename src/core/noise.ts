/** Durumsuz, tohumlu değer gürültüsü. Aynı giriş her yerde aynı sonucu verir. */
const hash2 = (x: number, y: number, seed: number): number => {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

/** -1..1 */
export const noise1 = (x: number, seed: number): number => {
  const i = Math.floor(x), f = fade(x - i);
  const a = hash2(i, 0, seed), b = hash2(i + 1, 0, seed);
  return (a + (b - a) * f) * 2 - 1;
};

/** -1..1 */
export const noise2 = (x: number, y: number, seed: number): number => {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = fade(x - ix), fy = fade(y - iy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  const top = a + (b - a) * fx;
  return (top + (c + (d - c) * fx - top) * fy) * 2 - 1;
};

export const fbm2 = (x: number, y: number, seed: number, octaves: number): number => {
  let sum = 0, amp = 0.5, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise2(x, y, seed + i * 101);
    norm += amp;
    // Döndürerek büyütmek ızgara yönünü gizler.
    const rx = x * 1.62 - y * 1.18;
    y = x * 1.18 + y * 1.62;
    x = rx;
    amp *= 0.5;
  }
  return sum / norm;
};
