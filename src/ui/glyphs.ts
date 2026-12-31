/** Bütün mühür çizimleri, 100x100 kutuda SVG yolu olarak. */
import type { Element, RegionId, Weapon } from '../contracts';
import type { Path } from '../game/strides';
import type { People } from '../story/types';
import { TAU, sample, type Drawing, type Glyph } from './ink';

const ring = (r: number, cx = 50, cy = 50): string => `M${cx} ${cy - r} A${r} ${r} 0 1 1 ${cx - 0.1} ${cy - r}`;
/** Tek hamlede çekilen yedi uçlu yıldız. */
const heptagram = Array.from({ length: 8 }, (_, i) => {
  const a = ((i * 3) / 7) * TAU - TAU / 4;
  return `${i ? 'L' : 'M'}${(50 + 46 * Math.cos(a)).toFixed(1)} ${(50 + 46 * Math.sin(a)).toFixed(1)}`;
}).join(' ');

export const SPELLS: Record<Weapon, Record<Element, Drawing>> = {
  sword: {
    fire: { path: 'M8 74 A44 44 0 0 1 92 74 M8 74 Q50 42 92 74 M24 34 C17 25 28 20 23 8 M50 25 C42 16 56 11 49 0 M76 34 C71 25 82 20 77 8' },
    frost: { path: 'M4 84 L20 52 L30 84 M30 84 L50 32 L61 84 M61 84 L86 6 L94 84 M8 95 L74 95' },
    wind: { path: '', spin: 'M50 50 C46 28 60 8 88 8 C86 32 72 46 50 50 M58 40 L76 20', times: 3 },
    storm: { path: 'M6 88 L48 56 L38 44 L94 8 M60 62 L90 78 M54 72 L78 92' },
  },
  staff: {
    fire: { path: `${ring(17)} M50 40 C58 48 56 58 50 61 C43 57 43 48 50 40`, spin: 'M50 24 L50 4', times: 8 },
    frost: { path: ring(6), spin: 'M50 42 C36 32 40 14 50 4 C60 14 64 32 50 42', times: 6 },
    wind: { path: 'M12 14 C34 0 88 4 88 16 C88 30 20 26 22 38 C24 50 78 44 75 55 C72 65 34 60 37 70 C40 80 63 74 58 84 C56 90 50 93 44 99' },
    storm: { path: 'M6 20 C6 2 94 2 94 20 C94 37 6 37 6 20 M54 18 L38 52 L58 53 L42 98 M38 52 L16 70 M58 53 L82 76' },
  },
  bow: {
    fire: { path: 'M4 97 L66 32 L78 22 L69 35 L8 99 M80 2 L79 12 M98 6 L89 14 M99 27 L89 24 M62 8 L69 17 M93 44 L85 35' },
    frost: { path: 'M50 4 L90 27 L90 73 L50 96 L10 73 L10 27 L50 4 M50 4 L50 28 M90 73 L69 61 M10 73 L31 61 M32 47 L68 47' },
    wind: { path: 'M2 50 L97 50 M80 36 L97 50 L80 64 M12 34 C34 34 56 36 56 22 C56 8 36 10 40 23 M8 66 C34 66 68 64 68 79 C68 94 46 91 50 78' },
    storm: { path: 'M2 66 L98 66 M20 66 A30 30 0 0 1 80 66 M50 100 L45 78 L55 70 L50 0' },
  },
};

export const GRAND: Record<Weapon, Drawing> = {
  sword: { path: heptagram },
  staff: { path: 'M22 54 A34 34 0 1 1 78 54 M36 44 A20 20 0 1 1 64 44 M50 54 L60 71 L50 90 L40 71 L50 54 M24 66 L30 77 L24 90 L18 77 L24 66 M76 66 L82 77 L76 90 L70 77 L76 66' },
  bow: { path: 'M50 98 L50 4 M38 20 L50 3 L62 20 M8 42 C8 28 92 28 92 42 C92 56 8 56 8 42 M24 68 C24 58 76 58 76 68 C76 78 24 78 24 68 M40 99 L50 88 L60 99' },
};

