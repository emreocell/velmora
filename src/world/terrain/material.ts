/** Arazinin malzemesi: bütün boya `terrainMaterial`dan gelir, burası onu ayrıntı düzeyli örgüye ve yükseklik dokusuna bağlar. */
import type { Material } from 'three';
import type { Quality } from '../../contracts';
import { createTerrainMaterial, terrainProgram } from '../terrainMaterial';
import { Field } from '../vegetation/field';
import type { WorldUniforms } from './light';
import type { GroundMaps } from './maps';
import { TERRAIN_VERTEX_GLSL, type TerrainMeshUniforms, type TerrainPart } from './mesh';

/** Dışarıdan verilen arazi malzemesi bu verilerle kurulur. */
export interface TerrainLook { world: WorldUniforms; mesh: TerrainMeshUniforms; maps: GroundMaps; quality: Quality }
export type TerrainMaterialFactory = (look: TerrainLook, part: TerrainPart) => Material;

/** Dağların kar çizgisi, metre. */
const SNOW_LINE = 330;
const lite = (q: Quality): Record<string, number> => (q === 'low' ? { LITE: 1 } : {});
const VERTEX = /* glsl */ `
varying vec3 vWorld; varying vec3 vN; uniform int uTerrain;
${TERRAIN_VERTEX_GLSL}
void main() {
  vWorld = uTerrain == 0 ? terrainVertex() : position;
  vN = uTerrain == 0 ? vec3(0., 1., 0.) : normal;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}`;

export const firstTerrain = (q: Quality): Material => terrainProgram(VERTEX, lite(q));

export const paintedTerrain: TerrainMaterialFactory = ({ world, mesh, maps, quality }, part) => createTerrainMaterial({
  land: maps.textures, plantRange: Field.range(quality), snowLine: SNOW_LINE, kind: part === 'outer' ? 'outer' : 'land',
  vertex: { shader: VERTEX, uniforms: { ...mesh, uSurface: world.uSurface, uRoads: { value: maps.roads.texture } } }, defines: lite(quality),
});

/** Örgünün çizemediği ayrı kütleler: kule, kemer, deniz dişi. */
export const paintedCrag = ({ world, mesh, maps, quality }: TerrainLook): Material => createTerrainMaterial({
  land: maps.textures, plantRange: Field.range(quality), snowLine: SNOW_LINE, kind: 'crag', defines: lite(quality),
  vertex: { shader: VERTEX, uniforms: { ...mesh, uSurface: world.uSurface, uRoads: { value: maps.roads.texture } } },
});
