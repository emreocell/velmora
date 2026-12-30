/** Araziye oturan kutupsal ızgara: iz, mühür ve şok halkası bunun üstüne çizilir. Yerel xz metredir. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';

export class GroundDisc extends THREE.BufferGeometry {
  /** ease > 1 halkaları merkeze sıklaştırır. */
  constructor(readonly radius: number, rings: number, spokes: number, ease = 1) {
    super();
    const pos = new Float32Array((rings + 1) * (spokes + 1) * 3), idx: number[] = [];
    let o = 0;
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= spokes; s++) {
      const d = radius * (r / rings) ** ease, a = (s / spokes) * Math.PI * 2;
      pos[o++] = Math.cos(a) * d; o++; pos[o++] = Math.sin(a) * d;
      if (r < rings && s < spokes) { const i = r * (spokes + 1) + s, j = i + spokes + 1; idx.push(i, i + 1, j, j, i + 1, j + 1); }
    }
    this.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.setIndex(idx);
  }

  /** Mesh `position` değeri (x, 0, z) olmalı; yükseklik dünya cinsindendir. */
  fit(terrain: Terrain, x: number, z: number, lift: number, bump?: (r: number, angle: number) => number): void {
    const p = this.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), pz = p.getZ(i);
      p.setY(i, terrain.heightAt(x + px, z + pz) + lift + (bump ? bump(Math.hypot(px, pz), Math.atan2(pz, px)) : 0));
    }
    p.needsUpdate = true;
  }
}

export const discMesh = (g: GroundDisc, m: THREE.Material, order: number): THREE.Mesh => {
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.visible = false; return mesh;
};
