import { Group, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { testWorld } from '../../combat/testkit';
import { Mount, type MountHost } from './index';

const body = vi.fn(), paint = vi.fn();
vi.mock('../../creatures/at', () => ({
  createSteed: async () => ({ object: new Group(), seat: new Group(), setStage() {}, setQuality() {}, update() {}, dispose: body }),
}));
vi.mock('../../fx/steed', () => ({ SteedFx: class { object = new Group(); dispose = paint; } }));
vi.mock('./cast', () => ({ warmCast: async () => {} }));

function mounted() {
  const { ctx } = testWorld();
  const on = { host: { nature: { cloudAt: () => -Infinity }, solids: ctx.solids, clock: { alpha: 0 } }, motion: { grounded: true, pos: new Vector3() }, frozen: () => false, eye: () => 0 };
  return new Mount(ctx, on as unknown as MountHost);
}

it('ilk ıslıkta hazırlık başlar ama yanıt anından önce at görünmez', () => {
  const mount = mounted(), prepare = vi.spyOn(mount, 'prepare').mockResolvedValue();
  mount.press(); expect(prepare).toHaveBeenCalledOnce(); expect(mount.here).toBe(false);
  mount.dispose();
});

it('ısınma yarım kalınca hem beden hem boya bırakılır, tekrar denenebilir', async () => {
  const mount = mounted();
  await mount.prepare(async () => { throw new Error('yarım'); });
  expect(mount.body).toBeNull(); expect(body).toHaveBeenCalledOnce(); expect(paint).toHaveBeenCalledOnce();
  await mount.prepare(); expect(mount.body).not.toBeNull(); mount.dispose();
  expect(body).toHaveBeenCalledTimes(2); expect(paint).toHaveBeenCalledTimes(2);
});

it('gölge hazırlığı reddedilince geçici malzemeyi bırakır', async () => {
  const { warmCast } = await vi.importActual<typeof import('./cast')>('./cast');
  const { Mesh, MeshDepthMaterial } = await import('three');
  const mesh = new Mesh(), { ctx } = testWorld(), release = vi.spyOn(MeshDepthMaterial.prototype, 'dispose');
  mesh.castShadow = true;
  ctx.renderer.compileAsync = async () => { throw new Error('kesildi'); };
  try {
    await expect(warmCast(ctx, mesh)).rejects.toThrow('kesildi');
    expect(release).toHaveBeenCalledOnce();
  } finally { release.mockRestore(); }
});
