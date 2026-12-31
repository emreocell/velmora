import { PerspectiveCamera, Vector2, Vector3 } from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { BodyView } from '../player/figure';
import type { HeroFigure } from '../player/hero/body';
import { AirState } from '../core/atmosphere';
import { paintUniforms as U } from '../render/uniforms';
import { Lens } from './lens';
import { PortraitStudio } from './portrait';

const STEP = 1 / 60;
/** Ekran boyunda tuval, çantası kapalı kahraman, akşamüstü yağmurlu bir oyun. */
function scene(draw: () => void = () => {}) {
  const size = new Vector2(390, 844), sizes: number[][] = [], camera = new PerspectiveCamera(60, 390 / 844, 0.1, 100);
  let ratio = 2;
  const renderer = {
    domElement: {}, getSize: (v: Vector2) => v.copy(size), getPixelRatio: () => ratio, getDrawingBufferSize: (v: Vector2) => v.copy(size).multiplyScalar(ratio),
    setDrawingBufferSize(w: number, h: number, r: number) { size.set(w, h); ratio = r; sizes.push([w, h, r]); }, setRenderTarget() {}, copyFramebufferToTexture() {}, render() {},
  };
  camera.position.set(5, 6, 7); camera.rotation.set(0.1, 0.2, 0); camera.updateMatrixWorld();
  const air = new AirState(), focus = new Vector3(1, 2, 3), float = { visible: true }, mesh = { visible: true };
  Object.assign(air, { hour: 21, rain: 0.4, darken: 0.3 }); air.tint.setRGB(0.5, 1.2, 0.8); U.uWind.value.w = 77; U.uWet.value = 0.6;
  const hero = { hero: { weapons: { crown: { float, fume: { mesh } } } }, object: { visible: true }, fade() {}, show: vi.fn(), settle: vi.fn(), present: vi.fn(), update() {}, tip: (v: Vector3) => v.set(232, 2, 452) };
  const world = { snap: vi.fn(), grown: true }, pace = { cap: 30, scale: 0.8, adaptive: true };
  const stage = { update() {}, late() {}, painter: { pace, depth: null, reset: () => { U.uWind.value.w = U.uWet.value = 0; }, render: draw } };
  const game = { ctx: { renderer, camera, terrain: { heightAt: () => 1 } }, air, focus, marks: { flush() {} } };
  const studio = new PortraitStudio(game as never, hero as unknown as HeroFigure, world, stage as never, new Lens()), play = {} as BodyView, done = vi.fn();
  const state = () => ({ at: camera.position.toArray(), turn: camera.quaternion.toArray(), fov: camera.fov, aspect: camera.aspect, focus: focus.toArray(), hour: air.hour, rain: air.rain, darken: air.darken, tint: air.tint.toArray(), clouds: U.uWind.value.w, wet: U.uWet.value, size: size.toArray(), ratio, pace: { ...pace }, ring: float.visible, fume: mesh.visible });
  return { studio, play, done, state, sizes, hero, world, float, camera };
}
const run = (studio: PortraitStudio, seconds: number): void => { for (let t = 0; t < seconds; t += STEP) studio.update(STEP); };

beforeEach(() => { vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage() {} }) }) }); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('çekim bitince oyun olduğu gibi geri gelir', () => { // covers: R1
  const { studio, play, done, state, sizes, hero, float, camera } = scene(), before = state();
  studio.begin('sword', play, done);
  expect(studio.holds).toBe(true);
  expect(float.visible).toBe(false);
  expect(camera.position.x).toBeGreaterThan(200);
  run(studio, 2);
  expect(studio.holds).toBe(false);
  expect(sizes[0]).toEqual([1080, 1350, 1]);
  expect(state()).toEqual(before);
  expect(hero.settle).toHaveBeenLastCalledWith(play);
  expect(hero.present).toHaveBeenLastCalledWith(null);
  expect(done).toHaveBeenCalledOnce();
  const { tip } = done.mock.calls[0]![0];
  expect(tip.x).toBeGreaterThan(0); expect(tip.x).toBeLessThan(1);
});
it('çizim bozulursa oyun yine döner, afiş resimsiz açılır', () => { // covers: R1, R2
  const { studio, play, done, state } = scene(() => { throw new Error('bağlam koptu'); }), before = state();
  studio.begin('bow', play, done); run(studio, 2);
  expect(done).toHaveBeenCalledExactlyOnceWith(null);
  expect(state()).toEqual(before);
});
it('kahraman poz veremezse de afiş bir kez açılır', () => { // covers: R2
  const { studio, play, done, hero } = scene(); hero.present.mockImplementation(() => { throw new Error('duruş yok'); });
  studio.begin('staff', play, done);
  expect(done).toHaveBeenCalledExactlyOnceWith(null);
  expect(studio.holds).toBe(false);
});
it('ekin dolmazsa sonsuza dek beklemez', () => { // covers: R2
  const { studio, play, done, world } = scene(); world.grown = false;
  studio.begin('sword', play, done); run(studio, 2);
  expect(done).not.toHaveBeenCalled();
  run(studio, 3);
  expect(done).toHaveBeenCalledOnce();
});
