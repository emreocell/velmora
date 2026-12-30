/**
 * Oyun akışı deneyi: robot oyuncu hikâyeyi hızlandırılmış oynar; her tur başka bir çizgiyle başlar.
 * `&sira=root-wind-frost` tek sıra, `&hiz=8` hız, `&adim=herbs.2:4,sentinel.1:6` duraklar (adım : adım başladıktan, aynı adımsa önceki duraktan sonraki oyun saniyesi), `t` durağın sırası, `&cam=front|side` serbest bakış, `&hud=0` göstergesiz.
 */
import type { PerspectiveCamera } from 'three';
import type { Lab } from '../contracts';
import { Game } from '../core/game';
import { MAX_FRAME, STEP } from '../core/loop';
import { createSave } from '../core/save';
import { StandInStage } from '../core/stage';
import { GameFlow } from '../game';
import { Robot } from '../game/robot';
import { StandInHud } from '../game/standin/hud';
import { Player } from '../player';
import type { LineId } from '../story/types';

const ROUNDS: readonly (readonly LineId[])[] = [['wind', 'root', 'frost'], ['root', 'frost', 'wind'], ['frost', 'wind', 'root']];
/** Bir tur, lab saniyesi; robot en yavaş sırada 700 oyun saniyesinde bitirir. */
const ROUND = 60, SPEED = 12.5;
const WAIT_LIMIT = 1200;

const lab: Lab = {
  duration: ROUND * ROUNDS.length,
  async start({ ctx, query }) {
    const camera = ctx.camera as PerspectiveCamera, save = createSave(null);
    const game = new Game({ renderer: ctx.renderer, scene: ctx.scene, camera, quality: ctx.quality, seed: Number(query.get('seed') ?? 1), save });
    const player = new Player(game), flow = new GameFlow(game, player);
    await game.systems.add(flow);
    await game.systems.add(player);
    await game.systems.add(new StandInStage(game));
    const hud = query.get('hud') === '0' ? null : new StandInHud(document.body, flow.view, () => {});
    const only = query.get('sira')?.split('-') as LineId[] | undefined, speed = Number(query.get('hiz') ?? SPEED), view = query.get('cam');
    const stops = query.get('adim')?.split(',').map((x) => x.split(':')).map(([step, wait]) => ({ step: step!, wait: Number(wait ?? 0) }));
    let robot!: Robot, round = -1, played = 0, want = 0, stop = 0;

    const advance = (dt: number): void => { robot.step(dt); game.advance(dt); played += dt; };
    const begin = (n: number): void => {
      round = n; played = 0;
      game.input.releaseAll('script');
      game.rewind();
      flow.begin(true);
      robot = new Robot(flow, game.input, only ?? ROUNDS[n % ROUNDS.length]!);
      stop = 0;
    };
    /** Sıradaki durağa kadar hızla, sonrasını tam adımla oynar. */
    const visit = ({ step, wait }: { step: string; wait: number }): void => {
      for (let t = 0; t < WAIT_LIMIT && !robot.log.some((x) => x.split(' ').includes(step)); t += MAX_FRAME) advance(MAX_FRAME);
      for (let t = 0; t < wait; t += STEP) advance(STEP);
    };
    begin(0);
    return {
      update: (_dt: number, time: number) => { want = Math.max(0, time); },
      reset: () => begin(0),
      render: () => {
        if (stops) while (stop <= Math.min(want + STEP, stops.length - 1)) visit(stops[stop++]!);
        else {
          const n = Math.floor(want / ROUND), target = (want - n * ROUND) * speed;
          if (n !== round) begin(n);
          while (played < target - 1e-6) advance(MAX_FRAME);
        }
        hud?.update(0);
        if (view) orbit(camera, player, view);
        game.render();
      },
    };
  },
};
const orbit = (camera: PerspectiveCamera, player: Player, view: string): void => {
  const { pos, yaw } = player.motion, a = yaw + (view === 'front' ? Math.PI + 0.5 : Math.PI / 2), r = 3.4;
  camera.position.set(pos.x + Math.sin(a) * r, pos.y + 1.4, pos.z + Math.cos(a) * r);
  camera.fov = 44;
  camera.updateProjectionMatrix();
  camera.lookAt(pos.x, pos.y + 0.9, pos.z);
};
export default lab;
