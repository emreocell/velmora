/** Kamerayla birlikte sarılan yağmur kutusu. Şiddeti `atmosphere.rain` belirler; hava sistemi bunu doğrudan kullanabilir. */
import * as THREE from 'three';
import type { Rng } from '../../contracts';

const BOX = new THREE.Vector3(46, 26, 46);
const FALL = 21;

export class Rain {
  readonly object: THREE.Mesh;
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material: THREE.ShaderMaterial;

  constructor(private readonly drops: number, rng: Rng) {
    const quad = new THREE.PlaneGeometry(1, 1), seed = new Float32Array(drops * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = rng.next();
    this.geometry.setIndex(quad.index).setAttribute('position', quad.getAttribute('position')).setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.material = new THREE.ShaderMaterial({
      transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uFall: { value: new THREE.Vector3() }, uSlant: { value: new THREE.Vector3(0, -1, 0) }, uAmount: { value: 0 }, uTint: { value: new THREE.Color('#c8c4ea') } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; uniform vec3 uFall, uSlant; varying vec2 vUv; varying float vAlpha;
        const vec3 BOX = vec3(${BOX.x.toFixed(1)}, ${BOX.y.toFixed(1)}, ${BOX.z.toFixed(1)});
        void main() {
          vec3 p = mod(aSeed.xyz * BOX + uFall * (.85 + .3 * aSeed.w) - cameraPosition, BOX) - BOX * .5;
          vec3 side = normalize(cross(uSlant, p + vec3(.001)));
          float far = length(p); vAlpha = smoothstep(1.2, 4., far) * smoothstep(23., 12., far); vUv = uv;
          p += side * position.x * (.007 + far * .0011) + uSlant * position.y * (.5 + aSeed.w * .5);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAmount; uniform vec3 uTint; varying vec2 vUv; varying float vAlpha;
        void main() { float a = (1. - abs(vUv.x * 2. - 1.)) * sin(vUv.y * 3.1416) * vAlpha * (.2 + .25 * uAmount); gl_FragColor = vec4(uTint * a * .7, a * .35);
          #include <colorspace_fragment>
        }`,
    });
    this.object = new THREE.Mesh(this.geometry, this.material); this.object.frustumCulled = false; this.object.renderOrder = 30;
  }

  update(dt: number, amount: number, wind: { x: number; z: number; strength: number }): void {
    const u = this.material.uniforms, slant = u.uSlant!.value as THREE.Vector3;
    this.object.visible = amount > 0.01; this.geometry.instanceCount = Math.floor(this.drops * Math.min(1, amount)); u.uAmount!.value = amount;
    slant.set(wind.x * wind.strength * 0.12, -1, wind.z * wind.strength * 0.12).normalize(); (u.uFall!.value as THREE.Vector3).addScaledVector(slant, FALL * dt);
  }

  reset(): void { (this.material.uniforms.uFall!.value as THREE.Vector3).set(0, 0, 0); }

  dispose(): void { this.object.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
