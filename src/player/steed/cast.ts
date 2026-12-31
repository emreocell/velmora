import { Light, Scene, WebGLRenderTarget, type Material, type Object3D } from 'three';
import type { GameContext } from '../../contracts';
import { shadowList } from '../../render/prepare';

/** Gölge geçişi aynı ışıkları sis olmadan görür. Atın iki derinlik programı dokuları yüklemeden hazırlanır. */
export async function warmCast({ renderer, scene, camera }: GameContext, root: Object3D): Promise<void> {
  const lights = new Scene(), temporary: Material[] = [];
  scene.traverseVisible((o) => { if (o instanceof Light) lights.children.push(o); });
  const target = new WebGLRenderTarget(1, 1), before = renderer.getRenderTarget();
  try {
    let ready;
    renderer.setRenderTarget(target);
    try { ready = renderer.compileAsync(shadowList(root, temporary), camera, lights); }
    finally { renderer.setRenderTarget(before); target.dispose(); }
    await ready;
  } finally { for (const material of temporary) material.dispose(); }
}
