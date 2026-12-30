import * as THREE from 'three';
import type { Quality } from '../../contracts';
import type { Game } from '../game';
import type { PhasedSystem } from '../systems';
import { HillTerrain } from '../terrain';
import { createFlora } from './flora';
import { createGrass, type Meadow } from './grass';
import { createGround } from './ground';
import { createShared, refreshShared, type Shared } from './paint';
import { createSky } from './sky';

const SHADOW_REACH = 46;
const SHADOW_PIXELS: Record<Quality, number> = { low: 1024, mid: 2048, high: 4096, ultra: 4096 };
const SUN = new THREE.Vector3(-0.62, 0.255, -0.74).normalize();
const SEAL = new THREE.Vector3(0.05, 0.255, -0.96);

/** `render/` ve `world/` gelene kadar sahne: boyalı tepeler, altın saat, ot ve ağaç. Onlar gelince kaydı silinir. */
export class StandInStage implements PhasedSystem {
  readonly id = 'yer-tutucu-sahne';
  private readonly root = new THREE.Group();
  private readonly sun = new THREE.DirectionalLight('#ffcb92', 5.2);
  private readonly right = new THREE.Vector3();
  private readonly above = new THREE.Vector3();
  private readonly shared: Shared;
  private readonly meadow: Meadow;

  constructor(private readonly game: Game) {
    const { ctx } = game, terrain = ctx.terrain;
    if (!(terrain instanceof HillTerrain)) throw new Error('yer tutucu sahne yalnız kendi tepeleriyle çalışır');
    this.shared = createShared(terrain, game.marks, SUN);
    this.meadow = createGrass(this.shared, ctx.rng.fork('ot'));
    this.root.add(createSky(this.shared, SEAL), createGround(terrain, this.shared), createFlora(terrain, this.shared, ctx.rng.fork('ağaç'), game.solids), this.meadow.group);
    // Gölge lacivert-mor: gökten soğuk, yerden sıcak dolgu.
    this.root.add(new THREE.HemisphereLight('#a9b0f0', '#a88f86', 2.1), this.sun, this.sun.target);
    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.camera.left = s.camera.bottom = -SHADOW_REACH;
    s.camera.right = s.camera.top = SHADOW_REACH;
    s.camera.near = 1; s.camera.far = 420;
    s.bias = -0.0004; s.normalBias = 0.05; s.radius = 2.5;
    ctx.renderer.shadowMap.enabled = true;
    ctx.renderer.shadowMap.type = THREE.PCFShadowMap;
    ctx.renderer.toneMapping = THREE.NeutralToneMapping;
    ctx.renderer.toneMappingExposure = 1;
    this.right.crossVectors(THREE.Object3D.DEFAULT_UP, SUN).normalize();
    this.above.crossVectors(SUN, this.right);
    ctx.scene.add(this.root);
    this.setQuality(ctx.quality);
  }

  setQuality(q: Quality): void {
    this.meadow.setQuality(q);
    this.sun.shadow.mapSize.setScalar(SHADOW_PIXELS[q]);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
  }

  /** Kamera yerleştikten sonra; gölge ve ot onu izler. */
  late(): void {
    const { ctx, focus, marks, air, clock } = this.game;
    refreshShared(this.shared, ctx, marks, air, focus, clock.time);
    this.meadow.aim(ctx.camera);
    // Gölge haritası piksel adımlarla kayar, kenarlar titremez.
    const texel = (SHADOW_REACH * 2) / this.sun.shadow.mapSize.x, { target } = this.sun;
    const u = Math.round(focus.dot(this.right) / texel) * texel, v = Math.round(focus.dot(this.above) / texel) * texel;
    target.position.copy(this.right).multiplyScalar(u).addScaledVector(this.above, v).addScaledVector(SUN, focus.dot(SUN));
    this.sun.position.copy(target.position).addScaledVector(SUN, 200);
    target.updateMatrixWorld();
  }

  dispose(): void {
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
    });
    (this.shared.uHeights!.value as THREE.Texture).dispose();
    this.sun.shadow.map?.dispose();
    this.root.removeFromParent();
  }
}
