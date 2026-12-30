/** node --experimental-transform-types assets-src/koruyucu2/dene.mjs — GLB uyumu ve oyun pozlarında uçuş tüylerinin ölçümü. */
import assert from 'node:assert/strict';
import { Bone, Matrix4, Vector3 } from 'three';
import { readGlb, readAccessor } from '../koruyucu/glb.mjs';
import { POSES } from '../../src/creatures/cliff-crane/poses.ts';
import { Rig } from '../../src/creatures/koruyucu/rig.ts';
import { skeletonOf } from '../../src/creatures/koruyucu/skeleton.ts';

const load = dir => readGlb(new URL(`../../public/models/${dir}/cliff-crane.glb`, import.meta.url));
const old = load('koruyucu'), model = load('koruyucu2');
const { nodes, skins, meshes, materials, images, textures, bufferViews } = model.json;
const skin = skins[0], mesh = meshes[0].primitives[0];
assert.deepEqual(nodes, old.json.nodes);
assert.deepEqual(skin.joints, old.json.skins[0].joints);
const inverse = asset => readAccessor(asset, asset.json.skins[0].inverseBindMatrices);
assert.deepEqual(inverse(model), inverse(old));
assert.equal(skin.joints.length, 24);
assert.equal(materials.length, 1);
assert.equal(images.length, 1);
assert.equal(textures.length, 1);
const at = bufferViews[images[0].bufferView].byteOffset;
assert.equal(model.bin.toString('ascii', at + 8, at + 16), 'WEBPVP8X');
assert.equal(model.bin.readUIntLE(at + 24, 3) + 1, 2048);
assert.equal(model.bin.readUIntLE(at + 27, 3) + 1, 2048);
assert.ok(model.bin[at + 20] & 16, 'WebP alfa');
assert.equal(materials[0].alphaMode, 'MASK');
const get = name => readAccessor(model, mesh.attributes[name]);
const pos = get('POSITION'), joint = get('JOINTS_0'), weight = get('WEIGHTS_0'), uv = get('TEXCOORD_0');
const fold = get('_FOLD');
const tree = nodes.map(n => {
  const b = new Bone();
  b.name = n.name;
  if (n.translation) b.position.fromArray(n.translation);
  return b;
});
nodes.forEach((n, i) => n.children?.forEach(k => tree[i].add(tree[k])));
const bones = skin.joints.map(i => tree[i]), root = new Bone();
root.add(bones[0]);
const skeleton = skeletonOf(root, bones), rig = new Rig(skeleton, POSES);
const primaries = [];
for (let i = 0; i < pos.length / 3; i++) {
  const j = i * 4;
  assert.ok(Math.abs(weight[j] + weight[j + 1] - 1) < 1e-6);
  if (uv[i * 2 + 1] !== 1 || !/^(kanat|dirsek|bilek|uc)_/.test(bones[joint[j]].name)) continue;
  if (Math.abs(pos[3 * i]) > 7.5) primaries.push(i);
}
assert.ok(primaries.length);
const p = new Vector3(), q = new Vector3(), b = new Matrix4();
for (const name in POSES) {
  rig.aim(name); rig.jump(); rig.write(); skeleton.settle();
  b.copy(skeleton.joints[skeleton.index('govde')]).invert();
  let inside = 0;
  for (const i of primaries) {
    const j = i * 4;
    p.fromArray(pos, i * 3).applyMatrix4(skeleton.joints[joint[j]]);
    q.fromArray(pos, i * 3).applyMatrix4(skeleton.joints[joint[j + 1]]);
    p.lerp(q, weight[j + 1]).applyMatrix4(b);
    if (name === 'dur' || name === 'uyu') {
      assert.equal(fold[j + 3], 1);
      p.fromArray(fold, j).multiplyScalar(32).subScalar(16);
      assert.ok(p.z > -1.6 && p.y > 3, 'kapalı kanat bacak önüne düştü');
    }
    // Omuz köklerinden uzak tüyler için gövdenin içinde kalan elipsoit.
    if ((p.x / 1.28) ** 2 + ((p.y - 6.3) / 1.42) ** 2 + (p.z / 2.4) ** 2 < 1) inside++;
  }
  assert.equal(inside, 0, name);
}
console.log(skin.joints.length, 'kemik,', Object.keys(POSES).length, 'poz,', primaries.length, 'dış kanat köşesi');
