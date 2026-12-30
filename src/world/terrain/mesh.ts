/** Arazinin çizimi: iki örneklenen karo (tam ve çeyrek) ile oyun alanı dışındaki uzak dağların sabit örgüsü. */
import * as THREE from 'three';
import { CELL, CELLS, EXTENT, LEVELS, OUTER_EXTENT, TILE, type HeightField } from './field';
import { MORPH_SPAN, MORPH_START, Quadtree } from './quadtree';

/** Bütün katı nesnelerden sonra, gökten (900) önce. */
const AFTER_PLANTS = 800;

/** Karo ızgarasını dünyaya oturtur; `terrainVertex()` dünya konumunu verir. Uzak kat inceye titremeden döner. */
export const TERRAIN_VERTEX_GLSL = /* glsl */ `
#ifndef TERRAIN_OUTER
attribute vec4 aNode; uniform highp sampler2D uHeights; uniform vec4 uLod;
float cellHeight(ivec2 c) { return texelFetch(uHeights, clamp(c, ivec2(0), ivec2(${CELLS})), 0).r; }
vec3 terrainVertex() {
  int s = int(aNode.z); ivec2 c = ivec2(aNode.xy) + ivec2(position.xz) * s, odd = (c / s) & 1; vec2 w = vec2(c) * ${CELL.toFixed(2)} - ${(EXTENT / 2).toFixed(1)};
  float d = length(vec3(w - uLod.xy, uLod.z)), m = aNode.w > ${(LEVELS - 1.5).toFixed(1)} ? 0. : clamp((d / (uLod.w * exp2(aNode.w)) - ${MORPH_START}) / ${MORPH_SPAN}, 0., 1.), h = cellHeight(c);
  if (m > 0. && odd.x + odd.y > 0) h = mix(h, .5 * (cellHeight(c - odd * s) + cellHeight(c + odd * s)), m);
  return vec3(w.x, h, w.y);
}
#else
vec3 terrainVertex() { return position; }
#endif
`;

/** Aynı kuralın işlemcideki hâli: verilen kat ve uzaklıkta çizilen köşe yüksekliği. Uyum testi bunu kullanır. */
export function drawnVertex(field: HeightField, cx: number, cz: number, lod: number, dist: number, range: number): number {
  const s = 2 ** lod, h = (x: number, z: number): number => field.heights[Math.min(CELLS, Math.max(0, z)) * field.n + Math.min(CELLS, Math.max(0, x))]!; const ox = (cx / s) & 1, oz = (cz / s) & 1; const own = h(cx, cz);
  const m = lod === LEVELS - 1 ? 0 : Math.min(1, Math.max(0, (dist / (range * s) - MORPH_START) / MORPH_SPAN));
  return ox + oz ? own + ((h(cx - ox * s, cz - oz * s) + h(cx + ox * s, cz + oz * s)) / 2 - own) * m : own;
}

function grid(cells: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), n = cells + 1, pos = new Float32Array(n * n * 3), index: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos[(j * n + i) * 3] = i; pos[(j * n + i) * 3 + 2] = j; }
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const a = j * n + i; index.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index);
  return g;
}

