/** node --experimental-transform-types assets-src/koruyucu3/kok/dene.mjs */
import assert from 'node:assert/strict';
import { Bone, Group, Vector3 } from 'three';
import { readGlb, readAccessor } from '../../koruyucu/glb.mjs';
import { POSES, HANDS } from '../../../src/creatures/root-mother/poses.ts';
import { Arms } from '../../../src/creatures/root-mother/arms.ts';
import { Rig } from '../../../src/creatures/koruyucu/rig.ts';
import { skeletonOf } from '../../../src/creatures/koruyucu/skeleton.ts';

const load = dir => readGlb(new URL('../../../public/models/' + dir + '/root-mother.glb', import.meta.url));
const old = load('koruyucu'), model = load('koruyucu');
const { nodes, skins, meshes, materials, images, textures, bufferViews } = model.json;
const skin = skins[0];
assert.equal(skin.joints.length, 25);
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
for (const name of ['muhur0','muhur1','muhur2','duvar0','duvar1','duvar2','pence']) assert.ok(nodes.some(n => n.name === name));
const read = (mesh, field) => {
  const p = meshes.find(m => m.name === mesh).primitives[0];
  return readAccessor(model, field === 'indices' ? p.indices : p.attributes[field]);
};
const triangles = meshes.map(m => model.json.accessors[m.primitives[0].indices].count / 3);
assert.ok(triangles.reduce((sum, n) => sum + n, 0) <= 80000);
assert.ok(triangles[1] + triangles[2] <= 15000);
// Ciltlerin iki üçgenden oluşan her yüzü bir dikdörtgen kalmalı.
const edge = new Vector3(), across = new Vector3(), origin = new Vector3();
function checkBookFace(pos, order, i) {
  origin.fromArray(pos, 3 * order[i]);
  edge.fromArray(pos, 3 * order[i+1]).sub(origin);
  across.fromArray(pos, 3 * order[i+2]).sub(origin);
  assert.ok(edge.length() > .01 && across.length() > .01);
  assert.ok(Math.abs(edge.normalize().dot(across.normalize())) < .001);
}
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
const rig = new Rig(skeleton, POSES), arms = new Arms(skeleton, HANDS, 'dur');
const p = new Vector3();
for (const name of ['govde','uzak','tuy']) {
  const joint = read(name,'JOINTS_0'), weight = read(name,'WEIGHTS_0');
  const order = read(name,'indices'), pos = read(name,'POSITION');
  const aux = read(name,'_AUX');
  const used = new Set();
  for (let i = 0; i < order.length; i++) {
    const j = order[i]*4;
    assert.ok(Math.abs(weight[j]+weight[j+1]-1)<1e-6);
    if (Math.abs(aux[j+2]-.25)<.01) {
      assert.equal(weight[j],1);
      assert.equal(joint[j],joint[4*order[i-i%3]]);
      if (name==='govde' && i%3===0 && order[i+1]===order[i]+1 && order[i+2]===order[i]+2) {
        checkBookFace(pos,order,i);
      }
    }
    used.add(joint[j]);
  }
  if (name === 'govde') {
    assert.ok(weight.some(x => x>0 && x<1));
    assert.ok(aux.some((x,i) => i%4===0 && x===1));
    assert.ok(used.size>=23);
  }
  const q = new Vector3();
  for (const pose of Object.keys(POSES)) {
    rig.aim(pose); rig.jump(); rig.write();
    arms.aim(pose); arms.jump(); arms.update(0,root); skeleton.settle();
    for (let i=0; i<pos.length/3; i++) {
      p.fromArray(pos,3*i).applyMatrix4(skeleton.joints[joint[4*i]]);
      q.fromArray(pos,3*i).applyMatrix4(skeleton.joints[joint[4*i+1]]);
      p.lerp(q,weight[4*i+1]);
      assert.ok(p.length()<35,pose);
    }
  }
}
console.log(skin.joints.length,'bones,',Object.keys(POSES).length,'poses OK');
