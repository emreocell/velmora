import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { RegionId } from '../contracts';
import { anchorsOf } from './places';
import { Draw, type Holder } from './scenes';
import { SET_PIECES } from './setpieces';
import { memory, open } from './testing';
import { TRACE } from './traces';

const FRAME = 1 / 20, REGIONS: readonly RegionId[] = ['goldenfield', 'windteeth', 'rootlibrary', 'froststrait', 'ashcrown'];
type Opened = Awaited<ReturnType<typeof open>>;
const tell = ({ game }: Opened, flag: string): void => { game.ctx.events.emit('story:flag', { flag }); };
/** Son çizgiyi çekilmiş sayar. */
const complete = ({ flow: { journey } }: Opened): void => { journey.restore({ ...journey.state, flags: [...journey.state.flags, 'sky.complete'] }); };
const quiet = ({ flow }: Opened): void => { flow.journey.talks.length = 0; };
/** Silüetin yerine bakarak durur; `side` çevresindeki açı. */
const face = (o: Opened, region: RegionId, side: number, away = 5): void => {
  const at = o.flow.places.anchor(region, 'trace')!, { camera } = o.game.ctx;
  o.player.spawn(at.x + Math.sin(side) * away, at.z + Math.cos(side) * away, side);
  for (let t = 0; t < 1; t += FRAME) { quiet(o); o.game.advance(FRAME); }
  camera.lookAt(new Vector3(at.x, o.player.position.y + TRACE.chest, at.z)); camera.updateMatrixWorld();
};
const AROUND = [0, 0.8, 1.6, 2.4, 3.2, 4, 4.8, 5.6];

describe('beş siluet', () => {
  it('gök yırtılmadan görünmez; sonra her yerde bir kez, üç saniye', async () => {
    const o = await open(memory().save()), { flow, game } = o, missing: string[] = [];
    face(o, 'goldenfield', 3.8);
    flow.traces.update(FRAME, true);
    expect(flow.traces.showing).toBe(false);
    tell(o, 'sky.torn');
    for (const region of REGIONS) {
      if (!AROUND.some((side) => { face(o, region, side); flow.traces.update(FRAME, true); return flow.traces.seen.includes(region); })) { missing.push(`${region} ${flow.places.anchor(region, 'trace')!.x} oyuncu ${o.player.position.toArray().map(Math.round).join()}`); continue; }
      let seconds = 0;
      for (; flow.traces.showing && seconds < 9; seconds += FRAME) { quiet(o); game.advance(FRAME); }
      expect(seconds, region).toBeLessThanOrEqual(TRACE.seconds + 1);
      face(o, region, 0); flow.traces.update(FRAME, true);
      expect(flow.traces.showing, region).toBe(false);
    }
    expect(missing).toEqual([]);
  });
  it('görülen kayda yazılır, sonraki açılışta yeniden çıkmaz; dövüşte beklenir', async () => {
    const store = memory(), o = await open(store.save()), { flow } = o;
    tell(o, 'sky.torn');
    face(o, 'ashcrown', 0); flow.traces.restore();
    flow.traces.update(FRAME, false);
    expect(flow.traces.showing).toBe(false);
    flow.traces.update(FRAME, true);
    expect(flow.traces.seen).toEqual(['ashcrown']);
    flow.store();
    const again = await open(store.save());
    expect(again.flow.traces.seen).toEqual(['ashcrown']);
  });
});

describe('sessiz eşyalar', () => {
  it('masada iki bardak, gök tamamlanınca üç', async () => {
    const o = await open(memory().save()), { flow, player, game } = o, at = flow.places.anchor('goldenfield', SET_PIECES.tea.anchor)!;
    player.spawn(at.x + 5, at.z, 0); quiet(o); game.advance(FRAME);
    expect(flow.pieces.stageOf('tea')).toBe(2);
    complete(o);
    quiet(o); game.advance(FRAME);
    expect(flow.pieces.stageOf('tea')).toBe(3);
  });
  it('çiçekler ejderhanın yerinde, yalnız gök tamamlanınca açar', async () => {
    const o = await open(memory().save()), { flow, player, game } = o, at = flow.places.anchor('ashcrown', SET_PIECES.bloom.anchor)!;
    tell(o, 'sky.torn');
    player.spawn(at.x + 20, at.z, 0); quiet(o); game.advance(FRAME);
    expect(flow.pieces.stageOf('bloom')).toBeNull();
    complete(o); quiet(o); game.advance(FRAME);
    expect(flow.pieces.stageOf('bloom')).toBe(1);
    expect(flow.encounters.foes.filter((f) => f.kind.startsWith('last-guardian'))).toEqual([]);
  });
  it('göğün yaması yırtılınca kalkar', async () => {
    const o = await open(memory().save());
    expect(o.flow.patched).toBe(true);
    tell(o, 'sky.torn');
    expect(o.flow.patched).toBe(false);
  });
});

describe('Oda çemberi tutar', () => {
  it('son çizgide yanında ellerini kaldırır, bitince kendi yerine döner', async () => {
    const o = await open(memory().save()), { flow, player, game } = o, oda = flow.people.find('oda')!, side = anchorsOf(flow.places, 'ashcrown', 'dragon-side')[0]!.place;
    player.spawn(side.x, side.z + 4, 0); game.advance(FRAME);
    const gone: string[] = [], holder: Holder = { stand: (at, yaw) => flow.people.hold('oda', at, yaw), hands: () => true, release: () => { gone.push('bırakır'); flow.people.release('oda'); } };
    const draw = new Draw({ ctx: game.ctx, player, seal: flow.sealDirection }, holder);
    draw.update(FRAME); flow.people.update(FRAME, 0, player.position);
    expect(oda.view.clip).toBe('hold');
    const { x, z } = oda.view.position, toSeal = new Vector3(x - player.position.x, 0, z - player.position.z).normalize();
    expect(toSeal.dot(new Vector3(flow.sealDirection.x, 0, flow.sealDirection.z).normalize())).toBeGreaterThan(0.8);
    draw.dispose();
    expect(gone).toHaveLength(1);
    expect(oda.view.clip).toBeUndefined();
    expect(game.ctx.scene.children.includes(draw.ribbons)).toBe(false);
  });
});