function outerGeometry(field: HeightField): THREE.BufferGeometry {
  const n = field.outerN, step = OUTER_EXTENT / (n - 1), hole = EXTENT / 2 - step / 2, pos = new Float32Array(n * n * 3), index: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i * step - OUTER_EXTENT / 2, z = j * step - OUTER_EXTENT / 2, k = j * n + i; pos.set([x, field.outer[k]!, z], k * 3);
    if (i < n - 1 && j < n - 1 && (Math.abs(x + step / 2) > hole || Math.abs(z + step / 2) > hole)) index.push(k, k + n, k + n + 1, k, k + n + 1, k + 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

export type TerrainPart = 'inner' | 'outer';
export interface TerrainMeshUniforms { uHeights: { value: THREE.Texture }; uLod: { value: THREE.Vector4 } }
const LIFT_FREE = 14, LIFT_SHARE = 0.75, LIFT_EASE = 6;

export class TerrainMesh {
  readonly group = new THREE.Group();
  readonly uniforms: TerrainMeshUniforms;
  range = 220;
  tree: Quadtree;
  private readonly tiles: { mesh: THREE.Mesh; geometry: THREE.InstancedBufferGeometry; nodes: THREE.InstancedBufferAttribute; span: { start: number; count: number } }[];
  private readonly far: THREE.Mesh;
  private readonly frustum = new THREE.Frustum();
  private readonly matrix = new THREE.Matrix4();
  private lift = -1;

  constructor(private readonly field: HeightField, heights: THREE.Texture, capacity: number) {
    this.uniforms = { uHeights: { value: heights }, uLod: { value: new THREE.Vector4() } }; this.tree = new Quadtree(field, capacity);
    this.tiles = [[TILE, this.tree.full] as const, [TILE / 2, this.tree.quarter] as const].map(([cells, data]) => {
      const geometry = grid(cells), nodes = new THREE.InstancedBufferAttribute(data, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; geometry.setAttribute('aNode', nodes);
      const mesh = new THREE.Mesh(geometry); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; return { mesh, geometry, nodes, span: { start: 0, count: 0 } };
    });
    this.far = new THREE.Mesh(outerGeometry(field)); this.far.frustumCulled = false; this.far.matrixAutoUpdate = false; this.group.add(...this.tiles.map((t) => t.mesh), this.far); this.group.name = 'arazi'; this.far.name = 'arazi dışı';
    // Bitki ve kaya önce çizilir; arazinin pahalı boyası onların örttüğü piksele harcanmaz.
    for (const m of this.group.children) m.renderOrder = AFTER_PLANTS;
  }

  setCapacity(capacity: number): void {
    if (this.tree.full.length === capacity * 4) return;
    this.tree = new Quadtree(this.field, capacity);
    this.tiles.forEach((t, i) => {
      t.geometry.dispose();
      t.nodes = new THREE.InstancedBufferAttribute(i ? this.tree.quarter : this.tree.full, 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
      t.geometry.setAttribute('aNode', t.nodes);
    });
  }

  setMaterials(make: (part: TerrainPart) => THREE.Material): void { (this.tiles[0]!.mesh.material as THREE.Material).dispose(); (this.far.material as THREE.Material).dispose(); const inner = make('inner'); for (const t of this.tiles) t.mesh.material = inner; this.far.material = make('outer'); }

  update(camera: THREE.Camera, dt: number): void {
    camera.updateMatrixWorld(); const e = camera.matrixWorld.elements, x = e[12]!, y = e[13]!, z = e[14]!; const want = Math.max(0, y - this.field.groundAt(x, z) - LIFT_FREE) * LIFT_SHARE;
    this.lift = this.lift < 0 ? want : this.lift + (want - this.lift) * (1 - Math.exp(-dt * LIFT_EASE)); this.uniforms.uLod.value.set(x, z, this.lift, this.range);
    this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.tree.select(x, z, this.lift, this.range, this.frustum);
    this.fill(0, this.tree.fullCount); this.fill(1, this.tree.quarterCount);
  }
  private fill(i: number, count: number): void {
    const t = this.tiles[i]!; t.geometry.instanceCount = count; t.span.count = count * 4; t.nodes.updateRanges.length = 0; t.nodes.updateRanges.push(t.span); t.nodes.needsUpdate = true;
  }
  /** Sıçramadan sonra ayrıntı katı yumuşamadan yerine otursun. */
  snap(): void { this.lift = -1; }

  dispose(): void { for (const t of this.tiles) t.geometry.dispose(); this.far.geometry.dispose(); (this.tiles[0]!.mesh.material as THREE.Material).dispose(); (this.far.material as THREE.Material).dispose(); }
}

/** Standart bir three malzemesini araziye bağlar: köşe konumu ve normal buradan, gerisi malzemenin kendisinden. */
export function bindToTerrain<M extends THREE.Material>(material: M, uniforms: TerrainMeshUniforms & { uSurface: { value: THREE.Texture | null } }, part: TerrainPart): M {
  if (part === 'outer') material.defines = { ...material.defines, TERRAIN_OUTER: 1 };
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${TERRAIN_VERTEX_GLSL}\nuniform sampler2D uSurface;`)
      .replace('#include <beginnormal_vertex>', `vec3 terrainAt = terrainVertex(); vec2 slope = textureLod(uSurface, terrainAt.xz / ${EXTENT.toFixed(1)} + .5, 0.).xy;
        #ifdef TERRAIN_OUTER
        vec3 objectNormal = normal;
        #else
        vec3 objectNormal = vec3(slope.x, sqrt(max(0., 1. - dot(slope, slope))), slope.y);
        #endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = terrainAt;');
  };
  material.customProgramCacheKey = () => `arazi-${part}`;
  return material;
}
