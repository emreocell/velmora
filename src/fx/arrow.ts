/** Uçan ok: ince gövde, taş uç, iki tüy. Rengi elementten gelir; saplanınca yerinde kalır. */
import * as THREE from 'three';
import type { Air, Part } from './lanes';

const LENGTH = 0.95;
const SIDES = 7;
const FORWARD = new THREE.Vector3(1, 0, 0);

/** Köşe rengi: r gövde, g uç, b tüy payı. */
const arrowGeometry = (): THREE.BufferGeometry => {
  const pos: number[] = [], tone: number[] = [], idx: number[] = [];
  const ring = (x: number, r: number, c: readonly number[], flat = 1): number => { const o = pos.length / 3; for (let i = 0; i < SIDES; i++) { const a = (i / SIDES) * Math.PI * 2; pos.push(x, Math.cos(a) * r, Math.sin(a) * r * flat); tone.push(...c); } return o; };
  const join = (a: number, b: number): void => { for (let i = 0; i < SIDES; i++) { const n = (i + 1) % SIDES; idx.push(a + i, b + i, a + n, a + n, b + i, b + n); } };
  const wood = [1, 0, 0], tip = [0, 1, 0], vane = [0, 0, 1];
  join(ring(-LENGTH, 0.014, wood), ring(-0.1, 0.012, wood)); const base = ring(-0.12, 0.012, tip), belly = ring(-0.07, 0.038, tip, 0.45), end = ring(0.06, 0.001, tip); join(base, belly); join(belly, end);
  for (const [y, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { const o = pos.length / 3; for (const [x, h] of [[-0.95, 0.01], [-0.99, 0.075], [-0.72, 0.01], [-0.8, 0.06]] as const) { pos.push(x, y * h, z * h); tone.push(...vane); } idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
};

export class Arrow implements Part {
  readonly object: THREE.Mesh;
  /** Ucun kendi ışığı */ heat = 0;
  private readonly material: THREE.ShaderMaterial;

  constructor() {
    const color = (c: string): THREE.IUniform => ({ value: new THREE.Color(c) });
    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { uSun: color('#fff'), uSky: color('#fff'), uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uTint: color('#ffc070'), uHeat: { value: 0 } },
      vertexShader: 'attribute vec3 aTone; varying vec3 vTone, vN; varying float vX; void main() { vTone = aTone; vX = position.x; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uSky, uSunDir, uTint; uniform float uHeat; varying vec3 vTone, vN; varying float vX;
        void main() {
          float grain = .8 + .4 * fract(sin(floor(vX * 60.) * 12.98) * 437.5); vec3 c = (vec3(.36, .22, .12) * vTone.r + vec3(.42, .40, .44) * vTone.g + vec3(.72, .62, .44) * vTone.b) * grain;
          c *= uSky + uSun * abs(dot(normalize(vN), uSunDir)) * .8; c += uTint * uHeat * (vTone.g * 2.4 + vTone.r * smoothstep(-.6, -.1, vX) * .9); gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new THREE.Mesh(arrowGeometry(), this.material); this.object.frustumCulled = false; this.object.castShadow = true;
  }

  tint(c: THREE.ColorRepresentation): void { (this.material.uniforms.uTint!.value as THREE.Color).set(c); }
  /** Ucu `at` noktasında, `dir` yönünde. */
  aim(at: THREE.Vector3, dir: THREE.Vector3): void { this.object.position.copy(at); this.object.quaternion.setFromUnitVectors(FORWARD, dir); }
  light(a: Air): void { const u = this.material.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(): void { this.material.uniforms.uHeat!.value = this.heat; }
  clear(): void { this.heat = 0; this.object.visible = false; }
  dispose(): void { this.object.removeFromParent(); this.object.geometry.dispose(); this.material.dispose(); }
}
