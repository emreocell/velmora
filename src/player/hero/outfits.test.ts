/// <reference types="node" />
import { readFileSync, statSync } from 'node:fs';
import { AnimationMixer, LoopOnce, Vector3, type Mesh, type Object3D, type SkinnedMesh } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { STRIDE_SPEED } from './gait';
import { Skeleton } from './skeleton';
import { Archery } from './archery';
import { OUTFITS } from '../outfits';
import { Joints } from './joints';
import { Sheet, type SheetKind } from './sheet';
import { fitCape } from './closet';

const DIR = 'public/models/kahraman2/', MB = 1 << 20;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const load = (path: string): Promise<GLTF> => { const b = readFileSync(path); return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''); };
const triangles = (root: Object3D): number => { let n = 0; root.traverse((o) => { const g = (o as Mesh).geometry; if (g?.index) n += g.index.count / 3; }); return n; };
/** Yere basan ayak ucunun yüksekliği ve payı, m; bir basışta izin verilen en çok kayma, m. */
const SOLE = 0.034, SOLE_SLACK = 0.003, MOST_SLIP = 0.02;
/** Çekili okun ağza en az, kirişin parmağa en çok uzaklığı, m; başın yerel uzayında ağız. Ağzın yarı eni 0,023'tür. */
const CLEAR = 0.04, HOOKED = 0.012, MOUTH = [0, 0.015, -0.09] as const;

/** Atın sağrısı, kahramanın uzayında, m: ortasının yüksekliği ve kumaşın giremediği yarıçap. */
const CROUP = { y: 0.48, radius: 0.35 };

