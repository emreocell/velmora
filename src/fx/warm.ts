/** Efektleri görünmeden önce bir kez küçük bir hedefe çizer: gölgelendirici, doku ve geometri yüklenir, ilk vuruşta takılma olmaz. */
import { HalfFloatType, InstancedBufferGeometry, InstancedMesh, Light, Mesh, WebGLRenderTarget } from 'three';
import type { Object3D } from 'three';
import type { GameContext } from '../contracts';

const SIDE = 8;
const TRIANGLE = 3;

/** Boş çizim sürücüde derlemeyi tetiklemez; her parça en az bir üçgen çizsin. Işık sayısı değişmez: sönük ışık sönük kalır. */
const revealOne = (o: Object3D): (() => void) => {
  if (o instanceof Light) return () => {};
  const { visible, frustumCulled } = o; o.visible = true; o.frustumCulled = false;
  if (!(o instanceof Mesh)) return () => { o.visible = visible; o.frustumCulled = frustumCulled; };
  const g = o.geometry, { start, count } = g.drawRange, copies = g instanceof InstancedBufferGeometry ? g.instanceCount : 0, crowd = o instanceof InstancedMesh ? o.count : 0;
  if (count < TRIANGLE) g.setDrawRange(0, TRIANGLE);
  if (g instanceof InstancedBufferGeometry && !copies) g.instanceCount = 1;
  if (o instanceof InstancedMesh && !crowd) o.count = 1;
  return () => {
    o.visible = visible; o.frustumCulled = frustumCulled; g.setDrawRange(start, count);
    if (g instanceof InstancedBufferGeometry) g.instanceCount = copies;
    if (o instanceof InstancedMesh) o.count = crowd;
  };
};
/** Kökün altındaki her şeyi görünür yapar; dönen işlev eski hâline getirir. */
export const reveal = (root: Object3D): (() => void) => {
  const undo: (() => void)[] = [];
  root.traverse((o) => { undo.push(revealOne(o)); });
  // Paylaşılan geometri en son ilk hâline dönsün diye tersten.
  return () => { while (undo.length) undo.pop()!(); };
};

export const warm = (ctx: Pick<GameContext, 'renderer' | 'scene' | 'camera'>, root: Object3D): void => {
  const { renderer, scene, camera } = ctx, back = reveal(root);
  // Hedef oyundaki gibi HalfFloat: ekrana göre derlenen gölgelendirici birleştiricide işe yaramaz.
  const target = new WebGLRenderTarget(SIDE, SIDE, { type: HalfFloatType }), before = renderer.getRenderTarget();
  renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(before); target.dispose();
  back();
};
