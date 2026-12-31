import { Group, Mesh, MeshBasicMaterial, Texture, type WebGLRenderer } from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { expect, it, vi } from 'vitest';
import { Assets } from './assets';

it('ekran kapandığında bekleyen model atlası geri getirmez, doku bir kez bırakılır', async () => {
  const renderer = { extensions: { has: () => false }, capabilities: { isWebGL2: true, getMaxAnisotropy: () => 1 } } as unknown as WebGLRenderer;
  const assets = new Assets(renderer), scene = new Group(), map = new Texture(), tex = new Texture<HTMLImageElement>();
  map.name = 'boya.jpg'; scene.add(new Mesh(undefined, new MeshBasicMaterial({ map })));
  const release = vi.spyOn(tex, 'dispose');
  vi.stubGlobal('document', { baseURI: 'http://localhost/' });
  try {
    vi.spyOn(assets['gltf'], 'loadAsync').mockResolvedValue({ scene, animations: [] } as unknown as GLTF);
    vi.spyOn(assets['images'], 'loadAsync').mockResolvedValue(tex);
    const pending = Promise.all([assets.loadModel('models/koy/tekne.glb'), assets.loadTexture('resim.jpg')]);
    assets.dispose(); await pending;
    expect(release).toHaveBeenCalledOnce();
    expect([assets['models'].size, assets['textures'].size, assets['atlases'].size]).toEqual([0, 0, 0]);
  } finally { vi.unstubAllGlobals(); }
});
