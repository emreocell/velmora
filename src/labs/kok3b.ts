/** 0–6 sn ön, yan, arka, çapraz, yüz, kitap ve uzak. seri=hamle veya seri=oyun */
import * as T from 'three';
import type { Combatant, Lab } from '../contracts';
import { load } from '../creatures/koruyucu/view';
import { RootMother } from '../creatures/root-mother';
import { Painter, paintMaterial, paintUniforms } from '../render';

const MODEL = 'root-mother';
const MOVES = ['slam', 'sweep', 'clap', 'roots', 'cage', 'throw', 'pluck', 'breath', 'stagger'];
const BEAT = 4;
type Point = [number, number, number];
const VIEWS: [Point, Point, number][] = [
  [[0, 10, -56], [0, 8, 0], 27],
  [[-56, 10, 0], [0, 8, 0], 27],
  [[0, 10, 56], [0, 8, 0], 27],
  [[22, 7, -36], [0, 8, 0], 34],
  [[1, 12, -12], [0, 12.4, -2], 35],
  [[-3, 5, -15], [-1, 3, -5], 40],
  [[0, 11, -80], [0, 8, 0], 19],
];
const ACTION: [Point, Point, number][] = [
  [[-11, 5, -30], [0, 8, -2], 42],
  [[-21, 10, -23], [0, 8.4, -3], 42],
  [[13, 9, -28], [0, 8.3, -4], 44],
  [[18, 6, -28], [0, 7, -2], 41],
  [[-16, 4, -26], [0, 7, -3], 39],
  [[-15, 5, -30], [0, 8.5, -3], 41],
  [[8, 4, -30], [0, 6.9, -2], 41],
  [[-20, 6, -28], [0, 8, -5], 42],
  [[8, 5, -26], [0, 7.6, -1], 43],
];

const lab: Lab = {
  duration: BEAT * MOVES.length,
  async start(host) {
    const { ctx, setView, query } = host;
    const series = query.get('seri'), action = series === 'hamle';
    if (series === 'oyun') {
      query.set('an', 'koruyucu-kok');
      return (await import('./oyun')).default.start(host);
    }
    ctx.atmosphere.hour = Number(query.get('hour') ?? 15.6);
    const painter = new Painter(ctx);
    await painter.init();
    const floor = new T.Mesh(new T.CircleGeometry(180, 64).rotateX(-Math.PI / 2),
      paintMaterial({ color: '#a59889', brush: .65, brushScale: 1.4 }));
    floor.receiveShadow = true;
    const paper = new T.Mesh(new T.SphereGeometry(90, 32, 16),
      new T.MeshBasicMaterial({ color: '#cac8c9', side: T.BackSide, fog: false }));
    ctx.scene.add(floor, paper);
    const boss = action ? new RootMother() : null;
    if (boss) {
      const dummy: Combatant = { id: 'hedef', team: 'player', position: new T.Vector3(0, 0, -10),
        radius: .4, height: 1.7, hp: 100, maxHp: 100, alive: true, hit() {} };
      ctx.combat.register(dummy);
      await boss.init(ctx);
    } else {
      const skin = await load(ctx, MODEL);
      skin.uniforms.power.value = .5;
      ctx.scene.add(skin.root);
    }
    let last = -1;
    function frame(dt: number, t: number) {
      const step = Math.floor((t + 1e-6) / (action ? BEAT : 1));
      const index = T.MathUtils.clamp(step, 0, (action ? ACTION : VIEWS).length - 1);
      if (index !== last) {
        last = index;
        setView(...(action ? ACTION : VIEWS)[index]!);
        if (boss) {
          boss.yaw = 0;
          boss.reset();
          boss.play(MOVES[index]!);
        }
      }
      if (dt > 0) boss?.update(dt);
      painter.update(dt, t);
      paintUniforms.uFogShape.value.w = 0;
    }
    function reset() {
      painter.reset();
      last = -1;
      frame(0, 0);
    }
    reset();
    return { update: frame, reset, render() { painter.render(); } };
  },
};
export default lab;
