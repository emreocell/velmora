/** Kameraya dönük şeritlerden şimşek: beyaz çekirdek + yumuşatılmış geniş hale. İki çizim çağrısı. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';
import { PathSet, growTree, type TreeStyle } from './path';

/** Hale her kaçıncı noktayı izler; seyrek olunca sert köşede katlanmaz. */
const HALO_STRIDE = 4;

const vertex = (halo: boolean): string => /* glsl */ `
attribute vec3 aTangent; attribute vec4 aRibbon; // yan, kalınlık, sıra, uçtaki sönüm
uniform float uWidth, uHeight, uRoot;
varying vec3 vRibbon; varying float vFade, vDepth;
void main() {
  vec4 mv = viewMatrix * vec4(position, 1.);
  vec3 side = cross((viewMatrix * vec4(aTangent, 0.)).xyz, mv.xyz);
  float w = aRibbon.y * uWidth * ${halo ? '1.' : '1.9'};
  float pixel = -mv.z * 2. / (projectionMatrix[1][1] * uHeight);
  float drawn = max(w, pixel * 1.3);
  vFade = w / drawn;
  mv.xyz += side / max(length(side), 1e-4) * aRibbon.x * drawn;
  float root = smoothstep(uRoot * .06, uRoot, aRibbon.z); vFade *= root * root * root; // tepe bulutta erir
  vRibbon = aRibbon.xzw;
  gl_Position = projectionMatrix * mv;
}`;

const CORE = /* glsl */ `
uniform vec3 uCore, uSkyTint, uGroundTint; uniform float uPower, uReveal;
varying vec3 vRibbon; varying float vFade;
void main() {
  if (vRibbon.y > uReveal) discard;
  float v = min(abs(vRibbon.x), 1.); // çoklu örneklemede 1'i aşabilir
  float core = smoothstep(.62, .3, v), edge = pow(1. - v, 1.6);
  float tip = exp(-(uReveal - vRibbon.y) * 26.) * step(uReveal, .999);
  vec3 tint = mix(uSkyTint, uGroundTint, smoothstep(.45, 1., vRibbon.y));
  gl_FragColor = vec4((uCore * core * (1. + tip * 2.) + tint * edge) * uPower * vFade, 0.);
  #include <colorspace_fragment>
}`;

const HALO = /* glsl */ `
uniform vec3 uSkyTint, uGroundTint; uniform float uPower, uReveal;
varying vec3 vRibbon; varying float vFade;
void main() {
  if (vRibbon.y > uReveal) discard;
  float v = max(1. - abs(vRibbon.x), 0.);
  float glow = (v * v * v * .8 + smoothstep(.6, 1., v) * .5) * vRibbon.z;
  vec3 tint = mix(uSkyTint, uGroundTint, smoothstep(.6, 1.05, vRibbon.y));
  gl_FragColor = vec4(tint * glow * uPower * vFade, 0.);
  #include <colorspace_fragment>
}`;

class Ribbons {
  readonly geometry = new THREE.BufferGeometry();
  private readonly pos: THREE.BufferAttribute;
  private readonly tan: THREE.BufferAttribute;
  private readonly rib: THREE.BufferAttribute;
  private readonly idx: THREE.BufferAttribute;

  constructor(maxPoints: number) {
    const make = (n: number): THREE.BufferAttribute => new THREE.BufferAttribute(new Float32Array(maxPoints * 2 * n), n).setUsage(THREE.DynamicDrawUsage);
    this.pos = make(3); this.tan = make(3); this.rib = make(4);
    this.idx = new THREE.BufferAttribute(new Uint16Array(maxPoints * 6), 1).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.pos).setAttribute('aTangent', this.tan).setAttribute('aRibbon', this.rib).setIndex(this.idx);
    this.geometry.setDrawRange(0, 0);
  }

  write(set: PathSet, stride: number, maxLevel: number, widen: (level: number) => number): void {
    const pos = this.pos.array as Float32Array, tan = this.tan.array as Float32Array, rib = this.rib.array as Float32Array, idx = this.idx.array as Uint16Array;
    let v = 0, q = 0;
    for (let id = 0; id < set.paths; id++) {
      const level = set.level[id]!; if (level > maxLevel) continue;
      const f = set.first[id]!, last = f + set.count[id]! - 1, wide = widen(level);
      for (let i = f; i <= last; i += stride) {
        const a = Math.max(f, i - stride) * 3, b = Math.min(last, i + stride) * 3;
        const s = (i - f) / (last - f), ends = level === 0 ? 1 : Math.min(1, s * 6) * Math.min(1, (1 - s) * 2.5);
        for (let k = 0; k < 2; k++, v++) {
          for (let c = 0; c < 3; c++) { pos[v * 3 + c] = set.xyz[i * 3 + c]!; tan[v * 3 + c] = set.xyz[b + c]! - set.xyz[a + c]!; }
          rib[v * 4] = k * 2 - 1; rib[v * 4 + 1] = set.width[i]! * wide; rib[v * 4 + 2] = set.along[i]!; rib[v * 4 + 3] = ends;
        }
        if (i > f) { idx[q++] = v - 4; idx[q++] = v - 3; idx[q++] = v - 2; idx[q++] = v - 2; idx[q++] = v - 3; idx[q++] = v - 1; }
      }
    }
    this.geometry.setDrawRange(0, q);
    for (const a of [this.pos, this.tan, this.rib, this.idx]) { a.clearUpdateRanges(); a.addUpdateRange(0, a === this.idx ? q : v * a.itemSize); a.needsUpdate = true; }
  }
}