export const WEAPONS: Record<Weapon, Drawing> = {
  sword: { path: 'M35 59 L80 13 L90 8 L86 19 L41 65 M42 58 L78 22 M23 53 C32 56 44 67 48 77 M31 63 L15 80 M37 69 L21 86 M18 76 L25 82 M12 80 C4 86 12 97 20 90' },
  staff: { path: 'M8 98 C22 82 38 66 58 41 M12 100 C27 84 43 68 62 44 M60 43 C49 28 57 8 77 6 M60 43 C74 49 92 40 94 21 M62 38 C56 28 62 15 76 13 M64 40 C74 42 85 34 87 22 M79 17 L83 24 L77 30 L73 23 L79 17 M44 53 L52 60 M40 58 L48 65' },
  bow: { path: 'M16 12 C40 6 54 20 64 36 C80 46 94 60 88 84 M20 18 C40 14 50 26 59 41 C74 50 86 62 82 80 M16 12 L88 84 M22 78 L88 12 M74 12 L88 12 L88 26 M22 78 L18 66 M22 78 L34 82' },
};

/** Donanım parçaları: silahlar ve pelerin. */
export const GIFTS: Record<Weapon | 'cape', Drawing> = {
  ...WEAPONS,
  cape: { path: 'M32 16 C40 30 60 30 68 16 M32 16 C24 40 16 62 4 88 M68 16 C76 40 84 62 96 88 M4 88 C14 80 22 98 34 91 C44 85 54 98 64 91 C76 84 84 97 96 88 M36 38 C34 54 30 68 26 80 M64 38 C66 54 70 68 74 80 M50 44 L50 70 M39 57 L61 57 M32 16 L24 5 M68 16 L76 5' },
};

/** Kıyafetler: çırak giysisi, atkılı ceket, dik yakalı takım, yıldızlı pelerin. */
export const ROBES: readonly Drawing[] = [
  { path: 'M34 8 C42 19 58 19 66 8 M34 8 L10 30 L22 45 L32 36 M66 8 L90 30 L78 45 L68 36 M32 36 C32 56 28 76 21 95 M68 36 C68 56 72 76 79 95 M21 95 C40 88 60 88 79 95 M30 57 C44 63 56 63 70 57 M50 17 L50 58 M57 62 L62 79' },
  { path: 'M32 14 C38 26 62 26 68 14 C60 8 40 8 32 14 M32 14 L12 32 L22 47 L32 39 M68 14 L88 32 L78 47 L68 39 M32 39 C32 54 28 74 18 92 L42 90 L49 52 M68 39 C68 54 72 74 82 92 L58 90 L51 52 M31 52 C43 58 57 58 69 52 M56 24 C62 34 58 42 63 50 M27 70 L38 70 L37 81 M46 28 L50 52' },
  { path: 'M37 15 L36 5 C44 10 56 10 64 5 L63 15 M37 15 L18 22 C10 26 10 34 14 38 L30 29 M63 15 L82 22 C90 26 90 34 86 38 L70 29 M30 29 C32 44 30 50 31 57 M70 29 C68 44 70 50 69 57 M31 57 C43 63 57 63 69 57 M31 57 C28 72 24 84 16 96 L45 82 L50 62 L55 82 L84 96 C76 84 72 72 69 57 M50 13 L50 57 M43 25 L57 25 M43 35 L57 35 M43 45 L57 45' },
  GIFTS.cape,
];

