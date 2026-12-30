/** 0–5 sn ön, yan, arka, çapraz, göğüs ve tepe. seri=hamle veya seri=oyun */
import * as T from 'three';
import type { Combatant, Lab } from '../contracts';
import { Arms } from '../creatures/sentinel/arms';
import { load } from '../creatures/koruyucu/view';
import { Sentinel } from '../creatures/sentinel';
import { Painter, paintMaterial, paintUniforms } from '../render';

const MODEL = 'stone-sentinel';
const MOVES = ['fist', 'sweep', 'clap', 'throw', 'stomp', 'charge', 'toll', 'beam', 'hail'];
const BEAT = 4;
type Point = [number, number, number];
const VIEWS: [Point, Point, number][] = [
  [[0, 7, -42], [0, 7.1, 0], 21.5],
  [[-42, 7, 0], [0, 7.1, 0], 22],
  [[0, 8, 42], [0, 7.1, 0], 21.5],
  [[13, 3, -24], [0, 7, 0], 34],
  [[2, 8, -12], [0, 9.8, -1], 34],
  [[-14, 22, 16], [0, 10, 0], 29],
  [[0, 8, -80], [0, 7, 0], 12],
];
const ACTION: [Point, Point, number][] = [
  [[-11, 5, -27], [0, 7.5, -2], 42],
  [[-21, 10, -23], [0, 6.7, -3], 37],
  [[13, 9, -26], [0, 6, -4], 40],
  [[18, 6, -28], [0, 9, 0], 41],
  [[-16, 4, -24], [0, 7, -1], 36],
  [[-15, 5, -30], [0, 6, -7], 37],
  [[8, 4, -27], [0, 7, -1], 38],
  [[-20, 6, -28], [0, 7, -5], 38],
  [[14, 5, -27], [0, 8, -1], 40],
];

const lab: Lab = {
  duration: BEAT * MOVES.length,
  async start(host) {
    const { ctx, setView, query } = host;
    const series = query.get('seri'), action = series === 'hamle';
    if (series === 'oyun') {
      query.set('an', 'koruyucu-nobetci');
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
    const boss = action ? new Sentinel() : null;
    if (boss) {
      const dummy: Combatant = { id: 'hedef', team: 'player', position: new T.Vector3(0, 0, -10),
        radius: .4, height: 1.7, hp: 100, maxHp: 100, alive: true, hit() {} };
      ctx.combat.register(dummy);
      await boss.init(ctx);
    } else {
      const skin = await load(ctx, MODEL);
      skin.uniforms.power.value = .5;
      ctx.scene.add(skin.root);
      if (!query.has('bag')) {
        const arms = new Arms(skin, { bekle: { at: [5.24, 2.54, -2.9], pole: [.52, 0, 1] } }, 'bekle');
        arms.update(0, skin.root, 0);
      }
    }
    let last = -1;
    function frame(dt: number, t: number) {
      const step = Math.floor((t + 1e-6) / (action ? BEAT : 1));
      const index = T.MathUtils.clamp(step, 0, (action ? ACTION : VIEWS).length - 1);
      if (index !== last) {
        last = index;
        setView(...(action ? ACTION : VIEWS)[index]!);
        if (boss) {
          boss.freed = index >= MOVES.indexOf('beam');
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
