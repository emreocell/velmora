/** Düello arenaları: `&arena=avlu`, `&t=0,1,2…` sırayla bakış noktaları. `&bak=x,y,z,hx,hy,hz;…` kendi noktaların, `&kisi=1` iki kahraman yerinde, `&saat=17`. */
import type { PerspectiveCamera } from 'three';
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { DuelClient } from '../duel/client';
import { LocalRoom } from '../duel/local';
import { openSeen } from '../duel/open';
import { readTerms } from '../duel/terms';

type View = readonly number[];
/** Ot ve ekin yeni bakış noktasının çevresinde bu kadar karede biter. */
const GROW = 90;
/** Yerden, omuzdan, uçarken, yukarıdan ve uzaktan. */
const usual = (r: number, high: number): View[] => [
  [2, 2.6, r * 0.86, 0, 1.4, 0], [-r * 0.55, 2.2, r * 0.3, r * 0.5, 1.6, -r * 0.35], [r * 0.5, high * 0.5, r * 0.6, -4, 1, -6], [0, r * 1.5, r * 1.35, 0, 0, 0], [r * 0.7, 1.7, -r * 0.55, -r * 0.6, 4, r * 0.5], [-r * 2.2, r * 0.9, -r * 2.4, 0, 2, 0],
];

const lab: Lab = {
  duration: 30,
  async start({ ctx, query }) {
    const { renderer, scene, quality } = ctx, camera = ctx.camera as PerspectiveCamera, room = new LocalRoom(1, { delay: 0.01, jitter: 0, loss: 0 }), client = new DuelClient();
    client.propose(readTerms({ arena: query.get('arena') })); room.join(client, '', 'Ada'); for (let k = 0; k < 30; k++) { room.step(STEP); client.update(room.now, STEP); }
    const { bout, player, game, stage } = await openSeen({ renderer, scene, camera }, { client, clock: room.clock, quality }), { radius, ceiling, hour } = bout.plan.field;
    player.body.object.visible = query.has('kisi'); bout.foe.show(query.has('kisi')); game.air.hour = Number(query.get('saat') ?? hour);
    const views = query.get('bak')?.split(';').map((v) => v.split(',').map(Number)) ?? usual(radius, ceiling); let at: View = views[0]!;
    const look = (): void => { camera.fov = 50; camera.updateProjectionMatrix(); camera.position.set(at[0]!, at[1]!, at[2]!); camera.lookAt(at[3]!, at[4]!, at[5]!); camera.updateMatrixWorld(); };
    for (let k = 0; k < 90; k++) { room.step(STEP); game.advance(STEP); }
    return {
      reset: () => { at = views[0]!; },
      update: (_dt: number, t: number) => { at = views[Math.min(views.length - 1, Math.max(0, Math.round(t)))]!; room.step(STEP); game.advance(STEP); look(); for (let k = 0; k < GROW; k++) stage.late(); },
      render: () => { look(); game.render(); },
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
