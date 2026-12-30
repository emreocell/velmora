/** lab=ejder3b, eski=1, uzakAg=1, seri=hamle ya da an=koruyucu-firtina */
import { Vector3, type SkinnedMesh, type MeshStandardMaterial } from 'three';
import type { GameContext, Lab } from '../contracts';
import { LastGuardian } from '../creatures/last-guardian';
import exhibit from './koruyucu';

type Shot = Parameters<Parameters<Lab['start']>[0]['setView']>;
const VIEWS: Shot[] = [
  [[-98, 11, 5], [0, 10, 5], 16],
  [[0, 10, -80], [0, 10.6, 0], 20],
  [[0, 14, 94], [0, 10, 2], 20],
  [[-32, 10, -71], [0, 10, 1], 22],
  [[-12, 15, -20], [0, 17.25, -5], 42],
  [[-14, 52, 47], [-3, 9, 6], 36],
];
const MOVES = ['claw', 'stomp', 'tail', 'breath', 'swoop', 'ring', 'thunder', 'comets', 'nova'];
const INTERVAL = 4;
const ACTIONS: Shot[] = [
  [[-34, 17, -62], [0, 15, -3], 40],
  [[-32, 16, -54], [0, 11, -3], 36],
  [[-33, 22, -64], [2, 9, 0], 38],
  [[-44, 14, -58], [0, 16.7, -2], 38],
  [[-38, 18, -59], [0, 10, -5], 36],
  [[-33, 16, -63], [0, 15, -1], 36],
  [[-32, 16, -59], [0, 12, -3], 35],
  [[-33, 16, -62], [0, 11, -1], 35],
  [[-32, 16, -54], [-3, 11, -3], 39],
];

// Yalnız bu labda, oyunun model yolu değişmeden gömülü atlası dene.
async function preview(ctx: GameContext, distant: boolean): Promise<GameContext> {
  const asset = await ctx.loadModel(`${import.meta.env.BASE_URL}models/koruyucu/last-guardian.glb`);
  const skin = asset.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh;
  const map = (skin.material as MeshStandardMaterial).map!;
  if (distant) asset.traverse(o => {
    if (o.userData.lodCount) (o as SkinnedMesh).geometry.setDrawRange(0, o.userData.lodCount);
  });
  const loadTexture: GameContext['loadTexture'] = async (url, options) => {
    if (url.endsWith('last-guardian.webp')) return map;
    if (url.endsWith('last-guardian-n.webp')) return Promise.reject('Gömülü atlas, normal dokusu yok');
    return ctx.loadTexture(url, options);
  };
  return Object.create(ctx, { loadModel: { value: async () => asset }, loadTexture: { value: loadTexture } });
}

const lab: Lab = {
  duration: INTERVAL * MOVES.length,
  async start(host) {
    const { query, setView } = host;
    const init = LastGuardian.prototype.init;
    let dragon!: LastGuardian;
    LastGuardian.prototype.init = async function(ctx) {
      dragon = this;
      LastGuardian.prototype.init = init;
      await init.call(this, query.has('eski') ? ctx : await preview(ctx, query.has('uzakAg')));
    };
    if (query.has('an')) return (await import('./oyun')).default.start(host);
    const run = await exhibit.start(host);
    const actions = query.get('seri') === 'hamle';
    const live = actions || query.has('canli');
    const distance = Number(query.get('mesafe') ?? 1);
    const focus = new Vector3();
    let previous = -1;
    function select(t: number) {
      const i = Math.floor((Math.max(0, t) + 1e-6) / (actions ? INTERVAL : 1));
      if (i === previous) return;
      previous = i;
      const index = i % MOVES.length;
      if (actions) {
        dragon.reset();
        dragon.play(MOVES[index]);
      }
      const shot = actions ? ACTIONS[index] : VIEWS[Math.min(i, VIEWS.length - 1)];
      setView(...shot);
      host.ctx.camera.position.lerp(focus.fromArray(shot[1]), 1 - distance);
    }
    function reset() { run.reset?.(); previous = -1; select(0); run.update(0, 0); }
    reset();
    return { ...run, reset, update(dt, time) {
      if (dt <= 0) return;
      select(time);
      if (live) run.update(dt, time);
    } };
  },
};
export default lab;
