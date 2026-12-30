/** Su sistemi: deniz ve göller, dereler ve şelaleler, buz levhaları, bulut denizi. Arazi kurulduktan sonra başlatılır. */
import * as THREE from 'three';
import type { GameContext, Quality, System } from '../../contracts';
import type { WorldTerrain } from '../terrain';
import { cloudGrid, makeCloudSea } from './clouds';
import { makeIce, type Ice } from './ice';
import { waterUniforms } from './paint';
import { makeStreams, type Streams } from './streams';
import { makeWaterSurface } from './surface';

export class WorldWater implements System {
  readonly id = 'water';
  readonly group = new THREE.Group();
  private quality?: Quality;
  private ctx!: GameContext;
  private surface!: THREE.Mesh; private clouds!: THREE.Mesh; private streams!: Streams; private ice!: Ice;

  constructor(private readonly terrain: WorldTerrain) {}

  init(ctx: GameContext): void { this.ctx = ctx; ctx.scene.add(this.group); this.setQuality(ctx.quality); }

  setQuality(q: Quality): void {
    const prev = this.quality;
    this.quality = q;
    if (prev === q) return;
    if ((prev === 'high' && q === 'ultra') || (prev === 'ultra' && q === 'high')) {
      this.clouds.geometry.dispose();
      this.clouds.geometry = cloudGrid(q);
      return;
    }
    if (this.surface) this.clear();
    const { field } = this.terrain, u = waterUniforms(this.terrain); this.surface = makeWaterSurface(u, q); this.clouds = makeCloudSea(u, q); this.streams = makeStreams(field, u, q);
    this.ice = makeIce(field, this.ctx.rng.fork('ice'), u, q); field.overlay = this.ice.overlay; this.group.add(this.ice.mesh, this.surface, this.streams.group, this.clouds);
  }

  private clear(): void {
    this.group.clear(); this.streams.dispose(); this.ice.dispose(); this.terrain.field.overlay = null;
    for (const m of [this.surface, this.clouds]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  }
  dispose(): void { this.clear(); this.group.removeFromParent(); }
}
