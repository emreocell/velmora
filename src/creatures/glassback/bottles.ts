/** Sırta gömülü şişeler: üç örgü, tek tamponla örneklenir ve kemikleri izler. İlk dördü oyuncunun alacağı mektuplardır. */
import { type BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, type Mesh, type Object3D, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { bottleMaterial, haloMaterial, paperMaterial, type SkinUniforms } from './skin';

export const LETTERS = 4;
/** Modelin notundaki sıra: konum, dönüş, boy, cam rengi, ışık, kemik. */
type Row = [x: number, y: number, z: number, qx: number, qy: number, qz: number, qw: number, size: number, tone: number, light: number, bone: number];
const LIGHT_AT = 0.4, GONE = 1e-4;

export class Bottles {
  readonly group = new Group();
  /** Dört parlak şişenin dünyadaki yeri. */ readonly letters: Vector3[] = Array.from({ length: LETTERS }, () => new Vector3());
  private readonly rows: { bone: Object3D; local: Matrix4; list: InstancedMesh[]; at: number }[] = [];
  private readonly meshes: InstancedMesh[] = [];
  private readonly taken = new Set<number>();
  private readonly m = new Matrix4();

  constructor(model: Object3D, bones: readonly Object3D[], inverses: readonly Matrix4[], own: SkinUniforms) {
    const { siseler, buyuk } = model.getObjectByProperty('name', 'camsirt')!.userData as { siseler: Row[]; buyuk: number };
    const glass = bottleMaterial(own), paper = paperMaterial(own), halo = haloMaterial(own), quad = new PlaneGeometry(1, 1);
    const sets: [string, number, number][] = [['mektup', 0, LETTERS], ['buyuk', LETTERS, LETTERS + buyuk], ['kucuk', LETTERS + buyuk, siseler.length]];
    const make = (g: BufferGeometry, m: Material, rows: Row[], order: number): InstancedMesh => {
      // Paylar örneğe bağlıdır; ortak geometri kirlenmesin diye kabuğu ayrılır.
      const shell = g.clone(); shell.setAttribute('aBottle', new InstancedBufferAttribute(new Float32Array(rows.flatMap((r) => [r[8], r[9]])), 2));
      const mesh = new InstancedMesh(shell, m, rows.length); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixWorldAutoUpdate = false;
      this.group.add(mesh); this.meshes.push(mesh); return mesh;
    };
    for (const [name, from, to] of sets) {
      const rows = siseler.slice(from, to), part = (k: string): BufferGeometry => (model.getObjectByName(`${name}_${k}`) as Mesh).geometry, inner = make(part('ic'), paper, rows, 0), list = [inner, make(part('cam'), glass, rows, 3)];
      inner.castShadow = inner.receiveShadow = true; if (from < LETTERS + buyuk) list.push(make(quad, halo, rows, 4));
      rows.forEach((r, at) => {
        const local = new Matrix4().compose(new Vector3(r[0], r[1], r[2]), new Quaternion(r[3], r[4], r[5], r[6]), new Vector3().setScalar(r[7])).premultiply(inverses[r[10]]!);
        this.rows.push({ bone: bones[r[10]]!, local, list, at });
      });
    }
  }

  /** Alınan mektup yerinden kaybolur. */
  take(i: number): void { this.taken.add(i); }
  restore(): void { this.taken.clear(); }
  has(i: number): boolean { return !this.taken.has(i); }

  update(): void {
    for (let i = 0; i < this.rows.length; i++) {
      const { bone, local, list, at } = this.rows[i]!, m = this.m.multiplyMatrices(bone.matrixWorld, local);
      if (i < LETTERS) { this.letters[i]!.set(0, LIGHT_AT, 0).applyMatrix4(m); if (this.taken.has(i)) m.makeScale(GONE, GONE, GONE); }
      for (const mesh of list) mesh.setMatrixAt(at, m);
    }
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void { for (const m of this.meshes) { m.geometry.dispose(); (m.material as Material).dispose(); m.dispose(); } this.group.removeFromParent(); }
}
