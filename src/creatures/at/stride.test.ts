/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, it } from 'vitest';
import type { GameContext } from '../../contracts';
import { createRng } from '../../core/rng';
import { Steed } from './index';

const bytes = readFileSync('public/models/at/at.glb');
async function horse(seed = 17) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new Texture() }));
  const { scene, animations } = await loader.parseAsync(new Uint8Array(bytes).buffer, '');
  const ctx = { camera: new PerspectiveCamera(), quality: 'high', atmosphere: { wind: { strength: 0 } }, rng: createRng(seed) };
  return new Steed(ctx as unknown as GameContext, scene, animations);
}

// klip.py planted/lowest: nalın uç ve ökçesi. Aynı noktayı iki kare izleyerek yuvarlanmayı ayır.
const DT = 1 / 240, CONTACT = 0.01;
function slip(h: Steed, speed: number) {
  const motion = { speed };
  const feet = ['toynakL', 'toynakR', 'arttoynakL', 'arttoynakR'].map(name => ({
    bone: h.object.getObjectByName(name)!, toe: name.startsWith('art') ? -49 : -52, back: name.startsWith('art') ? 31 : 25,
    tip: new Vector3(), heel: new Vector3(), lastTip: new Vector3(), lastHeel: new Vector3(),
    down: false, distance: 0, frames: 0, count: 0,
  }));
  for (let i = 0; i < 60; i++) h.update(1 / 60, motion);
  let travel = 0, time = 0, low = 0;
  for (let i = 0; i < 3 / DT; i++) {
    h.object.position.z -= speed * DT;
    h.update(DT, motion);
    h.object.updateMatrixWorld();
    for (const f of feet) {
      const { tip, heel, lastTip, lastHeel, bone } = f;
      tip.set(0, -40 / 448, f.toe / 448).applyMatrix4(bone.matrixWorld);
      heel.set(0, -40 / 448, f.back / 448).applyMatrix4(bone.matrixWorld);
      low = Math.min(low, tip.y, heel.y);
      const down = Math.min(tip.y, heel.y) <= CONTACT;
      if (down && f.down) {
        const front = tip.y + lastTip.y < heel.y + lastHeel.y, a = front ? tip : heel, b = front ? lastTip : lastHeel;
        f.distance += Math.hypot(a.x - b.x, a.z - b.z);
        f.frames++;
      }
      if (!down && f.down) {
        if (f.frames > 0 && i > f.frames + 1) { travel += f.distance; time += f.frames * DT; f.count++; }
        f.frames = f.distance = 0;
      }
      f.down = down; lastTip.copy(tip); lastHeel.copy(heel);
    }
  }
  const count = feet.reduce((n, f) => n + f.count, 0);
  return { speed, cm: +(100 * travel / count).toFixed(2), percent: +(100 * travel / (speed * time)).toFixed(2),
    ms: Math.round(1000 * time / count), low: Math.round(100 * low), steps: Math.min(...feet.map(f => f.count)) };
}

// f4a7f44, aynı hız sırası ve temas eşiği. Her tam hızın yanında karışım ortaları ve doğal tam hız.
const BEFORE = [
  [2, 13.56], [2.45, 19.82], [3, 12.48], [4, 11.22], [4.65, 11.21], [5, 6], [6, 5.79], [7, 6.11], [7.55, 11.3],
  [8, 16.07], [9, 6.88], [10, 6.81], [11, 6.84], [12, 6.68], [13, 11], [14, 11.27], [14.29, 10.93],
  [15, 10.7], [16, 10.43], [17, 10.36], [18, 10.21], [19, 10.01], [20, 12.32], [21, 17.14], [22, 21.8], [23, 26.83],
  [24, 31.47], [25, 36.32], [26, 41.07], [27, 45.24], [28, 50.08], [29, 53.65], [30, 58.4], [31, 61.99], [32, 65.55], [33, 69.8],
] as const;

it('düz zeminde basan dört nalın dünya uzayında kayması', { timeout: 20000 }, async () => {
  const h = await horse();
  const rows = BEFORE.map(([speed, before]) => ({ before, ...slip(h, speed) }));
  console.table(rows);
  for (const r of rows) {
    expect(r.steps, String(r.speed)).toBeGreaterThanOrEqual(2);
    expect(r.ms, String(r.speed)).toBeGreaterThan(28);
    expect(r.cm, String(r.speed)).toBeLessThan(r.before / 3);
    expect(r.percent, String(r.speed)).toBeLessThan(5);
    expect(r.low, String(r.speed)).toBeGreaterThanOrEqual(-1);
  }
  h.dispose();
});

