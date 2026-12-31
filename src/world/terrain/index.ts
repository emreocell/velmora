/** Arazi sistemi: veriyi yükler, çizer, sorulara cevap verir. Işık ve hava ortak `paintUniforms`ten gelir. */
import * as THREE from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import { paintUniforms } from '../../render/uniforms';
import { makeNoiseTexture } from './brush';
import { EXTENT, HeightField } from './field';
import { makeWorldUniforms } from './light';
import { Field } from '../vegetation/field';
import { MAX_TILES } from './quadtree';
import { loadGround } from './ground';
import { GroundMaps } from './maps';
import { paintedCrag, paintedTerrain, type TerrainMaterialFactory } from './material';
import { TerrainMesh } from './mesh';
import { prepare } from '../prepare';
import { unpack, type Packed } from './packed';
import { makeRocks, type Rocks } from './rocks';
import { makeHeightTexture, SurfaceMaps } from './surface';

export { bindToTerrain } from './mesh';
export { paintedTerrain, type TerrainLook, type TerrainMaterialFactory } from './material';
export type { HeightField } from './field';
export type { GroundMaps } from './maps';

/** En ince katın yarıçapı, metre. */
export const RANGE: Record<Quality, number> = { low: 96, mid: 150, high: 210, ultra: 420 };

export class WorldTerrain implements System {
  readonly id = 'terrain';
  readonly uniforms = makeWorldUniforms();
  field!: HeightField;
  maps!: GroundMaps;
  surface!: SurfaceMaps;
  rocks!: Rocks;
  readonly group = new THREE.Group();
  private mesh!: TerrainMesh;
  private ctx!: GameContext;
  private quality: Quality = 'high';

  /** `material` verilmezse kendi boyalı malzemesi kullanılır. */
  constructor(private readonly material: TerrainMaterialFactory = paintedTerrain, private readonly base = './world/') {}

  /** Yalnız veri; sahneye dokunmaz. `ctx.terrain` olacak alan `field`tır. */
  async load(): Promise<HeightField> {
    const read = async (name: string): Promise<ArrayBuffer> => { const r = await fetch(this.base + name); if (!r.ok) throw new Error(`${name}: ${r.status}`); return r.arrayBuffer(); };
    const files = Promise.all([read('yukseklik.bin'), read('haritalar.bin')]);
    const ready = await prepare<{ files: [Packed, Packed]; roads: Uint8Array<ArrayBuffer> }>(
      () => new Worker(new URL('./land.worker.ts', import.meta.url), { type: 'module' }), files);
    const [heights, maps] = ready?.files ?? await Promise.all((await files).map(unpack));
    this.maps = new GroundMaps(maps, ready?.roads); this.field = new HeightField(heights);
    return this.field;
  }

  private ground?: Promise<void>;
  prepare(ctx: GameContext): Promise<void> { return this.ground ??= loadGround(ctx); }

  async init(ctx: GameContext): Promise<void> {
    this.ctx = ctx; this.quality = ctx.quality; await Promise.all([this.field ?? this.load(), this.prepare(ctx)]);
    if (ctx.quality === 'ultra') await new Promise((done) => setTimeout(done));
    const u = this.uniforms, rng = ctx.rng.fork('terrain'); u.uNoise.value = makeNoiseTexture(rng.fork('noise'));
    this.surface = new SurfaceMaps(ctx.renderer, makeHeightTexture(this.field), ctx.quality === 'low'); u.uSurface.value = this.surface.surface.texture; paintUniforms.uLandShade.value = this.surface.sun.texture; paintUniforms.uLandShadeAt.value.set(-EXTENT / 2, -EXTENT / 2, 1 / EXTENT);
    if (ctx.quality === 'ultra') await new Promise((done) => setTimeout(done));
    this.mesh = new TerrainMesh(this.field, this.surface.heights, MAX_TILES[ctx.quality]); this.rocks = makeRocks(this.field, rng.fork('rocks'), u); this.surface.cast(this.rocks.meshes);
    this.group.add(this.mesh.group, this.rocks.group); this.setQuality(ctx.quality); ctx.scene.add(this.group); this.surface.update(u.uSunDir.value);
  }

  setQuality(q: Quality): void {
    const sameProgram = this.material === paintedTerrain && q !== this.quality && q !== 'low' && this.quality !== 'low';
    if (q !== this.quality) this.ground = loadGround(this.ctx);
    this.quality = q; this.mesh.range = RANGE[q]; this.mesh.setCapacity(MAX_TILES[q]);
    if (sameProgram) {
      this.group.traverse((mesh) => {
        if (mesh instanceof THREE.Mesh && mesh.material instanceof THREE.ShaderMaterial && mesh.material.uniforms.uShape) {
          mesh.material.uniforms.uShape.value[0] = Field.range(q);
        }
      });
      return;
    }
    this.rocks.paint(paintedCrag({ mesh: this.mesh.uniforms, world: this.uniforms, maps: this.maps, quality: q }));
    this.mesh.setMaterials((part) => this.material({ world: this.uniforms, mesh: this.mesh.uniforms, maps: this.maps, quality: this.quality }, part));
  }

  /** Kamera yerleştikten ve `render` ışığı kurduktan sonra çağrılır. */
  update(dt: number, _time?: number): void {
    this.surface.update(this.uniforms.uSunDir.value); this.mesh.update(this.ctx.camera, dt);
  }
  /** Işınlanma ve kamera kesmesinden sonra. */
  snap(): void { this.mesh.snap(); }

  dispose(): void { this.group.removeFromParent(); this.mesh.dispose(); this.rocks.dispose(); this.surface.dispose(); this.maps.dispose(); this.uniforms.uNoise.value?.dispose(); paintUniforms.uLandShadeAt.value.z = 0; }
}
