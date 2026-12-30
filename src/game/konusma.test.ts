import { PerspectiveCamera, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { ChatShot } from '../player/chat';
import { flatDistance, standOn } from './places';
import { sceneryOf } from './sahne';
import { memory, open, settled } from './testing';
import { PEOPLE } from './tuning';

/** Kahramanın durduğu uzaklıklar (m) ve yönler, ekran biçimleri. */
const STANDS = [1.5, 2, 2.7], AROUND = 8, SHAPES = [16 / 9, 9 / 16];
/** Konuşulabilecek iki kişinin arası (m) ve en büyük basamak farkı (m). */
const APART = [1.2, 3.2], STEP_UP = 0.6;
const HEAD = 1.55, CHEST = 1.2, FRAME = 0.92, STEP = 1 / 30, SETTLES = 90, AROUND_REACH = 9, NEARBY = 8;

const WIDTH = 0.3, TALL = 1.62, BITS = 40, bit = new Vector3();
/** Yanda duran kişi mercekle yüzün arasına giriyor mu. */
const covers = (c: Vector3, eye: Vector3, face: Vector3): boolean => { for (let i = 0; i <= BITS; i++) { bit.lerpVectors(eye, face, i / BITS); if (bit.y < c.y + TALL && Math.hypot(bit.x - c.x, bit.z - c.z) < WIDTH) return true; } return false; };

it('her konuşma yerinde, her yandan iki yüz de görünür', async () => {
  const { game, flow, player } = await open(memory().save()), { ctx } = game, scenery = await sceneryOf(settled()), wrong: string[] = [];
  game.walls = (centre, reach) => scenery.gather(centre, reach);
  /** Konuşulan yer ve o saatte yakında duran öteki kişiler. */
  const spots = new Map<string, { seat: Vector3; crowd: Vector3[] }>(), { people } = flow, far = new Vector3();
  for (let hour = 0; hour < 24; hour++) {
    game.air.hour = hour; people.update(0, 0, far); const around = people.list.filter((p) => p.around);
    for (const { npc, goal, view } of around) { const crowd = around.filter((o) => o.npc !== npc && o.goal.distanceTo(goal) < NEARBY).map((o) => o.goal.clone()); spots.set(`${npc.id} ${view.routine.spot} ${goal.x.toFixed(0)},${goal.z.toFixed(0)} +${crowd.length}`, { seat: goal.clone(), crowd }); }
  }
  for (const [region, id] of [['goldenfield', 'herb-bed'], ['ashcrown', 'dragon-side']] as const) spots.set(`oda ${id}`, { seat: standOn(ctx, flow.places.anchor(region, id)!, new Vector3()), crowd: [] });
  const hero = new Vector3(), still = new Vector3(), way = new Vector3(), chest = new Vector3(), face = new Vector3(), flat = new Vector3(), lost: string[] = []; let shots = 0;
  for (const [name, { seat, crowd }] of spots) {
    const walls = scenery.gather(seat, AROUND_REACH); let stands = 0;
    for (const near of STANDS) for (let i = 0; i < AROUND; i++) {
      const turn = (i / AROUND) * Math.PI * 2; hero.set(seat.x + Math.sin(turn) * near, seat.y, seat.z + Math.cos(turn) * near);
      game.solids.pushOut(hero, still.set(0, 0, 0), 0.38, 1.7); hero.y = Math.max(ctx.terrain.heightAt(hero.x, hero.z), game.solids.topAt(hero.x, hero.z, seat.y));
      chest.copy(seat).setY(seat.y + CHEST); way.copy(hero).setY(hero.y + CHEST).sub(chest); const gap = way.length();
      // Arada duvar varken konuşulmaz.
      if (gap < APART[0]! || gap > APART[1]! || Math.abs(hero.y - seat.y) > STEP_UP || player.sight.sweep(chest, way.divideScalar(gap), gap, 0.1) < gap || !walls.open(chest, face.copy(hero).setY(hero.y + CHEST))) continue;
      if (crowd.some((c) => flatDistance(c, hero) < PEOPLE.room)) continue;
      stands++;
      for (const aspect of SHAPES) {
        const camera = new PerspectiveCamera(50, aspect, 0.1, 4000), shot = new ChatShot(); camera.position.copy(hero).addScaledVector(way, 4).y += 2; camera.lookAt(chest); shot.crowd.push(...crowd);
        for (let k = 0; k < SETTLES; k++) { shot.aim(seat, hero); shot.update(STEP, camera, player.sight); }
        camera.updateMatrixWorld(); shots++;
        for (const [who, at] of [['kişi', seat], ['kahraman', hero]] as const) {
          flat.copy(face.copy(at).setY(at.y + HEAD)).project(camera);
          const out = Math.abs(flat.x) > FRAME || Math.abs(flat.y) > FRAME; if (out || !walls.open(camera.position, face) || crowd.some((c) => covers(c, camera.position, face))) wrong.push(`${name} ${near} m ${(i * 360) / AROUND}° ${aspect < 1 ? 'dikey' : 'yatay'}: ${who} ${out ? 'kadrajda değil' : 'örtülü'}`);
        }
      }
    }
    if (!stands) lost.push(name);
  }
  expect(lost).toEqual([]);
  expect(wrong).toEqual([]);
  expect(shots).toBeGreaterThan(2000);
}, 240_000);
