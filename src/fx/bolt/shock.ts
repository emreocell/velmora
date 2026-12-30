/** Vuruş anı: yerde yayılan halka ve tek karelik ters çakma. */
import * as THREE from 'three';
import type { Terrain } from '../../contracts';
import { NOISE2 } from '../particles/glsl';
import { GroundDisc, discMesh } from './ground-disc';

const RING = /* glsl */ `
uniform float uFront, uPower, uSeed, uEdge; uniform vec3 uLight, uDust;
varying vec2 vP;
${NOISE2}
void main() {
  float r = length(vP); vec2 way = vP / max(r, .001);
  float ragged = (noise2(vP * .16 + uSeed) - .5) * 5. + (noise2(vP * .9) - .5) * 1.8, d = uFront - r + ragged;
  float wide = 1.2 + uFront * .05, crest = exp(-d * d / (wide * wide)), wake = smoothstep(-.6, 2., d) * exp(-max(d, 0.) * .13);
  float streak = noise2(way * 26. + vec2(r * .05, uSeed)) * .8 + noise2(way * 70. + r * .11) * .5; // ışınsal savrulma izleri
  float brim = smoothstep(uEdge * .98, uEdge * .62, r + (streak - .6) * uEdge * .3 + ragged * .12); // ızgaranın kenarı hiç görünmez
  float dust = clamp(wake * (.2 + streak) * uPower, 0., 1.) * .75 * brim;
  gl_FragColor = vec4(uDust * dust + uLight * (crest * .8 + wake * streak * .25) * uPower * streak * brim, dust);
  #include <colorspace_fragment>
}`;

const RING_SECONDS = 1.6;
const FRONT_RATE = 3.1;
/** Yerden yüksekliği, m: fazlası üstünde duranların ayağını örter */
const LIFT = 0.14;

export class Shock {
  readonly object: THREE.Mesh;
  private readonly disc: GroundDisc;
  private readonly material: THREE.ShaderMaterial;

  constructor(readonly radius: number, light: THREE.ColorRepresentation = '#ffc98e', dust: THREE.ColorRepresentation = '#8a6a58') {
    this.disc = new GroundDisc(radius, 46, 96);
    this.material = new THREE.ShaderMaterial({
      fragmentShader: RING, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: 'varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      uniforms: { uFront: { value: 0 }, uPower: { value: 0 }, uSeed: { value: 0 }, uEdge: { value: radius }, uLight: { value: new THREE.Color(light) }, uDust: { value: new THREE.Color(dust) } },
    });
    this.object = discMesh(this.disc, this.material, 3);
  }

  place(terrain: Terrain, at: THREE.Vector3, seed: number): void {
    this.disc.fit(terrain, at.x, at.z, LIFT); this.object.position.set(at.x, 0, at.z); this.material.uniforms.uSeed!.value = seed % 97;
  }

  /** Halkanın yarıçapı; ot dalgası ve toz bununla eşleşir. */
  static front(age: number, radius: number): number { return radius * (1 - Math.exp(-FRONT_RATE * age)); }
  /** `front` ters yönde: halka r uzaklığına kaç saniyede varır. */
  static arrival(r: number, radius: number): number { return -Math.log(1 - r / radius) / FRONT_RATE; }

  update(age: number): void {
    const k = age / RING_SECONDS; this.object.visible = age >= 0 && k < 1;
    this.material.uniforms.uFront!.value = Shock.front(age, this.radius); this.material.uniforms.uPower!.value = (1 - k) ** 3;
  }

  dispose(): void { this.object.removeFromParent(); this.disc.dispose(); this.material.dispose(); }
}

/** Ekranı karıştırma denklemleriyle ters çevirir; sahne dokusuna ihtiyaç duymaz. `cameraFx.desaturate(1)` ile siyah beyaz olur. */
export class ImpactFrame {
  readonly object = new THREE.Group();
  private readonly geometry = new THREE.PlaneGeometry(2, 2);
  private readonly materials: THREE.ShaderMaterial[];

  constructor(contrast = 5) {
    const layer = (value: number, equation: THREE.BlendingEquation, src: THREE.BlendingDstFactor, dst: THREE.BlendingDstFactor): THREE.ShaderMaterial => new THREE.ShaderMaterial({
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `void main() { gl_FragColor = vec4(vec3(${value.toFixed(2)}), 1.); }`,
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: equation, blendSrc: src, blendDst: dst, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.materials = [
      layer(contrast, THREE.AddEquation, THREE.ZeroFactor, THREE.SrcColorFactor),
      layer(1, THREE.MinEquation, THREE.OneFactor, THREE.OneFactor),
      layer(1, THREE.SubtractEquation, THREE.OneFactor, THREE.OneFactor),
    ];
    this.materials.forEach((m, i) => { const q = new THREE.Mesh(this.geometry, m); q.frustumCulled = false; q.renderOrder = 1000 + i; this.object.add(q); });
    this.object.visible = false;
  }

  dispose(): void { this.object.removeFromParent(); this.geometry.dispose(); this.materials.forEach((m) => m.dispose()); }
}
