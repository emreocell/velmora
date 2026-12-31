import { PerspectiveCamera, Scene, Vector2, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { expect, it } from 'vitest';
import { Post } from './post';

it('MSAA derinliğini huzme veya mercek isterse çözer, hedef bağlarını korur', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(), sun = new Vector3(0, 0, 1);
  const masks: boolean[] = [], copies: number[][] = [], bound = [7, 8];
  let target: WebGLRenderTarget;
  const buffers = { __webglMultisampledFramebuffer: 2, __webglFramebuffer: 3 };
  const gl = {
    READ_FRAMEBUFFER: 0, DRAW_FRAMEBUFFER: 1, DEPTH_BUFFER_BIT: 256, NEAREST: 9728,
    blitFramebuffer(...args: number[]) { expect(bound).toEqual([2, 3]); copies.push(args); },
  };
  const r = {
    info: { autoReset: true }, autoClear: true,
    getDrawingBufferSize: (v: Vector2) => v.set(640, 360),
    initRenderTarget() {}, setRenderTarget(t: WebGLRenderTarget) { target = t; },
    render(s: Scene) { if (s === scene) masks.push(target.resolveDepthBuffer); },
    getContext: () => gl, properties: { get: () => buffers },
    state: { getBoundFramebuffer: (i: number) => bound[i], bindFramebuffer(i: number, b: number) { bound[i] = b; } },
  } as unknown as WebGLRenderer;
  const post = new Post(r, 'high');
  post.scale = .75;
  post.render(scene, camera, sun, 1);
  expect(masks).toEqual([false]);
  expect(copies).toHaveLength(0);
  expect(post.depth).toBe(post.depth);
  expect(copies).toEqual([[0, 0, 480, 270, 0, 0, 480, 270, 256, 9728]]);
  expect(bound).toEqual([7, 8]);
  post.render(scene, camera, sun, 0);
  post.render(scene, camera, sun.negate(), 1);
  post.render(scene, camera, sun, 0);
  buffers.__webglMultisampledFramebuffer = 0;
  post.render(scene, camera, sun, 0);
  expect(masks).toEqual([false, true, true, false, true]);
  expect(copies).toHaveLength(1);
  post.dispose();
});
