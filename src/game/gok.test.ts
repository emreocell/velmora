import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SEAL_DIRECTION, SEAL_RADIUS } from '../core/seal';
import type { Outlook } from '../player/camera';
import { DISCOVERIES } from '../world/layout';
import { standOn } from './places';
import { sceneryOf } from './sahne';
import { Draw, Match, Tear, type Scene, type SceneHost } from './scenes';
import { memory, open, settled } from './testing';

/** Mührün çevresinden bakılan nokta sayısı ve göğün yoklandığı uzaklık, m. */
const RIM = 8, AWAY = 45, SETTLE = 2.4, STEP = 1 / 30;
const right = new Vector3().crossVectors(SEAL_DIRECTION, new Vector3(0, 1, 0)).normalize(), up = new Vector3().crossVectors(right, SEAL_DIRECTION);
/** Mührün ortası ve kenarından kaçta kaçı yapıların önünde açıkta. */
const clear = (walls: Outlook, eye: Vector3): number => {
  let n = 0; const to = new Vector3();
  for (let i = 0; i <= RIM; i++) { const a = (i * Math.PI * 2) / RIM, r = i < RIM ? SEAL_RADIUS : 0; if (walls.open(eye, to.copy(SEAL_DIRECTION).addScaledVector(right, Math.sin(a) * r).addScaledVector(up, Math.cos(a) * r).multiplyScalar(AWAY).add(eye))) n++; }
  return n / (RIM + 1);
};

describe('göğe bakılan yerler', async () => {
  const { game, flow, player } = await open(memory().save()), { ctx } = game, scenery = await sceneryOf(settled()), at = new Vector3();
  const host: SceneHost = { ctx, player, seal: flow.sealDirection };
  /** Sahneyi o noktada açar, kamera oturunca mührün açıkta kalan payını ve bakışın sapmasını verir. */
  const view = (region: 'observatory' | 'goldenfield' | 'ashcrown', id: string, make: () => Scene, dx = 0, dz = 0): { open: number; off: number } => {
    const spot = flow.places.anchor(region, id)!; standOn(ctx, { ...spot, x: spot.x + dx, z: spot.z + dz }, at); player.spawn(at.x, at.z, 2);
    const scene = make(); for (let t = 0; t < SETTLE; t += STEP) { scene.update(STEP); player.update(STEP, t); }
    const eye = ctx.camera.position, found = { open: clear(scenery.gather(eye, AWAY), eye), off: ctx.camera.getWorldDirection(new Vector3()).angleTo(SEAL_DIRECTION) };
    scene.dispose(); return found;
  };
  it('çizim göğe tutulurken mührün önü bomboş, kamera göğe döner', () => { const seen = view('observatory', 'sky', () => new Match(host)); expect(seen.open).toBe(1); expect(seen.off).toBeLessThan(0.45); });
  it('gök yırtılırken mühür görünür', () => { for (const [x, z] of [[0, 3], [3, 0], [-3, 0], [0, -3]] as const) expect(view('goldenfield', 'herb-bed', () => new Tear(host), x, z).open).toBeGreaterThan(0.8); });
  it('son çizgide mühür görünür', () => { for (const [x, z] of [[0, 6], [8, 0], [-8, 0], [0, 14]] as const) expect([x, z, view('ashcrown', 'dragon-side', () => new Draw(host), x, z).open]).toEqual([x, z, 1]); });
  it('manzara noktalarında bakılan yönü yapı kapatmaz', () => {
    const shut: string[] = [], to = new Vector3();
    for (const d of DISCOVERIES) {
      if (d.kind !== 'view') continue;
      const [x, z] = d.look!; standOn(ctx, d, at); player.spawn(at.x, at.z, Math.atan2(at.x - x, at.z - z)); player.rig.turnTo(Math.atan2(at.x - x, at.z - z), 0, Infinity, 1);
      for (let t = 0; t < SETTLE; t += STEP) player.update(STEP, t);
      const eye = ctx.camera.position, walls = scenery.gather(eye, AWAY), ahead = ctx.camera.getWorldDirection(new Vector3()), side = new Vector3(-ahead.z, 0, ahead.x);
      let free = 0; for (const a of [-0.3, 0, 0.3]) for (const b of [0, 0.15, 0.3]) if (walls.open(eye, to.copy(ahead).addScaledVector(side, a).setY(ahead.y + b).multiplyScalar(AWAY).add(eye))) free++;
      if (free < 7) shut.push(`${d.id} ${free}/9`);
    }
    expect(shut).toEqual([]);
  });
});
