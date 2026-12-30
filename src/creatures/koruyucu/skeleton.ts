import * as T from 'three';

export interface Skeleton {
  bones: T.Bone[];
  /** Dinlenme uzayından grup uzayına; hedefler ve etkiler bununla taşınır. */ joints: T.Matrix4[];
  bone(name: string): T.Bone;
  has(name: string): boolean;
  index(name: string): number;
  /** Kemiğin anasına göre dinlenme yeri. */ rest(name: string): T.Vector3;
  /** Pozdan sonra çağrılır: `joints` yenilenir. */ settle(): void;
}

export function skeletonOf(root: T.Object3D, bones: T.Bone[]): Skeleton {
  root.updateMatrixWorld(true);
  const inverse = bones.map((b) => b.matrixWorld.clone().invert()), joints = bones.map(() => new T.Matrix4()), rest = bones.map((b) => b.position.clone());
  const at = new Map(bones.map((b, i) => [b.name, i])), out = new T.Matrix4();
  return {
    bones, joints,
    bone: (n) => bones[at.get(n)!]!,
    has: (n) => at.has(n),
    index: (n) => at.get(n)!,
    rest: (n) => rest[at.get(n)!]!,
    settle() {
      root.updateWorldMatrix(true, true);
      out.copy(root.matrixWorld).invert();
      for (let i = 0; i < bones.length; i++) joints[i]!.multiplyMatrices(out, bones[i]!.matrixWorld).multiply(inverse[i]!);
    },
  };
}
