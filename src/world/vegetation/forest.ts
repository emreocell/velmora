import { BufferAttribute, BufferGeometry, type TypedArray } from 'three';
import { createRng } from '../../core/rng';
import { growTree, TREE_KINDS, type TreeGeometry, type TreeKind } from './treeShape';

interface Shape { index: TypedArray; attributes: { name: string; array: TypedArray; itemSize: number; normalized: boolean }[] }
interface Tree { frame: number; leaves: Shape; wood: Shape | null }
export type Forest = Record<TreeKind, Tree>;

const shape = (g: BufferGeometry): Shape => ({
  index: g.index!.array,
  attributes: Object.entries(g.attributes).map(([name, a]) => ({ name, array: a.array, itemSize: a.itemSize, normalized: a.normalized })),
});

/** Tür başına tek kalıp. Tohum ve dal adı ana yolun aynısı. */
export function growForest(seed: number): Forest {
  const rng = createRng(seed), forest = {} as Forest;
  for (const kind of TREE_KINDS) {
    const { frame, leaves, wood } = growTree(kind, rng.fork(`agac-${kind}`));
    forest[kind] = { frame, leaves: shape(leaves), wood: wood && shape(wood) };
  }
  return forest;
}

export function buffers(forest: Forest): ArrayBuffer[] {
  const all = (s: Shape): ArrayBuffer[] => [s.index, ...s.attributes.map((a) => a.array)].map((a) => a.buffer as ArrayBuffer);
  return Object.values(forest).flatMap(({ leaves, wood }) => wood ? [...all(leaves), ...all(wood)] : all(leaves));
}

function geometry(s: Shape): BufferGeometry {
  const g = new BufferGeometry().setIndex(new BufferAttribute(s.index, 1));
  for (const a of s.attributes) g.setAttribute(a.name, new BufferAttribute(a.array, a.itemSize, a.normalized));
  return g;
}

export function restoreTree({ frame, leaves, wood }: Tree): TreeGeometry {
  return { frame, leaves: geometry(leaves), wood: wood && geometry(wood) };
}
