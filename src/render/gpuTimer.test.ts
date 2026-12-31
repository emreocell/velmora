import { expect, it, vi } from 'vitest';
import { FrameTimer } from './gpuTimer';
import { Pace } from './pace';

function context(supported = true) {
  return {
    getExtension: () => supported, createQuery: () => ({}), deleteQuery: vi.fn(),
    beginQuery: vi.fn(), endQuery: vi.fn(), QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2,
    getQueryParameter: vi.fn((_query: WebGLQuery, key: number): boolean | number => key === 1 ? true : 20_000_000),
    getParameter: () => false,
  };
}

it('beklerken GPU kuyruğunu büyütmez, kopuk ölçümü atar ve havuzu bırakır', () => {
  const gl = context(), timer = new FrameTimer(gl as unknown as WebGL2RenderingContext);
  for (let i = 0; i < 60; i++) { timer.begin(); timer.end(); }
  expect(gl.beginQuery.mock.calls.length).toBeLessThan(60);
  expect(gl.endQuery).toHaveBeenCalledTimes(gl.beginQuery.mock.calls.length);
  gl.getQueryParameter.mockReturnValueOnce(false);
  expect(timer.poll()).toBe(0);
  gl.getParameter = () => true;
  expect(timer.poll()).toBe(0);
  gl.getParameter = () => false;
  timer.begin(); timer.end();
  expect(timer.poll()).toBe(20);
  timer.dispose();
  expect(gl.deleteQuery).toHaveBeenCalledTimes(gl.beginQuery.mock.calls.length - 1);
});

it('uzantı yokken iki ağır pencere bekler', () => {
  const gl = context(false), timer = new FrameTimer(gl as unknown as WebGL2RenderingContext);
  const pace = new Pace();
  pace.adaptive = true;
  for (let t = 0; t <= 1200; t += 30) {
    pace.due(t);
    pace.measure(timer);
    timer.begin(); timer.end();
    if (t < 1200) expect(pace.scale).toBe(1);
  }
  expect(pace.scale).toBeLessThan(1);
  expect(gl.beginQuery).not.toHaveBeenCalled();
});

it('işlemci gecikmesini ve bekleyen sorguları saymaz, GPU aşımına tek pencerede yanıt verir', () => {
  const pace = new Pace();
  for (let i = 0; i < 100; i++) pace.sample(40, i % 2 ? 0 : 10);
  expect(pace.scale).toBe(1);
  pace.sample(1000);
  for (let i = 0; i < 28; i++) pace.sample(20, i % 2 ? 0 : 18);
  expect(pace.scale).toBeLessThan(1);
  pace.cap = 30;
  for (let i = 0; i < 400; i++) pace.sample(40, 20);
  expect(pace.scale).toBe(1);
});
