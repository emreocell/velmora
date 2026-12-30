/**
 * three gölgede tek derinlik malzemesi kullanır; sıra örnekli ya da iskeletli ağa geçtikçe programı baştan arar.
 * Her ağ türüne kendi malzemesi verilince bu arama kalkar.
 */
import { InstancedMesh, type Material, type Mesh, MeshDepthMaterial, Object3D, SkinnedMesh } from 'three';

const skinned = new MeshDepthMaterial(), instanced = new MeshDepthMaterial(), tinted = new MeshDepthMaterial();

/** Saydamlık sınayan ve yer değiştiren malzemeler three'nin kendi kopyalarında kalır. */
const plain = (m: Material | Material[]): boolean => !Array.isArray(m) && !m.alphaTest && !m.alphaToCoverage && !(m as { displacementMap?: unknown }).displacementMap;

export function splitDepthMaterials(): void {
  Object3D.prototype.onBeforeShadow = function (this: Object3D): void {
    if (this.customDepthMaterial || !plain((this as Mesh).material)) return;
    if (this instanceof SkinnedMesh) this.customDepthMaterial = skinned;
    else if (this instanceof InstancedMesh) this.customDepthMaterial = this.instanceColor ? tinted : instanced;
  };
}
