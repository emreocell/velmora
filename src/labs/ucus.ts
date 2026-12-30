/** Uçuş deneyi: betikli oyuncu 12 saniyede koşar, zıplar, uçar, dalar, kavis çizer ve iner. `&cam=side|front|back|top` serbest bakar, `&iz=1` zemine örnek izler basar. */
import * as THREE from 'three';
import type { Lab, MarkKind } from '../contracts';
import type { Action } from '../core/actions';
import { Game } from '../core/game';
import { STEP } from '../core/loop';
import { createSave } from '../core/save';
import { StandInStage } from '../core/stage';
import { Player } from '../player';

type Key = readonly [from: number, to: number, action: Action];
const KEYS: readonly Key[] = [
  [0.35, 11.5, 'forward'], [1.7, 1.95, 'jump'], [2.25, 2.35, 'jump'], [2.7, 3.9, 'jump'], [4.5, 5.9, 'descend'], [4.6, 5.8, 'dash'],
  [6.9, 8.1, 'left'], [8.3, 9.3, 'right'], [9.6, 11, 'descend'],
];
const SAMPLE_MARKS: readonly MarkKind[] = ['scorch', 'frost', 'cut', 'wet', 'crater'];
const START = { x: 0, z: 0, yaw: 0.2 };

const lab: Lab = {
  duration: 12,
  async start({ ctx, query }) {
    const camera = ctx.camera as THREE.PerspectiveCamera;
    const game = new Game({ renderer: ctx.renderer, scene: ctx.scene, camera, quality: ctx.quality, seed: Number(query.get('seed') ?? 1), save: createSave(null) });
    const player = new Player(game);
    await game.systems.add(player);
    await game.systems.add(new StandInStage(game));
    const from = { x: Number(query.get('x') ?? START.x), z: Number(query.get('z') ?? START.z), yaw: Number(query.get('yaw') ?? START.yaw) };
    const view = query.get('cam');
    if (query.has('iz')) SAMPLE_MARKS.forEach((kind, i) => {
      const a = from.yaw + (i - 2) * 0.3;
      game.marks.add({ kind, x: from.x - Math.sin(a) * 9, z: from.z - Math.cos(a) * 9, radius: 2.2, strength: 1, seed: i * 17 + 3, angle: 0.6 });
    });
    let ticks = 0;

    const tick = (): void => {
      const t = ticks++ * STEP;
      for (const action of new Set(KEYS.map((k) => k[2]))) game.input.set('script', action, KEYS.some(([a, b, k]) => k === action && t >= a && t < b));
      game.advance(STEP);
    };
    const reset = (): void => {
      ticks = 0;
      game.input.releaseAll('script');
      game.rewind();
      player.spawn(from.x, from.z, from.yaw);
      game.systems.late(0);
    };
    reset();
    return {
      // Yalnız tam adımlar: hangi yoldan gelinirse gelinsin aynı `t` aynı kare.
      update: (_dt: number, time: number) => { while (ticks < Math.round(time / STEP)) tick(); },
      reset,
      render: () => {
        if (view) orbit(camera, player, view);
        game.render();
      },
    };
  },
};

const orbit = (camera: THREE.PerspectiveCamera, player: Player, view: string): void => {
  const { pos, yaw } = player.motion;
  if (view === 'top') { camera.position.set(pos.x, pos.y + 9, pos.z + 3); camera.lookAt(pos.x - Math.sin(yaw) * 8, pos.y, pos.z - Math.cos(yaw) * 8); return; }
  const a = yaw + (view === 'front' ? Math.PI + 0.5 : view === 'back' ? 0.35 : Math.PI / 2), r = 3.1;
  camera.position.set(pos.x + Math.sin(a) * r, pos.y + 1.25, pos.z + Math.cos(a) * r);
  camera.fov = 42;
  camera.updateProjectionMatrix();
  camera.lookAt(pos.x, pos.y + 0.85, pos.z);
};
export default lab;
