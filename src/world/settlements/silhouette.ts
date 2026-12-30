/** Uzak yerleşim: kesitlerden örülmüş, tek örgülü, köşe renkli sade gövdeler. */
import { BufferAttribute, BufferGeometry, Color, Mesh, type MeshLambertMaterial } from 'three';
import { isCrafted, partInfo, type Slice } from './parts';
import { toWorld } from './plan';
import { hasShape, isSoft, solidsOf } from './solids';
import type { Placed } from './types';

/** Bundan küçük parça uzaktan seçilmez. */
const TALL = 1.7, WIDE = 2.4;
/** Kitin uzaktan görünen gövde ve tepe rengi. */
const TONES: Record<string, readonly [body: string, top: string]> = {
  koy: ['#8d7c6b', '#a8683f'], mirrorcove: ['#cfc0a6', '#d4623a'], windteeth: ['#85786a', '#9a4a34'], rootlibrary: ['#5f4a35', '#6b6b34'],
  froststrait: ['#5b5f78', '#c9d3e2'], ashcrown: ['#4a3c40', '#5a4644'], observatory: ['#9b8d78', '#31504f'],
};
const SPECIAL: Record<string, readonly [string, string]> = {
  'bolge/rootlibrary/saray': ['#827968', '#a49678'], 'bolge/rootlibrary/dev-govde': ['#503f35', '#68813d'],
  'koy2/ev': ['#9d8474', '#b0603c'], 'koy2/kucuk': ['#9d8474', '#b08444'], 'koy2/atolye': ['#94796a', '#7d7480'], 'koy2/han': ['#a08672', '#b0553a'], 'koy2/degirmen': ['#a18a7c', '#b4623f'],
  'koy/su-degirmeni': ['#8f8272', '#b4553a'],
  'koy3/koy-ev': ['#c9b49c', '#c2572c'], 'koy3/koy-dukkan': ['#c4ae98', '#bf5a30'], 'koy3/dis-ev': ['#7d6a5c', '#5d7394'], 'koy3/dis-can': ['#a5977f', '#5d7394'],
  'bolge/mirrorcove/teras': ['#a59680', '#cfc0a6'], 'bolge/mirrorcove/merdiven': ['#b9aa92', '#cfc0a6'], 'bolge/froststrait/gemi-1': ['#4d3431', '#6b4a38'], 'bolge/froststrait/gemi-2': ['#4d3431', '#6b4a38'], 'bolge/rootlibrary/govde': ['#4a3727', '#6d7030'],
};
/** Yapının tepesine değen kutuların üstü çatı rengidir: kutunun bu payı, keskin bir saçak çizgisiyle ayrılır. */
const CREST = 0.4, ROOF = 0.3;
const SIDES = [[1, 3], [2, 3], [2, 4], [1, 4]] as const;

export function silhouette(placed: readonly Placed[], material: MeshLambertMaterial): Mesh {
  const at: number[] = [], tone: number[] = [], index: number[] = [], low = new Color(), high = new Color(), mix = new Color();
  /** `from` numaralı kesitten yukarısı tepe rengi. */
  const loft = (p: Placed, slices: readonly Slice[], from: number): void => {
    const first = at.length / 3;
    for (const [k, slice] of slices.entries()) for (const [a, b] of SIDES) {
      const [x, z] = toWorld(p, slice[a], slice[b]), y = p.y + (slice[0] < 0.2 ? -1 : slice[0]) * p.scale[1];
      at.push(x, y, z); mix.lerpColors(low, high, k >= from ? 1 : 0); tone.push(mix.r, mix.g, mix.b);
    }
    for (let k = 0; k + 1 < slices.length; k++) for (let i = 0; i < 4; i++) { const a = first + k * 4 + i, b = first + k * 4 + ((i + 1) % 4); index.push(a, a + 4, b, b, a + 4, b + 4); }
    const top = first + (slices.length - 1) * 4; index.push(top, top + 2, top + 1, top, top + 3, top + 2);
  };
  for (const p of placed) {
    const { slices, max, min } = partInfo(p.part), tall = max[1];
    if (isSoft(p.part) || (tall * p.scale[1] < TALL && (max[0] - min[0]) * p.scale[0] < WIDE)) continue;
    const [body, top] = SPECIAL[p.part] ?? TONES[p.part.split('/').at(-2)!]!; low.set(body); high.set(top);
    if (p.part === 'bolge/rootlibrary/dev-govde') {
      // Yere inen köklerin kesiti avluyu örter. Taç ve gövdeyi ayrı daralt.
      loft(p, [[5, -11, -8, -15, -11], [22, -12, -2, -20, -10], [33, -10, -2, -19, -11],
        [39, -29, 10, -36, 6], [47, -30, 12, -36, 6], [55, -24, 8, -30, 1], [58, -19, 1, -24, -3]], 3);
      continue;
    }
    if (p.part === 'bolge/rootlibrary/uzak-kule-1' || p.part === 'bolge/rootlibrary/uzak-kule-3') {
      loft(p, slices, slices.length - 2); continue;
    }
    if (!hasShape(p.part) || isCrafted(p.part)) { loft(p, slices, slices.findIndex((s) => s[0] > tall * 0.5)); continue; }
    const flat: Placed = { ...p, yaw: 0, scale: [1, 1, 1] };
    const boxes = solidsOf(p), crest = Math.max(...boxes.map((s) => s.top));
    for (const s of boxes) {
      if (p.part === 'bolge/rootlibrary/kok-gecit' && s.halfX! < 1) continue;
      const eaves = s.top > crest - CREST ? s.top - (s.top - s.bottom) * ROOF : s.top, box: Placed = { ...flat, x: s.x, y: 0, z: s.z, yaw: s.yaw ?? 0 };
      loft(box, [s.bottom, eaves, eaves, s.top].map((y): Slice => [y, -s.halfX!, s.halfX!, -s.halfZ!, s.halfZ!]), eaves < s.top ? 2 : 4);
    }
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(tone), 3)); g.setIndex(index); g.computeVertexNormals();
  const mesh = new Mesh(g, material); mesh.name = 'siluet'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  return mesh;
}