export type Mark = People | 'hero' | 'guardian';
const horn = 'C20 78 4 46 20 24 C32 8 54 22 44 40 C38 50 25 43 30 33';
const horns = `M46 84 ${horn} M54 84 ${horn.replace(/(\d+) (\d+)/g, (_, x: string, y: string) => `${100 - Number(x)} ${y}`)}`;
export const MARKS: Record<Mark, Drawing> = {
  human: { path: 'M50 98 L50 14 M50 34 C40 32 34 24 34 12 M50 34 C60 32 66 24 66 12 M50 54 C38 52 30 44 30 30 M50 54 C62 52 70 44 70 30 M50 74 C36 72 28 64 28 50 M50 74 C64 72 72 64 72 50' },
  wavear: { path: 'M8 58 C10 36 14 22 22 10 C32 18 40 26 44 38 M56 38 C60 26 68 18 78 10 C86 22 90 36 92 58 M4 80 C18 64 34 94 50 80 C66 64 82 94 96 80' },
  longlived: { path: 'M50 99 L50 66 C18 54 24 20 50 2 C76 20 82 54 50 66 M50 66 L50 26 M50 50 L37 39 M50 50 L63 39' },
  stonehorn: { path: horns },
  embereye: { path: 'M2 50 C26 18 74 18 98 50 C74 82 26 82 2 50 M50 68 C32 58 48 48 45 32 C62 44 68 58 50 68' },
  hero: { path: 'M66 9 A44 44 0 1 0 92 62 M50 50 L96 14 M50 50 L42 58' },
  guardian: { path: 'M40 7 A44 44 0 0 0 7 42 M8 62 A44 44 0 0 0 38 92 M60 93 A44 44 0 0 0 92 62 M93 40 A44 44 0 0 0 62 7 M50 32 L60 50 L50 68 L40 50 L50 32' },
};

/** Tabanı y=96'da duran bölge siluetleri; ufuk çizgisinde ve haritada. */
export const LANDMARKS: Record<RegionId, Drawing> = {
  observatory: { path: 'M20 96 L20 62 M82 96 L82 62 M10 62 L92 62 M20 62 C20 26 44 12 60 16 M82 62 C82 46 77 36 70 29 M51 62 L51 34 M36 62 C36 46 40 32 50 22 M40 96 L40 80 C40 70 60 70 60 80 L60 96' },
  goldenfield: { path: 'M36 96 L41 46 M64 96 L59 46 M36 48 L50 30 L64 48 M50 42 L12 26 L16 16 L50 42 M50 42 L66 4 L76 8 L50 42 M50 42 L88 58 L84 68 L50 42 M50 42 L34 80 L24 76 L50 42 M46 96 L46 82 L54 82 L54 96' },
  mirrorcove: { path: 'M36 82 L43 36 M64 82 L57 36 M38 36 L62 36 M43 36 L43 20 M57 36 L57 20 M39 21 L50 8 L61 21 M68 26 L94 18 M32 26 L6 18 M4 92 C16 82 26 100 38 91 C50 82 62 100 74 91 C84 84 92 92 97 90' },
  windteeth: { path: 'M2 96 L16 60 L22 24 L34 42 C44 14 62 12 72 34 L80 14 L88 58 L98 96 M34 96 C32 66 40 50 52 50 C64 50 70 66 70 96 M52 50 L52 62 M43 80 C46 74 45 62 52 62 C59 62 58 74 61 80 L43 80' },
  rootlibrary: { path: 'M40 96 C46 80 44 66 42 54 M62 96 C56 80 58 66 60 54 M42 54 C22 60 6 48 14 34 C10 18 30 8 42 14 C54 0 74 6 78 18 C94 22 98 44 82 50 C76 58 66 56 60 54 M42 54 L30 38 M60 54 L70 34 M51 50 L50 26 M40 96 C30 90 22 96 12 95 M62 96 C72 90 80 96 90 95' },
  froststrait: { path: 'M10 64 L30 88 L68 96 L86 74 M10 64 L86 74 M44 68 L54 6 M36 26 L68 32 M38 28 C42 38 40 46 34 52 L64 57 C70 50 70 40 66 32 M2 96 L12 78 L20 96 M78 96 L90 80 L98 96' },
  ashcrown: { path: 'M2 96 L22 54 L30 26 L39 42 L50 30 L60 43 L71 24 L79 54 L98 96 M39 42 C44 52 54 52 60 43 M50 24 C40 16 60 12 50 0 M30 62 L24 78 M52 60 L48 82 M72 60 L78 80' },
};

