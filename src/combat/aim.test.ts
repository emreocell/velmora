import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Combatant, GameContext, SpellCast } from '../contracts';
import { aimAt, gazedAt } from './aim';
import { ATTACKS, SPELLS } from './balance';

const body = (id: string, x: number, y: number, z: number, height = 1.8, radius = 0.5): Combatant => ({ id, team: 'enemy', radius, height, position: new Vector3(x, y, z), hp: 1, maxHp: 1, alive: true, hit: () => {} });
const hero = { ...body('hero', 0, 0, 0), team: 'player' as const };
const scene = (foes: Combatant[], look: Vector3, wall = Infinity) => {
  const camera = new PerspectiveCamera(); camera.position.set(0.5, 1.6, 4.4); camera.lookAt(look); camera.updateMatrixWorld(); new Object3D().add(camera);
  return { camera, combat: { query: (at: Vector3, r: number, team: string, out: Combatant[]) => { out.length = 0; for (const f of foes) if (f.team === team && f.position.distanceTo(at) < r + f.radius) out.push(f); return out; } },
    terrain: { heightAt: () => 0, raycast: (o: Vector3, d: Vector3, max: number, out: Vector3) => { const s = d.y < 0 ? -o.y / d.y : Infinity; return s < max ? out.copy(o).addScaledVector(d, s) : null; } }, solids: { raycast: () => wall } } as unknown as GameContext;
};
const shoot = (ctx: GameContext, row: Parameters<typeof aimAt>[1] = ATTACKS['bow-shot'], steady = true, prey?: Combatant): SpellCast => aimAt(ctx, row, hero, { origin: new Vector3(), target: new Vector3(), dir: new Vector3(), seed: 1, power: 1 }, steady, prey);
/** Göğüsten hedefe giden yolun, işaretin gösterdiği noktadan açıklığı, m. */
const off = (cast: SpellCast, seen: Vector3): number => { const from = new Vector3(0, 1.35, 0), way = cast.target.clone().sub(from).normalize(), to = seen.clone().sub(from); return to.sub(way.multiplyScalar(to.dot(way))).length(); };

describe('nişan', () => {
  it('ok göğe, uzağa ve duvara, işaretin gösterdiği yere gider', () => {
    const sky = new Vector3(6, 26, -40); expect(off(shoot(scene([], sky)), sky)).toBeLessThan(1.2);
    const field = new Vector3(-8, 0, -30); expect(shoot(scene([], field)).target.distanceTo(field)).toBeLessThan(0.1);
    const high = new Vector3(2, 9, -16), eye = new Vector3(0.5, 1.6, 4.4); expect(shoot(scene([], high, high.distanceTo(eye) - new Vector3(0, 1.35, 0).sub(eye).dot(high.clone().sub(eye).normalize()))).target.distanceTo(high)).toBeLessThan(0.2);
  });
  it('devin başına bakan devi vurur, baktığı yükseklikten', () => {
    const giant = body('dev', 0, 0, -12, 10, 2.5), cast = shoot(scene([giant], new Vector3(0, 8.4, -12)));
    expect(cast.target.x).toBe(0); expect(cast.target.y).toBeGreaterThan(7.5);
  });
  it('nişan alınca yandaki düşman oku çekmez, belden atınca çeker', () => {
    const foe = body('yan', 3.4, 0, -20), at = new Vector3(0, 1, -20), ctx = scene([foe], at);
    expect(shoot(ctx).target.x).toBeLessThan(1); expect(shoot(ctx, ATTACKS['staff-shot'], false).target.x).toBeCloseTo(3.4);
  });
  it('yere inen büyü toprağa iner, kilitli düşman her zaman önceliklidir', () => {
    const bird = body('kuş', -9, 14, -22), ctx = scene([bird], new Vector3(5, 0, -18));
    expect(shoot(ctx, SPELLS['staff-fire']).target.y).toBe(0);
    expect(shoot(ctx, ATTACKS['bow-shot'], true, bird).target.x).toBeCloseTo(-9);
  });
});

it('kilit bakışa en yakın düşmanı tutar, yana savurunca o yandakine geçer', () => {
  const mid = body('orta', 0.5, 0, -14), right = body('sağ', 6, 0, -14), left = body('sol', -6, 0, -14), ctx = scene([left, right, mid], new Vector3(0, 1, -14)), at = hero.position;
  expect(gazedAt(ctx, at, 48, 0.9)).toBe(mid);
  expect(gazedAt(ctx, at, 48, 0.9, { from: mid, side: 1 })).toBe(right);
  expect(gazedAt(ctx, at, 48, 0.9, { from: mid, side: -1 })).toBe(left);
  expect(gazedAt(ctx, at, 48, 0.9, { from: right, side: 1 })).toBeNull();
});
