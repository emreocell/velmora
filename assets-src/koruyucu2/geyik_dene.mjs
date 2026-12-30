/** node --experimental-transform-types assets-src/koruyucu2/geyik_dene.mjs */
import assert from 'node:assert/strict';
import { Bone, Vector3 } from 'three';
import { readGlb, readAccessor } from '../koruyucu/glb.mjs';
import { POSES } from '../../src/creatures/frost-stag/poses.ts';
import { Rig } from '../../src/creatures/koruyucu/rig.ts';
import { skeletonOf } from '../../src/creatures/koruyucu/skeleton.ts';

const load = dir => readGlb(new URL(`../../public/models/${dir}/frost-stag.glb`, import.meta.url));
const old = load('koruyucu'), model = load('koruyucu2');
const { nodes, skins, meshes, materials, images, textures, bufferViews } = model.json;
const skin = skins[0];
assert.deepEqual(nodes.slice(0,-1), old.json.nodes.slice(0,-1));
assert.deepEqual(skin.joints, old.json.skins[0].joints);
const inverse = asset => readAccessor(asset, asset.json.skins[0].inverseBindMatrices);
assert.deepEqual(inverse(model), inverse(old));
assert.equal(skin.joints.length, 22);

assert.equal(images.length, 1);
assert.equal(textures.length, 1);
const at = bufferViews[images[0].bufferView].byteOffset;
assert.equal(model.bin.toString('ascii', at + 8, at + 16), 'WEBPVP8X');
assert.equal(model.bin.readUIntLE(at + 24, 3) + 1, 2048);
assert.equal(model.bin.readUIntLE(at + 27, 3) + 1, 2048);
assert.ok(model.bin[at + 20] & 16, 'WebP alfa');
assert.equal(materials[1].alphaMode, 'MASK');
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
const read = (asset, name, field) => {
  const p = asset.json.meshes.find(m => m.name === name).primitives[0];
  return readAccessor(asset, field === 'indices' ? p.indices : p.attributes[field]);
};
for (const field of ['POSITION', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0', 'indices']) {
  assert.deepEqual(read(old, 'isik', field), read(model, 'isik', field));
}
const p = new Vector3(), q = new Vector3(), tip = new Vector3();
for (const { name } of meshes.slice(0, 3)) {
  const get = field => read(model, name, field);
  const pos = get('POSITION'), joint = get('JOINTS_0'), weight = get('WEIGHTS_0'), order = get('indices');
  const count = pos.length / 3;
  for (let i = 0; i < count; i++) {
    const j = i * 4;
    assert.ok(Math.abs(weight[j] + weight[j + 1] - 1) < 1e-6);
    if (name === 'buz') assert.equal(weight[j], 1);
  }
  if (name === 'buz') {
    for (let k = 0; k < order.length; k += 3) {
      for (let d = 1; d <= 2; d++) assert.equal(joint[4 * order[k]], joint[4 * order[k + d]]);
    }
    const height = asset => asset.json.accessors[asset.json.meshes[2].primitives[0].attributes.POSITION].max[1];
    assert.ok(Math.abs(height(model) - height(old)) < .02);
    for (const sign of [-1, 1]) for (const [x, y, z] of [[1.51,10.94,-2.78], [4.36,11.21,-.1]]) {
      tip.set(x * sign, y, z);
      let nearest = Infinity;
      for (let i = 0; i < count; i++) nearest = Math.min(nearest, p.fromArray(pos, i*3).distanceTo(tip));
      assert.ok(nearest < .35);
    }
  }
  for (const pose in POSES) {
    rig.aim(pose); rig.jump(); rig.write(); skeleton.settle();
    for (let i = 0; i < count; i++) {
      const j = 4*i;
      p.fromArray(pos, i*3).applyMatrix4(skeleton.joints[joint[j]]);
      q.fromArray(pos, i*3).applyMatrix4(skeleton.joints[joint[j+1]]);
      p.lerp(q, weight[j+1]);
      assert.ok(p.length() < 30, pose);
    }
  }
}
console.log(skin.joints.length, 'kemik,', Object.keys(POSES).length, 'poz, dört düğüm, rijit plakalar ve aurora doğrulandı.');
