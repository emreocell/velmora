/// <reference types="node" />
import { readFileSync, statSync } from 'node:fs';
import { AnimationMixer, type SkinnedMesh, Texture, Vector3, type Mesh, type Object3D } from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { GameContext } from '../../contracts';
import { Arsenal } from './arsenal';
import { GAIT, Gait } from './gait';
import { testWorld } from '../../combat/testkit';
import { loadWeapons } from './weapons';
import { Hero, ARMS_DIR, STRIDE_SPEED } from './index';
import { loadNight } from './night';

const DIR = 'public/' + ARMS_DIR;
const CLIPS = ['idle', ...GAIT, 'stop', 'stop_r', 'turn_l', 'turn_r', 'roll', 'tumble', 'collapse', 'rise', 'swim', 'tread', 'jump', 'fall', 'land', 'dash', 'ride', 'cast_light', 'cast_heavy', 'hit', 'sword_1', 'sword_2', 'sword_3', 'bow_draw', 'bow_release', 'talk', 'sheathe', 'draw', 'reach', 'reach_l', 'sword_1_draw', 'fidget_shoulders', 'fidget_look', 'fidget_hilt'];
const load = (file: string): Promise<GLTF> => { const b = readFileSync(DIR + file); return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, ''); };

describe('kahraman modeli', () => {
  let gltf: GLTF, model: Object3D;
  beforeAll(async () => { const [body, clips] = await Promise.all([load('bas.glb'), load('klipler.glb')]); model = body.scene; gltf = clips; });

  it('koşuda aynı takımı tekrar kurmaz, silah değişince adım evresi korunur', async () => {
    const { ctx } = testWorld(), { scene } = await load('bas.glb');
    const hero = new Hero(ctx, scene, gltf.animations, { map: new Texture(), share: new Texture() }, { model: load, skin: async () => ({ map: new Texture(), share: new Texture() }) }, await loadWeapons(ctx, DIR, {}));
    const map = vi.spyOn(GAIT, 'map');
    try {
      hero.play('gait', { phase: .4 }); hero.play('gait');
      hero.setWeapon('staff'); hero.play('gait');
      expect(hero.phase).toBeCloseTo(.4);
      expect(hero.playing()).toBe(hero.playing('upper'));
      expect(map).not.toHaveBeenCalled();
    } finally { map.mockRestore(); hero.dispose(); }
  });

  it('bütçeye uyar', () => {
    let triangles = 0; model.traverse((o) => { const g = (o as Mesh).geometry; if (g?.index) triangles += g.index.count / 3; });
    expect(triangles).toBeLessThanOrEqual(23000);
    const files = ['bas.glb', 'klipler.glb', 'bas.webp', 'bas.pay.webp', ...['asa', 'kilic', 'yay'].flatMap((f) => [f + '.glb', f + '.webp', f + '-pay.webp'])].map((f) => statSync(DIR + f).size);
    expect(Math.max(...files)).toBeLessThan(1 << 20); expect(files.reduce((a, b) => a + b)).toBeLessThan(3.5 * (1 << 20));
  });

  it('oyunun istediği her doku diskte durur', async () => {
    const asked: string[] = [], ctx = { loadTexture: (url: string) => { asked.push(url); return Promise.resolve(new Texture()); } } as unknown as GameContext;
    const arsenal = new Arsenal(ctx, ARMS_DIR); await Promise.all([...(['sword', 'staff', 'bow'] as const).map((w) => arsenal.coat(w)), loadNight(ctx)]);
    expect(asked.length).toBe(7); for (const url of asked) expect(statSync('public/' + url).size, url).toBeGreaterThan(1000);
  });

  it('her silah kademesinin dosyası var ve 400 KB altındadır', () => {
    for (const part of ['kilic', 'asa', 'yay', 'kin']) for (const tier of ['', 2, 3, 4]) expect(statSync(`${DIR}${part}${tier}.glb`).size, `${part}${tier}`).toBeLessThan(400 * 1024);
  });

  it('iskelet, tutma noktaları ve klipler tam', () => {
    const { bones } = (model.getObjectByName('ten') as SkinnedMesh).skeleton;
    for (const b of ['hips', 'spine', 'chest', 'neck', 'head', 'bag']) expect(bones.map((x) => x.name)).toContain(b);
    expect(model.getObjectByName('hand_r')?.parent?.name).toBe('wrist_r'); expect(model.getObjectByName('hand_l')?.parent?.name).toBe('wrist_l');
    for (const c of CLIPS) expect(gltf.animations.map((a) => a.name)).toContain(c);
  });

  it('döngüler dikişsiz kapanır', () => {
    for (const name of ['idle', ...GAIT, 'fall', 'ride', 'talk', 'swim', 'tread']) for (const t of gltf.animations.find((a) => a.name === name)!.tracks) {
      const n = t.getValueSize(), v = t.values, end = v.length - n; let same = 0, flip = 0;
      for (let i = 0; i < n; i++) { same = Math.max(same, Math.abs(v[i]! - v[end + i]!)); flip = Math.max(flip, Math.abs(v[i]! + v[end + i]!)); }
      expect(Math.min(same, flip), `${name} ${t.name}`).toBeLessThan(0.002);
    }
  });

  // Ayak yere basarken dünyada durmalı: kahraman -z yönünde STRIDE_SPEED ile ilerler, ayak ucu aynı hızla geri gider.
  for (const name of ['walk', 'jog', 'run'] as const) it(`${name}: basan ayak kaymaz`, () => {
    const clip = gltf.animations.find((a) => a.name === name)!, mixer = new AnimationMixer(model), speed = STRIDE_SPEED[name];
    mixer.clipAction(clip).play();
    const ball = new Vector3(), toe = model.getObjectByName('toe_r')!, dt = 1 / 120; let last: number | null = null, slip = 0, contact = 0;
    for (let t = 0; t < clip.duration; t += dt) {
      mixer.setTime(t); model.updateMatrixWorld(true); toe.getWorldPosition(ball);
      const planted = Math.abs(ball.y - 0.034) < 0.003;
      if (planted && last !== null) { slip = Math.max(slip, Math.abs((ball.z - last) - speed * dt)); contact += dt; }
      last = planted ? ball.z : null;
    }
    mixer.stopAllAction();
    expect(contact).toBeGreaterThan(clip.duration * 0.05);
    expect(slip / dt).toBeLessThan(speed * 0.12);
  });

  // Takım harmanlanırken de basan ayak yerde durur: her hızda ve yönde ayağın en durgun beşte birinde dünyadaki hızı küçüktür.
  it.each([[0, -0.8, 0], [0, -1.3, 0], [0, -2.4, 0], [0, -3.4, 0], [0, -5, 0], [0, -6.8, 0], [2.4, 0, 1], [-2.4, 0, 1], [0, 2.4, 1], [1.8, -1.8, 1], [-1.8, 1.8, 1]])('adım takımı (%f, %f) m/s', (side, back, footwork) => {
    const mixer = new AnimationMixer(model), clips = GAIT.map((n) => gltf.animations.find((a) => a.name === n)!), gait = new Gait(clips.map((c) => c.duration)), toes = ['toe_r', 'toe_l'].map((n) => model.getObjectByName(n)!), last = toes.map(() => new Vector3()), now = new Vector3(), dt = 1 / 120;
    gait.update(0, side, back, footwork, false); const actions = clips.map((c, i) => { const a = mixer.clipAction(c).play(); a.setEffectiveWeight(gait.shares[i]!); a.setEffectiveTimeScale(gait.rates[i]!); return a; });
    expect(gait.shares.reduce((a, b) => a + b)).toBeCloseTo(1, 5);
    const speeds: number[] = [];
    for (let i = 0; i < 160; i++) {
      mixer.update(dt); model.updateMatrixWorld(true);
      toes.forEach((toe, k) => {
        toe.getWorldPosition(now); if (i > 0) speeds.push(Math.hypot((now.x - last[k]!.x) / dt * gait.stride + side, (now.z - last[k]!.z) / dt * gait.stride + back));
        last[k]!.copy(now);
      });
    }
    for (const a of actions) a.stop(); mixer.uncacheRoot(model);
    const still = speeds.sort((a, b) => a - b).slice(0, speeds.length / 5), slip = still.reduce((a, b) => a + b) / still.length; if (process.env.KAYMA) console.log(`kayma ${side} ${back}: ${slip.toFixed(2)} m/s`);
    expect(slip, 'ortalama kayma, m/s').toBeLessThan(Math.max(0.25, Math.hypot(side, back) * 0.2));
  });
});
