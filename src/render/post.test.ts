import { type BufferGeometry, type Mesh, type RawShaderMaterial, PerspectiveCamera, Scene, Vector2, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import { expect, it } from 'vitest';
import { Post } from './post';

it.each(['low', 'mid', 'high', 'ultra'] as const)('%s ölçek taramasında aynı hedeflerin pencerelerini kullanır', (quality) => {
  const screen = new Vector2(1599, 901), seen: WebGLRenderTarget[] = [];
  const initialized: WebGLRenderTarget[] = [];
  const renderer = {
    info: { autoReset: true },
    getDrawingBufferSize: (v: Vector2) => v.copy(screen),
    initRenderTarget(target: WebGLRenderTarget) { initialized.push(target); },
    render() {},
    setRenderTarget(target: WebGLRenderTarget | null) { if (target) seen.push(target); },
  } as unknown as WebGLRenderer;
  const post = new Post(renderer, quality), camera = new PerspectiveCamera(), scene = new Scene(), sun = new Vector3();
  const draw = (scale: number): void => {
    seen.length = 0;
    post.scale = scale;
    post.render(scene, camera, sun, 0);
  };
  draw(1);
  const original = seen.slice();
  for (const scale of [0.95, 0.65, 0.85, 1]) {
    draw(scale);
    if (scale < 1 && quality !== 'low') {
      const output = seen.pop()!;
      expect(output).toBe(initialized[1]);
      expect(output.viewport.z).toBe(screen.x);
      expect(output.viewport.w).toBe(screen.y);
    }
    expect(seen).toHaveLength(original.length);
    seen.forEach((target, index) => {
      expect(target).toBe(original[index]);
      const divisor = index ? Math.round(screen.x / target.width) : 1;
      expect(target.viewport.z).toBe(Math.ceil(Math.round(screen.x * scale) / divisor));
      expect(target.viewport.w).toBe(Math.ceil(Math.round(screen.y * scale) / divisor));
    });
  }
  expect(initialized).toHaveLength(quality === 'low' ? 1 : 2);
  screen.set(1024, 768);
  draw(1);
  expect(seen[0]).not.toBe(original[0]);
  post.dispose();
});

it('güneş arkaya geçince iki huzme geçişini ve önceki huzme okumasını atlar', () => {
  const camera = new PerspectiveCamera(), scene = new Scene(), passes: string[] = [];
  const r = {
    info: { autoReset: true }, autoClear: true,
    getDrawingBufferSize: (v: Vector2) => v.set(1917, 875),
    initRenderTarget() {}, setRenderTarget() {},
    render(s: Scene) {
      if (s === scene) return;
      const m = (s.children[0] as Mesh<BufferGeometry, RawShaderMaterial>).material;
      if (m.uniforms.uSun || m.uniforms.uDepth) passes.push('huzme');
      if (m.uniforms.uBloom) passes.push(m.defines.RAYS ? 'güneşli' : 'ton');
    },
  } as unknown as WebGLRenderer;
  const post = new Post(r, 'high'), sun = new Vector3(0, 0, -1);
  post.render(scene, camera, sun, 1);
  post.render(scene, camera, sun.negate(), 1);
  post.render(scene, camera, sun.negate(), 0);
  post.render(scene, camera, sun, 1);
  expect(passes).toEqual(['huzme', 'huzme', 'güneşli', 'ton', 'ton', 'huzme', 'huzme', 'güneşli']);
  post.dispose();
});

it('tam ekran üçgeni renk hedefini silmeden yazar, sahnenin temizleme ayarını korur', () => {
  const scene = new Scene(), states: boolean[] = [];
  const r = {
    info: { autoReset: true }, autoClear: true, getDrawingBufferSize: (v: Vector2) => v.set(960, 540),
    initRenderTarget() {}, setRenderTarget() {}, render() { states.push(r.autoClear); },
  } as unknown as WebGLRenderer;
  const post = new Post(r, 'mid');
  post.render(scene, new PerspectiveCamera(), new Vector3(0, 0, -1), 1);
  expect(states[0]).toBe(true);
  expect(states.slice(1).every(v => !v)).toBe(true);
  expect(r.autoClear).toBe(true);
  post.dispose();
});