export const SIGNS = {
  star: { path: 'M50 2 C53 40 60 47 98 50 C60 53 53 60 50 98 C47 60 40 53 2 50 C40 47 47 40 50 2' },
  next: { path: 'M18 30 L50 66 L82 30' },
  chat: { path: 'M50 12 C78 12 94 26 94 45 C94 64 76 76 52 76 C46 76 41 75 36 74 L16 92 L20 67 C11 61 6 53 6 45 C6 26 22 12 50 12 M30 45 L31 45 M50 45 L51 45 M70 45 L71 45' },
  pause: { path: 'M34 14 L34 86 M66 14 L66 86' },
  map: { path: 'M6 22 L36 10 L64 24 L94 12 L94 78 L64 90 L36 76 L6 88 L6 22 M36 10 L36 76 M64 24 L64 90' },
  jump: { path: 'M12 88 C40 84 52 60 50 10 M28 32 L50 8 L72 32 M62 88 C72 84 80 78 86 68' },
  dash: { path: 'M4 34 L54 34 M14 50 L92 50 M4 66 L54 66 M70 28 L93 50 L70 72' },
  rise: { path: 'M50 94 L50 10 M22 40 L50 8 L78 40 M16 78 L34 62 M84 78 L66 62' },
  descend: { path: 'M50 6 L50 90 M22 60 L50 92 L78 60 M16 22 L34 38 M84 22 L66 38' },
  bag: { path: 'M14 46 C12 64 14 84 21 92 C40 98 62 98 79 92 C86 84 88 64 86 46 M9 44 C30 36 70 36 91 44 C90 60 74 68 50 68 C26 68 10 60 9 44 M30 38 C28 2 72 2 70 38 M43 62 L57 62 L57 78 L43 78 L43 62' },
  horse: { path: 'M30 97 C33 78 30 68 21 63 C9 62 5 51 12 44 C22 34 28 22 40 15 L42 2 L52 12 C76 18 90 46 85 97 M52 12 C63 30 58 44 67 58 C70 72 67 84 65 97 M21 63 C33 63 41 58 46 49 M34 32 L41 30 M11 52 L16 51' },
  undo: { path: 'M22 40 C34 14 74 12 86 42 C96 70 72 92 48 88 C36 86 28 80 22 70 M20 12 L20 42 L50 42' },
  traveller: { path: 'M50 4 L80 90 L50 70 L20 90 L50 4' },
} satisfies Record<string, Drawing>;
/** Seçeneklerin numaraları, klavyedeki tuşları. */
export const NUMERALS: readonly Drawing[] = [
  { path: 'M34 26 L54 8 L51 92' },
  { path: 'M24 28 C28 6 72 2 74 28 C74 50 34 66 24 90 L80 87' },
  { path: 'M26 18 C40 2 74 8 70 30 C68 44 54 48 42 48 C62 46 80 56 76 74 C70 98 34 96 22 80' },
];

/** At başı ve açılmış kanat. */
export const PATH_SIGNS: Record<Path, Drawing> = {
  steed: { path: 'M28 98 C26 76 34 66 40 56 C30 62 22 66 14 68 C6 68 4 58 10 52 C18 42 26 28 40 20 L42 4 L54 16 C78 22 92 48 94 92 M30 40 C32 37 36 37 38 40 M54 16 C60 30 60 38 56 48 M66 22 C74 38 74 50 68 62 M79 38 C86 54 86 68 80 80' },
  flight: { path: 'M4 30 C22 6 58 2 96 8 C90 22 76 30 60 32 M80 26 C74 42 62 50 46 50 M64 48 C58 62 48 68 34 66 M50 66 C44 78 34 82 22 78 C10 70 4 50 4 30 M22 78 C18 86 14 92 6 98 M22 40 C36 26 50 22 66 20 M20 56 C28 48 36 42 46 38' },
};

const cache = new Map<Drawing, Glyph>();
/** Örneklenmiş çizim; ilk istekte hesaplanır. */
export function glyph(d: Drawing): Glyph {
  let g = cache.get(d);
  if (!g) cache.set(d, (g = sample(d)));
  return g;
}
/** Bütün çizimleri birer birer örnekler; yükleme ekranında yürür, oyunda ilk söz ve ilk büyü takılmaz. */
export function* prepareGlyphs(): Generator<Glyph> {
  for (const set of [...Object.values(SPELLS), GRAND, GIFTS, ROBES, MARKS, LANDMARKS, SIGNS, NUMERALS, PATH_SIGNS]) for (const d of Object.values<Drawing>(set)) yield glyph(d);
}
