/** node --experimental-transform-types assets-src/koruyucu3/nobetci/dene.mjs */
import assert from 'node:assert/strict';
import { Bone, Group, Vector3 } from 'three';
import { readGlb, readAccessor } from '../../koruyucu/glb.mjs';
import { POSES, HOLDS } from '../../../src/creatures/sentinel/poses.ts';
import { Arms } from '../../../src/creatures/sentinel/arms.ts';
import { Rig } from '../../../src/creatures/koruyucu/rig.ts';
import { skeletonOf } from '../../../src/creatures/koruyucu/skeleton.ts';

const load = dir => readGlb(new URL('../../../public/models/' + dir + '/stone-sentinel.glb', import.meta.url));
const old = load('koruyucu'), model = load('koruyucu2');
const { nodes, skins, meshes, materials, images, textures, bufferViews } = model.json;
const skin = skins[0];
assert.equal(skin.joints.length, 20);
assert.deepEqual(skin.joints, old.json.skins[0].joints);
for (const i of skin.joints) assert.deepEqual(nodes[i], old.json.nodes[i]);
const inverse = file => readAccessor(file, file.json.skins[0].inverseBindMatrices);
assert.deepEqual(inverse(model), inverse(old));
assert.equal(images.length, 1);
assert.equal(textures.length, 1);
const start = bufferViews[images[0].bufferView].byteOffset;
assert.equal(model.bin.toString('ascii', start + 8, start + 16), 'WEBPVP8X');
for (const offset of [24, 27]) assert.equal(model.bin.readUIntLE(start + offset, 3) + 1, 2048);
assert.ok(model.bin[start + 20] & 16);
assert.equal(materials[1].alphaMode, 'MASK');
for (const name of ['tas','kemer','kule','sutun']) assert.ok(nodes.some(n => n.name === name));
const read = (mesh, field) => {
  const p = meshes.find(m => m.name === mesh).primitives[0];
  return readAccessor(model, field === 'indices' ? p.indices : p.attributes[field]);
};
const bones = nodes.map(n => {
  const b = new Bone();
  b.name = n.name;
  if (n.translation) b.position.fromArray(n.translation);
  return b;
});
nodes.forEach((n, i) => n.children?.forEach(k => bones[i].add(bones[k])));
const root = new Group();
root.add(bones[skin.skeleton]);
const skeleton = skeletonOf(root, skin.joints.map(i => bones[i]));
const rig = new Rig(skeleton, POSES), arms = new Arms(skeleton, HOLDS, 'dur');
const p = new Vector3();
for (const name of ['govde','uzak','tuy']) {
  const joint = read(name,'JOINTS_0'), weight = read(name,'WEIGHTS_0');
  const order = read(name,'indices'), pos = read(name,'POSITION');
  const used = new Set();
  for (let i = 0; i < order.length; i++) {
    const j = order[i]*4;
    assert.equal(weight[j], 1);
    assert.equal(joint[j], joint[4*order[i-i%3]]);
    used.add(joint[j]);
  }
  if (name !== 'tuy') assert.equal(used.size, 20);
  for (const pose of Object.keys(POSES)) {
    rig.aim(pose); rig.jump(); rig.write();
    arms.aim(pose); arms.jump(); arms.update(0,root,0); skeleton.settle();
    for (let i=0; i<pos.length/3; i++) {
      p.fromArray(pos,3*i).applyMatrix4(skeleton.joints[joint[4*i]]);
      assert.ok(p.length()<32, pose);
    }
  }
}
console.log(skin.joints.length, 'kemik,', Object.keys(POSES).length, 'poz, rijit üçgenler, atlas ve efekt parçaları doğrulandı.');
