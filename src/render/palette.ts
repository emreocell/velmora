/** Saat 0-24 için boya paleti. Renkler sRGB yazılır, doğrusal karıştırılır. */
import { Color, Vector3 } from 'three';

const COLOR_KEYS = ['sun', 'zenith', 'mid', 'horizon', 'glow', 'ambientSky', 'ambientGround', 'shadow', 'fog', 'fogSun', 'cloudLit', 'cloudShade'] as const;
const NUMBER_KEYS = ['sunPower', 'ambientPower', 'stars', 'exposure'] as const;
type ColorKey = (typeof COLOR_KEYS)[number];
type NumberKey = (typeof NUMBER_KEYS)[number];
export type Palette = Record<ColorKey, Color> & Record<NumberKey, number>;

interface Key { hour: number; colors: string; numbers: readonly [number, number, number, number] }
/** colors sırası COLOR_KEYS, numbers sırası NUMBER_KEYS. */
const KEYS: readonly Key[] = [
  { hour: 0, colors: '#9db4ff #0b1230 #1a2450 #2f3c70 #3a4678 #40549c #26305a #1a2050 #27325f #3c4a80 #5b6aa6 #1c2550', numbers: [0.55, 0.62, 1, 1.25] },
  { hour: 5, colors: '#a9b0ff #1b2350 #3f3f7e #8a6699 #d98c86 #5a62a8 #3b3660 #262a5c #575387 #b07d92 #b58bb0 #38386c', numbers: [0.4, 0.62, 0.55, 1.2] },
  { hour: 6.4, colors: '#ffb27a #3c4c94 #8178b8 #f0a593 #ffc27a #8088cc #7a5c62 #343669 #a58bb0 #ffc090 #ffc7a2 #7468a6', numbers: [2.1, 0.8, 0.08, 1.08] },
  { hour: 8.5, colors: '#ffdca6 #2f60b8 #6a98d8 #dcd6cc #ffe8b8 #82a4e4 #867352 #333f74 #98aed6 #ffe2b4 #fff0d2 #8794c8', numbers: [3.4, 0.88, 0, 0.95] },
  { hour: 12.5, colors: '#ffeec6 #1f56ba #4d8fdc #b4d4ec #fff0cc #7fa6e6 #857a4e #33427c #8fb2dc #dfe6e2 #fffaf0 #8399cf', numbers: [3.75, 0.86, 0, 0.9] },
  { hour: 15.5, colors: '#ffe4ae #2b5cb6 #6694da #e2cfb8 #ffe4a8 #86a0e2 #8c7850 #333c76 #9caad4 #ffdca4 #ffebc6 #8894cc', numbers: [3.7, 0.88, 0, 0.94] },
  { hour: 17.5, colors: '#ffce8c #3f58ae #8a86cc #f3b094 #ffc56e #8f92dc #93705a #33336e #a894c0 #ffc690 #ffd0a0 #8a74b4', numbers: [3.7, 0.9, 0, 1.02] },
  { hour: 18.8, colors: '#ff9850 #394a9c #8f72b6 #f48f78 #ffb055 #7f7ccc #84545c #2e2c68 #9a76a6 #ff9f68 #ff9d7c #74599c', numbers: [2.7, 0.8, 0.04, 1.08] },
  { hour: 19.8, colors: '#ff7c56 #232c6c #5c4a90 #c0607a #ff8a5c #6260ae #55406a #232358 #674f86 #cf6a68 #d07488 #4a3d7c', numbers: [0.7, 0.72, 0.35, 1.2] },
  { hour: 21.2, colors: '#9db4ff #0f1738 #232c5e #443f78 #54487e #4a5aa4 #2c3260 #1c2252 #333764 #4a4a80 #6470aa #222a58', numbers: [0.4, 0.62, 0.9, 1.25] },
  { hour: 24, colors: '#9db4ff #0b1230 #1a2450 #2f3c70 #3a4678 #40549c #26305a #1a2050 #27325f #3c4a80 #5b6aa6 #1c2550', numbers: [0.55, 0.62, 1, 1.25] },
];
const TABLE = KEYS.map((k) => ({ hour: k.hour, colors: k.colors.split(' ').map((c) => new Color(c)), numbers: k.numbers }));

export const makePalette = (): Palette => ({
  ...(Object.fromEntries(COLOR_KEYS.map((k) => [k, new Color()])) as Record<ColorKey, Color>),
  ...(Object.fromEntries(NUMBER_KEYS.map((k) => [k, 0])) as Record<NumberKey, number>),
});

export const wrapHour = (hour: number): number => ((hour % 24) + 24) % 24;

export function samplePalette(hour: number, out: Palette): Palette {
  const h = wrapHour(hour);
  let i = 0;
  while (h >= TABLE[i + 1]!.hour) i++;
  const a = TABLE[i]!, b = TABLE[i + 1]!, t = (h - a.hour) / (b.hour - a.hour);
  COLOR_KEYS.forEach((k, n) => out[k].lerpColors(a.colors[n]!, b.colors[n]!, t));
  NUMBER_KEYS.forEach((k, n) => { out[k] = a.numbers[n]! + (b.numbers[n]! - a.numbers[n]!) * t; });
  return out;
}

const SUNRISE = 5.7, SUNSET = 19.3, MAX_ELEVATION = 0.98;
/** Güneş kuzeye bakarken soldan (batı, -x) batar; göğün kuzey yarısından geçer ki ışık kareye girsin. */
const NORTH_LEAN = 0.62;

/** Güneşe doğru birim vektör; ufkun altındayken y eksidir. */
export function sunDirection(hour: number, out: Vector3): Vector3 {
  const day = (wrapHour(hour) - SUNRISE) / (SUNSET - SUNRISE);
  const elevation = day >= 0 && day <= 1 ? Math.sin(day * Math.PI) * MAX_ELEVATION : -0.5 * Math.min(1, Math.min(Math.abs(day), Math.abs(day - 1)) * 6);
  const along = Math.cos(Math.min(1.15, Math.max(-0.15, day)) * Math.PI);
  const flat = Math.cos(elevation), side = Math.sqrt(Math.max(0, 1 - along * along * (1 - NORTH_LEAN * NORTH_LEAN)));
  return out.set(along * flat, Math.sin(elevation), -side * flat).normalize();
}

/** Güneş batınca aynı ışık aya geçer; geçişte güç sıfıra iner ki gölge zıplamasın. */
export function keyLight(hour: number, sun: Vector3, out: Vector3): number {
  sunDirection(hour, sun);
  if (sun.y >= 0) { out.copy(sun); out.y = Math.max(out.y, 0.07); out.normalize(); return Math.min(1, sun.y / 0.05); }
  out.set(0.45, 0.62, -0.64).normalize();
  return Math.min(1, -sun.y / 0.2);
}
