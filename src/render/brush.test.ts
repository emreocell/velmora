import { type BufferGeometry, type Mesh, PerspectiveCamera, type RawShaderMaterial, Scene, Vector2, Vector3, type WebGLRenderer } from 'three';
import { expect, it } from 'vitest';
import { Post } from './post';

it('1080p fırça karşılıklı sekiz dilimi aynı yarıçapla toplar', () => {
  const scene = new Scene();
  let brush: RawShaderMaterial | undefined, tensors = 0;
  const renderer = {
    info: { autoReset: true }, autoClear: true,
    getDrawingBufferSize: (v: Vector2) => v.set(1920, 1080),
    initRenderTarget() {}, setRenderTarget() {},
    render(s: Scene) {
      if (s === scene) return;
      const material = (s.children[0] as Mesh<BufferGeometry, RawShaderMaterial>).material;
      if (material.uniforms.uRadius) brush = material;
      if (material.fragmentShader.includes('x * x, y * y, x * y')) tensors++;
    },
  } as unknown as WebGLRenderer;
  const post = new Post(renderer, 'high');
  post.render(scene, new PerspectiveCamera(), new Vector3(), 0);
  expect(tensors).toBe(1);
  expect(brush!.uniforms.uRadius!.value).toBe(3.6);
  const shader = brush!.fragmentShader;
  expect(shader.match(/textureLod\(uSource, sourceUv\(vUv [+-] o \* uTexel/g)).toHaveLength(2);
  expect(shader.slice(shader.indexOf('bool flatColor'), shader.indexOf('const float FLAT_ENERGY')).includes('return false')).toBe(true);
  expect(shader.includes('c + d')).toBe(true);
  expect(shader.includes('c - d')).toBe(true);
  post.dispose();
});

it('toplam ve farktan iki dilimin renk ve kare toplamları geri çıkar', () => {
  for (const [x, y, w, v] of [[0, 1, 0, 1], [.03, .72, .38, .11], [.84, .84, .16, .16]] as const) {
    for (const n of [1, 2]) {
      const a = x ** n, b = y ** n;
      const sum = (a + b) * (w + v), diff = (a - b) * (w - v);
      expect((sum + diff) / 2).toBeCloseTo(a * w + b * v, 12);
      expect((sum - diff) / 2).toBeCloseTo(a * v + b * w, 12);
    }
  }
});