export interface BoltLook { core: THREE.ColorRepresentation; sky: THREE.ColorRepresentation; ground: THREE.ColorRepresentation; haloWidth: number; haloPower: number; /** Kökün eridiği pay, 0..1 */ root?: number }
export const STORM_LOOK: BoltLook = { core: '#fffaf2', sky: '#7434ff', ground: '#ff9c45', haloWidth: 8, haloPower: 0.42 };
const CLOUD_ROOT = 0.34;
const CORE_GAIN = 2.2;
const TINT_GAIN = 1.5;

export class Bolt {
  readonly object = new THREE.Group();
  readonly paths: PathSet;
  private readonly core: Ribbons;
  private readonly halo: Ribbons;
  private readonly uniforms;
  private readonly materials: THREE.ShaderMaterial[];

  constructor(private readonly look: BoltLook = STORM_LOOK, maxPoints = 2600) {
    this.paths = new PathSet(maxPoints);
    this.core = new Ribbons(maxPoints); this.halo = new Ribbons(maxPoints);
    this.uniforms = {
      uWidth: { value: 1 }, uHeight: { value: 720 }, uReveal: { value: 1 }, uRoot: { value: look.root ?? CLOUD_ROOT },
      uCore: { value: new THREE.Color(look.core).multiplyScalar(CORE_GAIN) },
      uSkyTint: { value: new THREE.Color(look.sky).multiplyScalar(TINT_GAIN) }, uGroundTint: { value: new THREE.Color(look.ground).multiplyScalar(TINT_GAIN) },
    };
    this.materials = [HALO, CORE].map((fragmentShader, i) => new THREE.ShaderMaterial({
      vertexShader: vertex(i === 0), fragmentShader, uniforms: { ...this.uniforms, uPower: { value: 1 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
    }));
    [this.halo, this.core].forEach((r, i) => {
      const mesh = new THREE.Mesh(r.geometry, this.materials[i]);
      mesh.frustumCulled = false; mesh.renderOrder = 20 + i;
      mesh.onBeforeRender = (renderer) => { this.uniforms.uHeight.value = renderer.getRenderTarget()?.height ?? renderer.domElement.height; };
      this.object.add(mesh);
    });
    this.set(0);
  }

  /** Yeni gövde ve dallar. */
  strike(from: THREE.Vector3, to: THREE.Vector3, style: TreeStyle, rng: Rng): void {
    this.paths.clear(); growTree(this.paths, from, to, style, rng); this.commit();
  }

  /** `paths` elle doldurulduysa ekran kartına yazar. */
  commit(): void {
    this.core.write(this.paths, 1, 3, () => 1);
    this.halo.write(this.paths, HALO_STRIDE, 2, (level) => this.look.haloWidth / (1 + level * 0.6));
  }

  /** power 0 ise çizilmez; width vuruşta kalınlaşıp incelmek için. */
  set(power: number, width = 1, reveal = 1): void {
    this.object.visible = power > 0.004;
    this.uniforms.uWidth.value = width; this.uniforms.uReveal.value = reveal;
    this.materials[0]!.uniforms.uPower!.value = power * this.look.haloPower; this.materials[1]!.uniforms.uPower!.value = power;
  }

  dispose(): void {
    this.object.removeFromParent(); this.core.geometry.dispose(); this.halo.geometry.dispose(); this.materials.forEach((m) => m.dispose());
  }
}
