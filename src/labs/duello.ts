/** Düello, iki robot: `&ben=1|2` hangi oyuncunun ekranı; öteki uç aynı sayfada görünmeden oynar. İki çekim aynı maçın aynı anıdır.
 *  `&gecikme=0.09` tek yön (sn), `&kayip=0.02`, `&tohum=1`, `&ilk=staff.storm` ve `&iki=sword.fire` donanım, `&kural={"life":2}` kurallar, `&bas=4` dövüşün bu kadar sonrasından başlar,
 *  `&bak=x,y,z,hx,hy,hz` sabit kamera (`&bos=1` oyuncusuz arena), `&olc=1` CPU süresini yazar. */
import type { Lab } from '../contracts';
import { STEP } from '../core/loop';
import { Bot } from '../duel/bot';
import { DuelClient } from '../duel/client';
import { LocalRoom } from '../duel/local';
import { openBlind, openSeen, type Table } from '../duel/open';
import { DEFAULT_GEAR, readGear, type Gear } from '../duel/protocol';
import { readTerms } from '../duel/terms';
import type { PerspectiveCamera } from 'three';

const NAMES = ['Ada', 'Deniz'] as const, FIRST: Gear = { weapon: 'staff', spare: 'bow', element: 'storm', outfit: 'gokcizer' }, SECOND: Gear = { weapon: 'sword', spare: 'bow', element: 'fire', outfit: 'cirak' };
const gear = (said: string | null, usual: Gear): Gear => { if (!said) return usual; const [weapon = DEFAULT_GEAR.weapon, element = DEFAULT_GEAR.element, outfit = usual.outfit] = said.split('.'); return readGear({ weapon, element, outfit } as Gear); };

const lab: Lab = {
  duration: 30,
  async start({ ctx, query }) {
    const { renderer, scene } = ctx, camera = ctx.camera as PerspectiveCamera, me = query.get('ben') === '2' ? 1 : 0, seed = Number(query.get('tohum') ?? 1);
    const room = new LocalRoom(seed, { delay: Number(query.get('gecikme') ?? 0.045), jitter: 0.008, loss: Number(query.get('kayip') ?? 0.01) }), clients = [new DuelClient(), new DuelClient()] as const;
    const run = (seconds: number, each: (dt: number) => void): void => { for (let k = 0; k < Math.round(seconds / STEP); k++) { room.step(STEP); each(STEP); } };
    const idle = (dt: number): void => { for (const c of clients) c.update(room.now, dt); };
    clients[0].gear = gear(query.get('ilk'), FIRST); clients[1].gear = gear(query.get('iki'), SECOND); clients[0].propose(readTerms(JSON.parse(query.get('kural') ?? '{}')));
    room.join(clients[0], '', NAMES[0]); run(0.5, idle); room.join(clients[1], clients[0].code, NAMES[1]); run(0.5, idle);
    const side = (i: 0 | 1) => ({ client: clients[i], clock: room.clock, seed: seed * 10 + i, quality: ctx.quality }), tables: Table[] = [];
    for (const i of [0, 1] as const) tables[i] = i === me ? await openSeen({ renderer, scene, camera }, side(i)) : await openBlind(side(i));
    const bots = tables.map((t, i) => { const bot = new Bot(t, room.rng.fork(`robot-${i}`)); t.bout.hooks = { cast: (c) => bot.sees(c) }; return bot; });
    let spent = 0, frames = 0;
    const frame = (dt: number): void => { const from = performance.now(); room.step(dt); tables.forEach((t, i) => { bots[i]!.step(dt); t.game.advance(dt); }); spent += performance.now() - from; frames++; };
    for (const c of clients) c.wear(c.gear, true);
    for (let k = 0; k < 60 * 6 && !tables.every((t) => t.bout.fighting); k++) frame(STEP);
    for (let k = 0; k < Number(query.get('bas') ?? 0) / STEP; k++) frame(STEP);
    const start = frames, fixed = query.get('bak')?.split(',').map(Number), { game } = tables[me]!; if (query.has('bos')) for (const t of tables) { t.player.body.object.visible = false; t.bout.foe.show(false); }
    return {
      update: (_dt: number, t: number) => { for (; frames - start < Math.round(t / STEP); ) frame(STEP); if (query.has('olc') && frames % 120 === 0) { document.title = `cpu ${(spent / frames).toFixed(2)}`; console.info(document.title, clients.map((c) => c.view.hp.join('/'))); } },
      render: () => { if (fixed) { camera.position.set(fixed[0]!, fixed[1]!, fixed[2]!); camera.lookAt(fixed[3]!, fixed[4]!, fixed[5]!); camera.updateMatrixWorld(); } game.render(); },
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
