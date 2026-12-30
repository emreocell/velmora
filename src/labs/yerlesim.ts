/** Yerleşimler gerçek arazinin üstünde.
 *  Sorgular: yer=<bölge>, cam=yol|genis|uc|kapi|ucus, gece=1, cizgi=1 (çarpışma kutuları), saat=0..24, firtina=0..1,
 *  bak=x,z,yükseklik,x,z,yükseklik (yerden yükseklik; `m` ile başlayan yükseklik mutlaktır), bitki=0, yapi=0. */
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, EdgesGeometry, LineBasicMaterial, LineSegments, Matrix4, Quaternion, Vector3 } from 'three';
import type { Lab, RegionId } from '../contracts';
import { Painter, REGION_IDS } from '../render';
import { carried, shiftOf } from '../world/layout';
import { WorldTerrain, type TerrainMaterialFactory } from '../world/terrain';
import { EXTENT } from '../world/terrain/field';
import { TERRAIN_VERTEX_GLSL } from '../world/terrain/mesh';
import { Settlements } from '../world/settlements';
import { createTerrainMaterial } from '../world/terrainMaterial';
import { bakeLand, Field, type LandTextures, regionSampler, Scatter, type TreePlace } from '../world/vegetation';
import { WorldWater } from '../world/water';

/** [x, z, yükseklik], bölgenin çizildiği yerde; yazıyla başlayan yükseklik deniz düzeyinden ölçülür. */
type Spot = readonly [x: number, z: number, y: number | string];
interface Views { hour: number; wind: number; yol: readonly [Spot, Spot]; genis: readonly [Spot, Spot]; uc: readonly [Spot, Spot]; kapi: readonly [Spot, Spot] }
const VIEWS: Record<RegionId, Views> = {
  goldenfield: { hour: 17.5, wind: 0.7, yol: [[-2, 588, 1.7], [-8, 556, 2.4]], genis: [[34, 640, 24], [-12, 552, 0]], uc: [[150, 700, 62], [-10, 545, 0]], kapi: [[116, 528, 1.7], [133, 540, 2]] },
  mirrorcove: { hour: 8.6, wind: 0.6, yol: [[790, 684, 1.7], [738, 668, 14]], genis: [[850, 720, 26], [720, 680, 14]], uc: [[930, 800, 60], [700, 670, 20]], kapi: [[752, 680, 1.7], [730, 668, 3]] },
  windteeth: { hour: 17, wind: 1.4, yol: [[-576, 126, 1.7], [-684, 110, 6]], genis: [[-640, 170, 'm196'], [-760, 100, 'm178']], uc: [[-560, 270, 'm240'], [-780, 110, 'm176']], kapi: [[-678, 122, 1.7], [-690, 104, 3]] },
  rootlibrary: { hour: 16.2, wind: 0.3, yol: [[-452, -596, 2.2], [-480, -630, 6]], genis: [[-420, -580, 22], [-482, -630, 4]], uc: [[-370, -510, 48], [-490, -632, 4]], kapi: [[-470, -604, 1.7], [-488, -624, 4]] },
  froststrait: { hour: 19.7, wind: 1.1, yol: [[624, -418, 2], [614, -396, 2]], genis: [[694, -458, 9], [652, -500, 9]], uc: [[560, -370, 60], [740, -540, 0]], kapi: [[622, -396, 1.7], [626, -410, 2]] },
  ashcrown: { hour: 18.3, wind: 0.8, yol: [[118, -635, 2], [120, -652, 2]], genis: [[108, -606, 12], [118, -644, 2]], uc: [[14, -870, 'm228'], [0, -1000, 'm230']], kapi: [[112, -630, 1.7], [120, -648, 2]] },
  observatory: { hour: 10, wind: 0.6, yol: [[-22, 43, 1.7], [0, 0, 9]], genis: [[-46, 34, 18], [-2, -2, 7]], uc: [[-120, 130, 60], [0, 0, 4]], kapi: [[-3, 27, 1.8], [0, 0, 7]] },
};
const NIGHT_HOUR = 21.6, SCATTER_HALF = 640, LAND_SIZE = 1500, LAND_RES = 1024, SNOW_LINE = 900, FOV = 54, FLIGHT_SPEED = 38, FLIGHT_RADIUS = 260, MOVE_SPLIT = 0.35;
const LANDMARKS: readonly TreePlace[] = [{ kind: 'elder', x: 12, z: 18, scale: 1.3, turn: 0.6 }, { kind: 'giant', ...carried('rootlibrary', { x: -505, z: -645 }), scale: 1.15, turn: 1 }];
const GROUND_VERTEX = /* glsl */`
varying vec3 vWorld; varying vec3 vN; uniform sampler2D uSurface; ${TERRAIN_VERTEX_GLSL}
void main() {
  vWorld = terrainVertex(); vec2 slope = textureLod(uSurface, vWorld.xz / ${EXTENT.toFixed(1)} + .5, 0.).xy;
  #ifdef TERRAIN_OUTER
  vN = normal;
  #else
  vN = vec3(slope.x, sqrt(max(0., 1. - dot(slope, slope))), slope.y);
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

/** Bütün katıların kenarları, tek çizimde. */
function wires(settlements: Settlements): LineSegments {
  const box = new EdgesGeometry(new BoxGeometry(1, 1, 1)).getAttribute('position'), at: number[] = [], v = new Vector3(), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), size = new Vector3(), centre = new Vector3();
  for (const s of settlements.solids) {
    m.compose(centre.set(s.x, (s.top + s.bottom) / 2, s.z), q.setFromAxisAngle(up, s.yaw ?? 0), size.set((s.halfX ?? s.radius!) * 2, s.top - s.bottom, (s.halfZ ?? s.radius!) * 2));
    for (let i = 0; i < box.count; i++) at.push(...v.fromBufferAttribute(box, i).applyMatrix4(m).toArray());
  }
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  return new LineSegments(g, new LineBasicMaterial({ color: new Color('#ff2fd0') }));
}

const lab: Lab = {
  duration: 60,
  async start({ ctx, setView, query }) {
    const wanted = query.get('yer') ?? 'goldenfield', region = (REGION_IDS as readonly string[]).includes(wanted) ? (wanted as RegionId) : 'goldenfield', view = VIEWS[region], cam = query.get('cam') ?? 'yol', night = query.get('gece') === '1', storm = Number(query.get('firtina') ?? 0);
    let land: LandTextures;
    const ground: TerrainMaterialFactory = (look, part) => {
      const m = createTerrainMaterial({ land, plantRange: query.get('bitki') === '0' ? 1 : Field.range(ctx.quality), snowLine: SNOW_LINE, vertex: { shader: GROUND_VERTEX, uniforms: { ...look.mesh, uSurface: look.world.uSurface } } });
      if (part === 'outer') m.defines = { ...m.defines, TERRAIN_OUTER: 1 };
      return m;
    };
    const terrain = new WorldTerrain(ground), field = await terrain.load(); Object.assign(ctx, { terrain: field });
    const air = ctx.atmosphere; air.hour = Number(query.get('saat') ?? (night ? NIGHT_HOUR : view.hour)); air.darken = 0.88 * storm; air.rain = Math.max(0, storm - 0.55) * 1.6; air.wind.x = 0.9; air.wind.z = -0.42; air.wind.strength = view.wind + 1.2 * storm;

    const [dx, dz] = shiftOf(region), moved = ([x, z, y]: Spot): Spot => [x + dx, z + dz, y];
    const lift = ([x, z, y]: Spot): [number, number, number] => [x, typeof y === 'string' ? Number(y.slice(1)) : Math.max(field.waterAt(x, z), field.heightAt(x, z)) + y, z];
    const free = query.get('bak')?.split(',').map((v) => (v.startsWith('m') ? v : Number(v))) as Spot | undefined, [from, to] = free ? [free.slice(0, 3) as unknown as Spot, free.slice(3) as unknown as Spot] : (cam === 'genis' || cam === 'uc' || cam === 'kapi' ? view[cam] : view.yol).map(moved) as [Spot, Spot];
    const started = performance.now(), settlements = new Settlements(field), planned = performance.now() - started, maps = query.get('yapi') === '0' ? terrain.maps : settlements.ground(terrain.maps);
    setView(lift(from), lift(to), FOV); land = bakeLand(maps, to[0] - LAND_SIZE / 2, to[1] - LAND_SIZE / 2, LAND_SIZE, LAND_RES);
    await terrain.init(ctx); const water = new WorldWater(terrain); water.init(ctx);

    const painter = new Painter(ctx), scatter = new Scatter(ctx, { maps, area: { x: to[0] - SCATTER_HALF, z: to[1] - SCATTER_HALF, size: SCATTER_HALF * 2 }, landmarks: [...LANDMARKS, ...settlements.trees], keep: settlements.keepAt });
    painter.mood.source = regionSampler(terrain.maps);
    await Promise.all([painter.init(), query.get('bitki') === '0' ? null : scatter.init(), query.get('yapi') === '0' ? null : settlements.init(ctx)]);
    if (query.get('cizgi') === '1') ctx.scene.add(wires(settlements));

    const fly = (t: number): void => { const a = 0.7 + (t * FLIGHT_SPEED) / FLIGHT_RADIUS, r = FLIGHT_RADIUS * (1 - MOVE_SPLIT * Math.sin(a * 2)), x = to[0] + Math.cos(a) * r, z = to[1] + Math.sin(a) * r; setView(lift([x, z, 26]), lift([to[0], to[1], 6]), 60); };
    const cost: number[] = [];
    return {
      update(dt, time) {
        if (cam === 'ucus') fly(time);
        terrain.update(dt, time); painter.update(dt, time); if (query.get('bitki') !== '0') scatter.update();
        const t = performance.now(); if (query.get('yapi') !== '0') settlements.update(dt, time); if (time > 0.1) cost.push(performance.now() - t);
        Object.assign(window, { __olcum: { toJSON: () => { const s = [...cost].sort((a, b) => a - b), at = (k: number): string => (s[Math.floor((s.length - 1) * k)] ?? 0).toFixed(2); return { yerlesim: `orta ${at(0.5)} yüzde99 ${at(0.99)} en çok ${at(1)} ms`, plan: `${planned.toFixed(0)} ms` }; } } });
      },
      reset: () => { terrain.snap(); painter.reset(); settlements.snap(); },
      render: () => painter.render(),
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