describe('kahramanın bedeni ve kıyafetleri', () => {
  let body: GLTF, clips: GLTF, garments: GLTF[];
  beforeAll(async () => { [body, clips, ...garments] = await Promise.all([load(`${DIR}bas.glb`), load(`${DIR}klipler.glb`), ...OUTFITS.map((o) => load(`${DIR}${o}.glb`))]) as [GLTF, GLTF, ...GLTF[]]; });

  it('her kıyafet 25-40 bin üçgendir, hepsi 9 MB altındadır', () => {
    OUTFITS.forEach((o, i) => { const n = triangles(garments[i]!.scene); expect(n, o).toBeGreaterThan(25000); expect(n, o).toBeLessThanOrEqual(40000); });
    const sizes = [...OUTFITS, 'bas'].flatMap((o) => ['.glb', '.webp', '.pay.webp'].map((e) => statSync(DIR + o + e).size)); expect(sizes.reduce((a, b) => a + b) + statSync(`${DIR}klipler.glb`).size).toBeLessThan(9 * MB);
  });

  it('her kumaşın düğümleri ve türü bilinir', () => {
    const kinds: SheetKind[] = ['pelerin', 'omuz', 'etek', 'icetek', 'kuyruk'];
    for (const g of garments) { const sheets = g.scene.children[0]!.children.filter((o) => o.name.startsWith('kumas_')); expect(sheets.length).toBeGreaterThan(1); for (const s of sheets) { const { tur, rows, cols } = s.userData as { tur: SheetKind; rows: number; cols: number }; expect(kinds).toContain(tur); expect((s.children[0] as Mesh).geometry.getAttribute('position').count).toBe(rows * cols); } }
  });

  it('çırak pelerininde omuz gölgesi açıkta kalmaz, UV sırası ve dikişler korunur', async () => {
    const cape = (await load(`${DIR}cirak.glb`)).scene.children[0]!.children.find((o) => o.userData.tur === 'pelerin') as Mesh;
    const uv = cape.geometry.getAttribute('uv'), old = uv.clone(), size = 2048;
    fitCape(cape);
    let checked = 0;
    for (let i = 0; i < uv.count; i++) {
      const x = old.getX(i) * size, y = old.getY(i) * size;
      if (x > 1020 && x < 1100 && Math.abs(y - 745) < 24) {
        expect(uv.getX(i) * size).toBeGreaterThan(1086);
        checked++;
      }
      if (x > 1500 || y < 440 || y > 1050) expect(uv.getX(i)).toBe(old.getX(i));
      if (i && old.getY(i) === old.getY(i - 1) && old.getX(i) > old.getX(i - 1)) expect(uv.getX(i)).toBeGreaterThan(uv.getX(i - 1));
    }
    expect(checked).toBeGreaterThan(0);
  });

  it('yardımcı eklemler dönüşü eşit basamaklara böler', () => {
    const joints = new Joints(body.scene), bone = (n: string): Object3D => body.scene.getObjectByName(n)!, bend = 2.4;
    for (const j of ['fore_r', 'shin_l']) { bone(j).rotation.set(bend, 0, 0); } joints.update(1 / 60, 0);
    for (const j of ['fore', 'shin']) { const s = j === 'fore' ? '_r' : '_l'; expect(2 * Math.acos(bone(`${j}_a${s}`).quaternion.w)).toBeCloseTo(bend / 3, 3); expect(2 * Math.acos(bone(`${j}_b${s}`).quaternion.w)).toBeCloseTo((bend * 2) / 3, 3); }
    for (const j of ['fore_r', 'shin_l']) bone(j).rotation.set(0, 0, 0);
  });

  it('çekili yayda kiriş parmaktadır, ok ağzın önünden geçmez', () => {
    const clip = clips.animations.find((a) => a.name === 'bow_draw')!, mixer = new AnimationMixer(body.scene), joints = new Joints(body.scene), archery = new Archery(body.scene), bone = (n: string): Object3D => body.scene.getObjectByName(n)!, bow = bone('hand_l'), at = new Vector3();
    const action = mixer.clipAction(clip); action.setLoop(LoopOnce, 1); action.clampWhenFinished = true; action.play(); joints.hands[0].radius = 0.012;
    const pose = new Skeleton(body.scene);
    for (let i = 0; i < 90; i++) { pose.release(); mixer.update(1 / 60); pose.keep(); joints.raise(); archery.apply(1 / 60, true, body.scene); joints.update(1 / 60, 0); }
    body.scene.updateMatrixWorld(true);
    bow.worldToLocal(bone('orta2_r').getWorldPosition(at)); expect(Math.hypot(at.x, at.y)).toBeLessThan(HOOKED);
    bow.worldToLocal(bone('head').localToWorld(at.set(...MOUTH))); expect(Math.hypot(at.x, at.y)).toBeGreaterThan(CLEAR);
    mixer.stopAllAction();
  });

  it('rüzgâr ve binişte pelerin aynı yolu izler, duran ağ yeniden yüklenmez', async () => {
    const root = (await load(DIR + 'bas.glb')).scene, cape = (await load(DIR + 'pelerinli.glb')).scene.children[0]!.children.find(o => o.userData.tur === 'pelerin') as Mesh;
    root.updateMatrixWorld(true);
    const sheet = new Sheet(cape, root, (root.getObjectByName('ten') as SkinnedMesh).skeleton), map = sheet.uniforms.uNodes.value;
    const w = { air: new Vector3(3, 0, 7), accel: new Vector3(), down: new Vector3(0, -1, 0), time: 0, floor: 0, saddled: 0 };
    sheet.measure();
    // Eski çözücüde serbest köşenin konumu ve bütün düğümlerin toplamı.
    let tick = 0;
    for (const [frame, x, y, z, sum] of [[0, -.177623, .322268, .668313, 378.602956], [30, -.182198, .183376, .403782, 380.130637], [89, -.309773, .20405, .416449, 360.876700]]) {
      while (tick <= frame) {
        w.time = tick++ / 60; w.saddled = Math.min(1, w.time); sheet.update(1 / 60, w);
      }
      expect(new Vector3().fromArray(sheet.pos, sheet.pos.length - 3).distanceTo(new Vector3(x, y, z))).toBeLessThan(.00001);
      expect(sheet.pos.reduce((a, b) => a + b, 0)).toBeCloseTo(sum, 4);
    }
    const version = map.version;
    sheet.update(0, w); expect(map.version).toBe(version);
    root.getObjectByName('hips')!.position.x += .1; root.updateMatrixWorld(true);
    sheet.update(0, w); expect(map.version).toBe(version + 1);
    sheet.sew(); const sewn = map.version; sheet.sew(); expect(map.version).toBe(sewn);
    sheet.dispose();
  });

  it('at üstünde uzun pelerin sağrının içine girmez, üstüne serilir', async () => {
    const cape = (await load(`${DIR}pelerinli.glb`)).scene.children[0]!.children.find((o) => (o.userData as { tur?: SheetKind }).tur === 'pelerin') as Mesh, worn = body.scene.getObjectByProperty('type', 'SkinnedMesh') as SkinnedMesh;
    body.scene.updateMatrixWorld(true); const sheet = new Sheet(cape, body.scene, worn.skeleton); sheet.measure();
    const inside = (saddled: number): number => {
      const calm = { air: new Vector3(0, 0, 0), accel: new Vector3(), down: new Vector3(0, -1, 0), time: 0, floor: -Infinity, saddled }; sheet.reset(); for (let i = 0; i < 90; i++) sheet.update(1 / 60, calm);
      let n = 0; for (let k = 0; k < sheet.pos.length; k += 3) if (sheet.pos[k + 2]! > 0.05 && Math.hypot(sheet.pos[k]!, sheet.pos[k + 1]! - CROUP.y) < CROUP.radius) n++; return n;
    };
    expect(inside(0)).toBeGreaterThan(20); expect(inside(1)).toBe(0);
  });

  for (const name of ['walk', 'jog', 'run'] as const) for (const side of ['r', 'l']) it(`${name}, ${side}: basan ayak 2 cm'den az kayar`, () => {
    const clip = clips.animations.find((a) => a.name === name)!, mixer = new AnimationMixer(body.scene), toe = body.scene.getObjectByName(`toe_${side}`)!, at = new Vector3(), dt = 1 / 240; mixer.clipAction(clip).play();
    let near = Infinity, far = -Infinity, most = 0, contact = 0;
    for (let t = 0; t < clip.duration * 2; t += dt) {
      mixer.setTime(t); body.scene.updateMatrixWorld(true); toe.getWorldPosition(at);
      if (Math.abs(at.y - SOLE) < SOLE_SLACK) { const z = at.z - STRIDE_SPEED[name] * t; near = Math.min(near, z); far = Math.max(far, z); most = Math.max(most, far - near); contact += dt; } else { near = Infinity; far = -Infinity; }
    }
    mixer.stopAllAction(); if (process.env.KAYMA) console.log(`kayma ${name} ${side}: ${(most * 100).toFixed(2)} cm, basış ${(contact / 2).toFixed(2)} sn`);
    expect(contact).toBeGreaterThan(clip.duration * 0.1); expect(most).toBeLessThan(MOST_SLIP);
  });
});
