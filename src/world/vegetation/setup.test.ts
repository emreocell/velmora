import { PerspectiveCamera, Scene, Texture, type ShaderMaterial, type WebGLRenderTarget } from 'three';
import { expect, it, vi } from 'vitest';
import type { GameContext } from '../../contracts';
import { createRng } from '../../core/rng';
import { growTree, TREE_KINDS } from './treeShape';
import { Trees } from './trees';
import * as nursery from './forest';

it('işçinin gönderdiği gövde ve yapraklar aynı tohumun bütün özniteliklerini korur', () => {
  const seed = 14, rng = createRng(seed);
  const data = nursery.growForest(seed);
  const copy = structuredClone(data, { transfer: nursery.buffers(data) });
  for (const kind of TREE_KINDS) {
    const a = growTree(kind, rng.fork(`agac-${kind}`)), b = nursery.restoreTree(copy[kind]);
    expect(b.frame).toBe(a.frame);
    for (const part of ['wood', 'leaves'] as const) {
      const old = a[part], fresh = b[part];
      expect(!!fresh).toBe(!!old);
      if (!old || !fresh) continue;
      expect(Object.keys(fresh.attributes)).toEqual(Object.keys(old.attributes));
      for (const key of Object.keys(old.attributes)) {
        const x = old.getAttribute(key), y = fresh.getAttribute(key);
        expect([y.itemSize, y.normalized, y.array.constructor]).toEqual([x.itemSize, x.normalized, x.array.constructor]);
        const bytes = new Uint8Array(x.array.buffer); expect(new Uint8Array(y.array.buffer).every((v, i) => v === bytes[i])).toBe(true);
      }
      expect(fresh.index?.array).toEqual(old.index?.array);
    }
  }
});

it('uzak ağaç renk ve normal atlasına yön başına bir kere çizilir', async () => {
  const scene = new Scene(), out: number[] = [], atlas: WebGLRenderTarget[] = [];
  let target: WebGLRenderTarget | null = null;
  const renderer = {
    autoClear: true, setRenderTarget(t: WebGLRenderTarget | null) { target = t; }, getRenderTarget: () => null,
    getClearColor: vi.fn(), getClearAlpha: vi.fn(), setClearColor: vi.fn(), clear() {},
    getContextAttributes: () => ({ premultipliedAlpha: true }), getContext: () => ({ clearBufferfv() {} }),
    render() { atlas.push(target!); out.push(target!.textures.filter((t) => t.generateMipmaps).length); },
  };
  const ctx = { scene, renderer, quality: 'high', camera: new PerspectiveCamera(), rng: createRng(1), loadTexture: async () => new Texture() };
  const trees = new Trees(ctx as unknown as GameContext, [{ kind: 'oak', x: 0, y: 0, z: 0, scale: 1, turn: 0 }]);
  await trees.init();
  expect(out).toEqual([0, 2]); expect(renderer.autoClear).toBe(true); expect(target).toBeNull();
  const far = scene.getObjectByName('uzak ağaç')!;
  const u = (far as unknown as { material: ShaderMaterial }).material.uniforms;
  expect(u.uColor!.value).toBe(atlas[0]!.textures[0]); expect(u.uNormal!.value).toBe(atlas[0]!.textures[1]);
  trees.dispose();
});