it.runIf(process.env.AT_OLC)('ısınmış atın güncellemesi, ms/kare', { timeout: 20000 }, async () => {
  const h = await horse(), m = { speed: 33, turn: 0.6 };
  for (const speed of [33, 12]) {
    m.speed = speed;
    const rates = [];
    for (let j = -2; j < 7; j++) {
      const start = performance.now();
      for (let i = 0; i < 2000; i++) h.update(1 / 60, m);
      if (j >= 0) rates.push((performance.now() - start) / 2000);
    }
    console.log(speed, rates.sort((a, b) => a - b)[3]);
  }
  h.dispose();
});

function run(h: Steed, speed: number, frames: number, turn = 0) {
  for (let i = 0; i < frames; i++) h.update(1 / 60, { speed, turn });
}

it('hız eşiğinin iki yanındaki pozlar ve evreler birbirine yakın kalır', async () => {
  const a = await horse(), b = await horse();
  for (const speed of [2.5, 4.9, 8, 12.5]) {
    run(a, speed - 0.01, 20); run(b, speed + 0.01, 20);
    expect(Math.abs(a.phase - b.phase)).toBeLessThan(0.025);
    for (const name of ['sirt', 'bas', 'kurekR', 'uylukL']) {
      expect(a.object.getObjectByName(name)!.quaternion.angleTo(b.object.getObjectByName(name)!.quaternion)).toBeLessThan(0.09);
    }
  }
  a.dispose(); b.dispose();
});

it('tam hızda adım küçük farklarla uzar, aynı tohum aynı evreyi verir', async () => {
  const a = await horse(), b = await horse(), c = await horse(18), lengths = [];
  let last = 0;
  for (let i = 1; i <= 360; i++) {
    const before = a.phase;
    run(a, 33, 1); run(b, 33, 1); run(c, 33, 1);
    if (before > a.phase) {
      const at = i - a.phase / (1 + a.phase - before);
      if (last > 60) lengths.push((at - last) * 33 / 60);
      last = at;
    }
  }
  expect(a.phase).toBe(b.phase);
  expect(a.phase).not.toBe(c.phase);
  expect(Math.min(...lengths)).toBeGreaterThan(8.9);
  expect(Math.max(...lengths) - Math.min(...lengths)).toBeGreaterThan(0.04);
  expect(Math.max(...lengths) - Math.min(...lengths)).toBeLessThan(0.5);
  a.dispose(); b.dispose(); c.dispose();
});

it('boyun ve sırt içe kıvrılır, kulak, yele, kuyruk ve dizgin dönüşü izler', async () => {
  const a = await horse(), b = await horse();
  run(a, 18, 60, 1); run(b, 18, 60, -1);
  const diff = (name: string) => a.object.getObjectByName(name)!.rotation.y - b.object.getObjectByName(name)!.rotation.y;
  expect(diff('sirt')).toBeGreaterThan(0.02);
  expect(diff('boyun2')).toBeGreaterThan(0.04);
  expect(a.reins[0].position.x).toBeLessThan(b.reins[0].position.x);
  for (const name of ['kulakL', 'yele2R', 'kuyruk3']) expect(Math.abs(diff(name))).toBeGreaterThan(0.01);
  run(a, 18, 4); run(b, 18, 4);
  expect(Math.abs(diff('kuyruk3'))).toBeGreaterThan(0.01);
  const q = a.object.getObjectByName('boyun2')!.quaternion.clone();
  for (let i = 0; i < 30; i++) a.update(0, { speed: 18 });
  expect(q.angleTo(a.object.getObjectByName('boyun2')!.quaternion)).toBeLessThan(0.001);
  a.hold('dinlenme', 0.4); b.hold('dinlenme', 0.4);
  expect(diff('sirt')).toBeCloseTo(0);
  expect(a.reins[0].position.x).toBe(b.reins[0].position.x);
  a.dispose(); b.dispose();
});

