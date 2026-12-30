/** Doğa: ağaç takımı düz zeminde ya da gerçek arazide serbest bakış. lab.html?lab=doga
 *  Sorgular: sahne=takim|diyar, tur=oak,elder (takımda türler), hour=0..24. `window.__doga.bak(x, z, yükseklik, x, z, yükseklik, fov)` kamerayı koyar. */
import { Mesh, PlaneGeometry } from 'three';
import { openWorld } from '../app/world';
import type { GameContext, Lab, Terrain } from '../contracts';
import { Painter } from '../render';
import { createTerrainMaterial } from '../world/terrainMaterial';
import { bakeLand, pointMaps, Scatter, type TreeKind, type TreePlace, Trees } from '../world/vegetation';
import type { RockPlace } from '../world/vegetation/rocks';
import { SHAPES } from '../world/vegetation/treeShape';

const FLOOR = 400, GAP = 1.6;
const flat: Terrain = { heightAt: () => 0, waterAt: () => -Infinity, regionAt: () => 'goldenfield', normalAt: (_x, _z, o) => o.set(0, 1, 0), raycast: () => null };

const lab: Lab = {
  duration: 600,
  async start({ ctx: host, setView, query }) {
    const line = query.get('sahne') !== 'diyar', ctx: GameContext = line ? { ...host, terrain: flat } : host, air = ctx.atmosphere, painter = new Painter(ctx);
    air.hour = Number(query.get('hour') ?? 17.5); air.wind.x = 0.9; air.wind.z = -0.42; air.wind.strength = Number(query.get('ruzgar') ?? 0.7);
    const systems: { update?(dt: number, time: number): void }[] = [painter], places: Record<string, number> = {};
    let floor = (_x: number, _z: number): number => 0, snap = (): void => {};
    if (line) {
      const kinds = (query.get('tur')?.split(',') ?? Object.keys(SHAPES)) as TreeKind[], row: TreePlace[] = [], turn = Number(query.get('don') ?? 0);
      let x = 0;
      for (const kind of kinds) { const wide = SHAPES[kind].crown[0] + Math.abs(SHAPES[kind].skew ?? 0) * 0.5; x += wide + GAP; places[kind] = x; row.push({ kind, x, z: 0, scale: 1, turn }); x += wide; }
      const trees = new Trees(ctx, row), ground = new Mesh(new PlaneGeometry(FLOOR, FLOOR).rotateX(-Math.PI / 2), createTerrainMaterial({ land: bakeLand(pointMaps((_x, _z, g) => { g.goldenfield = g.meadow = g.ao = 1; }), -FLOOR / 2, -FLOOR / 2, FLOOR, 4) }));
      await Promise.all([painter.init(), trees.init()]);
      ctx.scene.add(ground); systems.push(trees);
      setView([x / 2, 5, x * 0.8 + 6], [x / 2, 4, 0], 40);
    } else {
      const world = await openWorld(ctx, painter), { terrain } = world;
      Object.assign(ctx, { terrain }); floor = (x, z) => Math.max(terrain.heightAt(x, z), terrain.waterAt(x, z), 0);
      await painter.init();
      for (const part of world.parts) await part.init?.(ctx);
      await world.homes.rest();
      systems.push(...world.parts); snap = world.snap;
      setView([-12, floor(-12, 636) + 1.8, 636], [4, floor(4, 496) + 6, 496], 54);
    }
    const bak = (x: number, z: number, up: number, tx: number, tz: number, tup: number, fov = 54): void => { setView([x, floor(x, z) + up, z], [tx, floor(tx, tz) + tup, tz], fov); painter.reset(); snap(); };
    /** Dünyadaki bütün taşlar; yakın bakış için yer seçilir. */
    const rocks = (): readonly RockPlace[] => { const s = systems.find((p) => p instanceof Scatter); return (s as unknown as { rocks: { places: RockPlace[] } }).rocks.places; };
    Object.assign(window, { __doga: { bak, places, air, ctx, rocks } });
    return { update: (dt, time) => { for (const s of systems) s.update?.(dt, time); }, reset: () => painter.reset(), render: () => painter.render() } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
