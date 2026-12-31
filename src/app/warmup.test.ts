import { DirectionalLight, Light, Group, InstancedMesh, Mesh, MeshBasicMaterial, MeshLambertMaterial, Scene, Texture } from 'three';
import { expect, test, vi } from 'vitest';
import { reveal } from '../fx/warm';
import type { Game } from '../core/game';
import { compile, frame, only, warmAll, warmEarly } from './warmup';

test('arka plandaki yeni malzemeler karelere bölünür, ağlar yerinde kalır', async () => {
  const parts = Array.from({ length: 5 }, () => new Mesh());
  const root = new Group().add(...parts), batches: number[] = [];
  const renderer = {
    info: { programs: [] }, getContext: () => ({ getExtension() {}, flush() {} }),
    getRenderTarget() {}, setRenderTarget() {},
    compile(batch: Group) { batches.push(batch.children.length); },
  };
  const pause = vi.fn(async () => {});
  await compile({ renderer, scene: new Scene() } as unknown as Game['ctx'], root, () => {}, pause);
  expect(batches).toEqual([2, 2, 1]);
  expect(pause).toHaveBeenCalledTimes(2);
  expect(parts.every((mesh) => mesh.parent === root)).toBe(true);
});

test('at başlıkla derlenir, ilk tam çizimi bekler ve sahneye erken girmez', async () => {
  let ready!: () => void;
  const title = new Promise<void>((done) => { ready = done; });
  const scene = new Scene(), horse = new Mesh();
  const renderer = {
    info: { programs: [] }, properties: { get: () => ({}) },
    getContext: () => ({ getExtension() {}, flush() {}, fenceSync: () => null }),
    getRenderTarget() {}, setRenderTarget() {}, compile: vi.fn(), render: vi.fn(),
  };
  const work = warmEarly({ renderer, scene } as unknown as Game['ctx'], horse, title);
  expect(renderer.compile).toHaveBeenCalledOnce();
  expect(renderer.render).not.toHaveBeenCalled();
  ready();
  await work;
  expect(renderer.render).toHaveBeenCalledOnce();
  expect(horse.parent).toBeNull();
});

test('başlıktan önce aynı gölge programı bir kere çizilir, gizli büyünün dokusu sonraya kalır', async () => {
  const scene = new Scene(), program = {}, order: string[] = [];
  for (let i = 0; i < 2; i++) {
    const wall = new InstancedMesh(undefined, new MeshLambertMaterial(), 1);
    wall.castShadow = true;
    scene.add(wall);
  }
  const map = new Texture();
  map.image = { width: 1, height: 1 };
  const spell = new Mesh(undefined, new MeshBasicMaterial({ map }));
  spell.visible = false;
  scene.add(spell);
  const gpu = {
    getExtension() {}, flush() {}, fenceSync: () => ({}), TIMEOUT_EXPIRED: 1,
    clientWaitSync: vi.fn().mockReturnValueOnce(1).mockReturnValue(0), deleteSync: vi.fn(),
  };
  const renderer = {
    info: { programs: [] }, properties: { get: () => ({ currentProgram: program }) },
    getContext: () => gpu,
    getRenderTarget() {}, setRenderTarget() {}, compile: vi.fn(), initTexture: vi.fn(),
    render: () => { order.push('örnek'); },
  };
  const game = { ctx: { renderer, scene }, advance() {}, render: () => { order.push('gölge'); } };
  await warmAll(game as unknown as Game, (progress) => { if (progress === 1) order.push('başlık'); }, true);
  expect(order).toEqual(['gölge', 'örnek', 'başlık']);
  expect(gpu.clientWaitSync).toHaveBeenCalledTimes(3);
  expect(gpu.deleteSync).toHaveBeenCalledTimes(2);
  expect(renderer.initTexture).not.toHaveBeenCalled();
  expect(spell.visible).toBe(false);
});

test('gizli sahne ve at aynı karede ekran kartına yük bindirmez', async () => {
  vi.useFakeTimers();
  const frames: FrameRequestCallback[] = [], done: string[] = [];
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
  vi.stubGlobal('cancelAnimationFrame', () => {});
  const draw = async (): Promise<void> => {
    for (const cb of frames.splice(0)) cb(performance.now());
    await vi.advanceTimersByTimeAsync(1);
  };
  try {
    const scene = frame().then(() => done.push('sahne')), mount = frame().then(() => done.push('at'));
    await draw();
    expect(done).toEqual(['sahne']);
    await draw();
    await Promise.all([scene, mount]);
    expect(done).toEqual(['sahne', 'at']);
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});

/** Yerleşim örnekleri sahnedeki ağın kendisidir; hazırlık kökü sahneye eklenince ağ iki kez gezilir. */
function twice(): { scene: Scene; house: Mesh; root: Group } {
  const scene = new Scene(), house = new Mesh(), root = new Group();
  scene.add(house); root.children.push(house); scene.add(root);
  return { scene, house, root };
}

test('hazırlıkta iki kez gezilen ağ yine görünür kalır', () => {
  const { scene, house } = twice();
  only(scene, new Set())();
  expect(house.layers.mask).toBe(1);
});

test('gizli duran ağ hazırlıktan sonra yine gizlidir', () => {
  const { scene, house, root } = twice();
  house.visible = false;
  reveal(scene)(); reveal(root)();
  expect(house.visible).toBe(false);
});

test('ışık içeren hazırlıkta sahne bir kez taranır, ışık ikinci kez sayılmaz', async () => {
  const scene = new Scene(), a = new Mesh(), b = new Mesh();
  const root = new Group().add(a, new Group().add(b, new DirectionalLight()));
  scene.add(root);
  const batches: Mesh[][] = [];
  const renderer = {
    info: { programs: [] }, getContext: () => ({ getExtension() {}, flush() {} }),
    getRenderTarget() {}, setRenderTarget() {},
    compile(batch: Group) {
      const meshes: Mesh[] = [];
      batch.traverse((o) => { expect(o).not.toBeInstanceOf(Light); if (o instanceof Mesh) meshes.push(o); });
      batches.push(meshes);
    },
  };
  await compile({ scene, renderer } as unknown as Game['ctx'], root, () => {});
  expect(batches).toHaveLength(1); expect(batches[0]).toEqual([a, b]);
  expect(a.parent).toBe(root);
});