it('tam hızda bacakların açısal hızı anahtar karede sıçramaz', async () => {
  const h = await horse();
  run(h, 33, 60);
  let worst = 0;
  const legs = ['kurekL', 'kurekR', 'uylukL', 'uylukR', 'baldirR', 'onkolL'].map(name => {
    const q = h.object.getObjectByName(name)!.quaternion;
    return { q, last: q.clone(), delta: q.clone() };
  });
  for (let i = 0; i < 240; i++) {
    h.update(DT, { speed: 33 });
    for (const { q, last, delta } of legs) {
      last.invert().multiply(q).normalize();
      if (i > 0) worst = Math.max(worst, delta.angleTo(last));
      delta.copy(last); last.copy(q);
    }
  }
  expect(worst).toBeLessThan(0.08);
  h.dispose();
});

it('hızlanma başı uzatır, fren kaldırır, havada gövde yükselir', async () => {
  const a = await horse(), b = await horse();
  run(a, 18, 60); run(b, 18, 60);
  run(a, 19, 1); run(b, 17, 1);
  const head = (h: Steed) => h.object.getObjectByName('bas')!.rotation.x;
  expect(head(a)).toBeLessThan(head(b) - 0.01);
  let rise = 0;
  run(a, 33, 60);
  for (let i = 0; i < 30; i++) {
    run(a, 33, 1);
    b.hold('tamhiz', a.phase);
    rise = Math.max(rise, a.seat.getWorldPosition(new Vector3()).y - b.seat.getWorldPosition(new Vector3()).y);
  }
  expect(rise).toBeGreaterThan(0.035);
  a.dispose(); b.dispose();
});

it('aynı tohumla başa sarınca dönüş ve adım aynı yerden başlar', async () => {
  const h = await horse();
  run(h, 29, 80, 0.9);
  const first = h.seat.getWorldPosition(new Vector3());
  h.resetMotion();
  run(h, 29, 80, 0.9);
  expect(h.seat.getWorldPosition(new Vector3()).distanceTo(first)).toBeLessThan(1e-6);
  h.dispose();
});

it('ilk tarayıcı karesi kurulumdan önce damgalandıysa saat geri gitmez', async () => {
  const h = await horse();
  h.update(0, { speed: 33 });
  h.update(-0.2, { speed: 33 });
  expect(h.phase).toBe(0);
  h.dispose();
});

it('karışım yarıda kesildiğinde ayak sıçramaz, durunca ek hareket kalmaz', async () => {
  const a = await horse(), b = await horse();
  run(a, 4.65, 60);
  const foot = a.object.getObjectByName('arttoynakR')!, before = foot.getWorldPosition(new Vector3());
  a.play('kalkis', 0.16); a.update(0);
  expect(foot.getWorldPosition(new Vector3()).distanceTo(before)).toBeLessThan(0.002);
  a.play('havada', 0.16); a.update(0.05);
  a.play('inis', 0.16); a.update(0.05);
  run(a, 0, 60);
  expect(a.current).toBe('dinlenme');
  b.hold('dinlenme', a.phase);
  expect(a.seat.getWorldPosition(new Vector3()).distanceTo(b.seat.getWorldPosition(new Vector3()))).toBeLessThan(0.001);
  a.dispose(); b.dispose();
});

it('hızlanıp yavaşlarken nalın yolu süreklidir', async () => {
  const h = await horse();
  const feet = ['toynakL', 'toynakR', 'arttoynakL', 'arttoynakR'].map(name => ({
    bone: h.object.getObjectByName(name)!, last: new Vector3(), now: new Vector3(),
  }));
  let peak = 0, at = 0;
  for (let i = 0; i <= 360; i++) {
    const speed = 33 - Math.abs(180 - i) * 11 / 60;
    run(h, speed, 1);
    for (const f of feet) {
      f.bone.getWorldPosition(f.now);
      const step = f.now.distanceTo(f.last) - speed / 60;
      if (i && step > peak) { peak = step; at = speed; }
      f.last.copy(f.now);
    }
  }
  expect(peak, String(at)).toBeLessThan(0.28);
  h.dispose();
});

it('geçersiz lab girdisi kemiklere taşınmaz', async () => {
  const h = await horse();
  h.update(1 / 60, { speed: Infinity, turn: NaN });
  expect(h.seat.getWorldPosition(new Vector3()).toArray().every(Number.isFinite)).toBe(true);
  expect(h.current).toBe('dinlenme');
  h.dispose();
});
