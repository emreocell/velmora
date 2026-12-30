/** node --experimental-transform-types assets-src/koruyucu3/ejder/dene.mjs */
import assert from 'node:assert/strict';
import { Bone, Vector3 } from 'three';
import { readGlb, readAccessor } from '../../koruyucu/glb.mjs';
import { POSES } from '../../../src/creatures/last-guardian/poses.ts';
import { Rig } from '../../../src/creatures/koruyucu/rig.ts';
import { skeletonOf } from '../../../src/creatures/koruyucu/skeleton.ts';

const load = dir => readGlb(new URL(`../../../public/models/${dir}/last-guardian.glb`, import.meta.url));
const old = load('koruyucu'), model = load('koruyucu2');
const { nodes, skins, meshes, materials, images, textures, bufferViews } = model.json;
const skin = skins[0];
assert.deepEqual(nodes.slice(1,44), old.json.nodes.slice(1,44));
assert.deepEqual(skin.joints, old.json.skins[0].joints);
const inverse = asset => readAccessor(asset, asset.json.skins[0].inverseBindMatrices);
assert.deepEqual(inverse(model), inverse(old));
assert.equal(skin.joints.length, 43);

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

const used = new Set(), p = new Vector3(), q = new Vector3();
let full = 0, lod = 0;
for (const { name } of meshes) {
  const get = field => read(model, name, field);
  const pos = get('POSITION'), joint = get('JOINTS_0'), weight = get('WEIGHTS_0'), order = get('indices');
  const fx = get('_AUX'), count = pos.length / 3;
  const limit = nodes.find(n => n.name === name && n.skin === 0).extras.lodCount;
  assert.ok(limit > 0 && limit <= order.length && limit % 3 === 0);
  full += order.length/3;
  lod += limit/3;
  for (let i = 0; i < count; i++) {
    const j = 4*i;
    assert.ok(Math.abs(weight[j] + weight[j+1] - 1) < 1e-6);
    if (weight[j]) used.add(joint[j]);
    if (weight[j+1]) used.add(joint[j+1]);
  }
  if (name === 'govde') {
    const box = model.json.accessors[meshes[0].primitives[0].attributes.POSITION];
    assert.ok(box.min[1] >= 0 && box.min[1] < .03);
    // Uzak siluetin üzerine gelen her üçgen tek kemikle taşınır.
    for (let k = limit; k < order.length; k++) {
      const index = order[k] * 4;
      assert.equal(weight[index], 1);
      assert.equal(joint[index], joint[order[k - k%3] * 4]);
    }
    // Uzak ağdaki ışık yakın ağın da parçasıdır.
    const hot = new Set();
    for (let k = 0; k < limit; k++) {
      const index = order[k] * 4;
      if (fx[index] > .4) hot.add(bones[joint[index]].name);
    }
    for (const bone of ['bas','boyun1','kaburga_n','kaburga_p','onkol_n','onkol_p','kuyruk4']) {
      assert.ok(hot.has(bone), bone);
    }
  } else {
    // Komşu zarların aynı parmağa dikilen sınırları bütün pozlarda birlikte hareket etmeli.
    rig.aim(''); rig.jump(); rig.write(); skeleton.settle();
    const edges = new Map();
    for (let i = 0; i < count; i++) {
      const j = 4*i;
      if (weight[j] && weight[j+1]) continue;
      const bone = bones[joint[j + Number(!weight[j])]].name;
      if (!/^parmak[123]_/.test(bone)) continue;
      // Tüm parmakların ortak dönme merkezinde her dilim tek köşeyle başlar.
      bones[joint[j + Number(!weight[j])]].getWorldPosition(q);
      if (p.fromArray(pos, i*3).distanceTo(q) < 1e-5) continue;
      const key = bone + '/' + pos.slice(3*i, 3*i+3).join(',');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    assert.ok(edges.size > 0);
    for (const [id,n] of edges) assert.equal(n, 2, id);
  }
  for (const pose in POSES) {
    rig.aim(pose); rig.jump(); rig.write(); skeleton.settle();
    for (let i = 0; i < count; i++) {
      const j = 4*i;
      p.fromArray(pos, i*3).applyMatrix4(skeleton.joints[joint[j]]);
      q.fromArray(pos, i*3).applyMatrix4(skeleton.joints[joint[j+1]]);
      p.lerp(q, weight[j+1]);
      assert.ok(p.length() < 50, pose);
    }
  }
}
assert.equal(used.size, skin.joints.length);
assert.ok(full <= 80000 && lod <= 15000);
console.log(used.size, 'kemik,', Object.keys(POSES).length, 'poz,', full, 'üçgen, uzak', lod);
