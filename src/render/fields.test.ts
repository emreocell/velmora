import { type Mesh, PerspectiveCamera, RedFormat, RGFormat, Scene, type ShaderMaterial, Vector3, type WebGL3DRenderTarget, type WebGLRenderer } from 'three';
import { it, expect } from 'vitest';
import type { GameContext } from '../contracts';
import { createRng } from '../core/rng';
import { BendField } from './bendField';
import { CloudVolume } from './cloudVolume';

it('bulut kütlesi ve ışık iki, pürüz tek kanal kullanır', () => {
  const formats = new Map<number, number>();
  const renderer = {
    render() {}, setRenderTarget(t: WebGL3DRenderTarget | null) { if (t) formats.set(t.width, t.texture.format); },
  } as unknown as WebGLRenderer;
  const cloud = new CloudVolume(renderer, new Scene(), createRng(1), {}, 'high');
  cloud.update(new Vector3(), new Vector3(0, 1, 0), new Vector3(), 1, () => 0);
  expect([...formats]).toEqual([[128, RGFormat], [32, RedFormat], [64, RGFormat]]);
  cloud.dispose();
});

it('ot alanı yalnız canlı itme ve yerdeki yürüyenleri sırayla gezer', () => {
  const seen: number[][] = [];
  const renderer = {
    clear() {}, setRenderTarget() {},
    render(scene: Scene) {
      const u = ((scene.children[0] as Mesh).material as ShaderMaterial).uniforms;
      const n = u.uImpulses?.value;
      seen.push([n, u.uWalkers?.value, ...(n ? u.uImpulse!.value.slice(0, n).map((v: Vector3) => v.x) : [])]);
    },
  } as unknown as WebGLRenderer;
  const walkers = [{ position: new Vector3(), radius: 1 }, { position: new Vector3(0, 2, 0), radius: 1 }];
  const ctx = { quality: 'high', renderer, camera: new PerspectiveCamera(), atmosphere: { impulse() {} },
    combat: { query: (_p: Vector3, _r: number, team: string) => team === 'player' ? walkers : [] }, terrain: { heightAt: () => 0 } } as unknown as GameContext;
  const field = new BendField(ctx);
  ctx.atmosphere.impulse(4, 3, 2, 1, 0.05);
  ctx.atmosphere.impulse(8, 3, 2, -1, 0.2);
  field.update(renderer, 0.03);
  walkers.length = 0;
  field.update(renderer, 0.03);
  field.reset();
  field.update(renderer, 0.03);
  expect(seen).toEqual([[2, 1, 4, 8], [1, 0, 8], [0, 0]]);
  field.dispose();
});

it('otun yatış dokusu telefonda yarı boydadır, düzey değişince yeniden boyutlanır', () => {
  const sizes: number[] = [], renderer = { setRenderTarget: (t: { width: number } | null) => { if (t) sizes.push(t.width); }, clear() {}, render() {} } as unknown as WebGLRenderer;
  const field = new BendField({ quality: 'low', renderer, atmosphere: { impulse() {} } } as unknown as GameContext);
  for (const q of ['mid', 'high', 'low'] as const) field.setQuality(q);
  expect(sizes).toEqual([192, 192, 384, 384, 192, 192]); field.dispose();
});
