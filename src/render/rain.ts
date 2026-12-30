/** Kameranın çevresinde dönen kutuda yağmur çizgileri. */
import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Scene, ShaderMaterial } from 'three';
import type { Rng } from '../contracts';
import { paintUniforms } from './uniforms';

const COUNT = 2600;

export class Rain {
  private readonly geometry = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1) as unknown as InstancedBufferGeometry);
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(private readonly scene: Scene, rng: Rng) {
    const seed = Float32Array.from({ length: COUNT * 3 }, () => rng.next());
    this.geometry.setAttribute('aSeed', new InstancedBufferAttribute(seed, 3));
    this.mesh = new Mesh(this.geometry, new ShaderMaterial({
      uniforms: paintUniforms, transparent: true, depthWrite: false, side: DoubleSide,
      vertexShader: /* glsl */`
        attribute vec3 aSeed; uniform float uTime; uniform vec4 uWind; varying float vA; varying float vV;
        const vec3 BOX = vec3(34., 22., 34.);
        void main(){
          vec3 fall = normalize(vec3(uWind.x * uWind.z * .16, -1., uWind.y * uWind.z * .16));
          vec3 p = aSeed * BOX + fall * uTime * (19. + aSeed.x * 7.);
          p = mod(p - cameraPosition + BOX * .5, BOX) - BOX * .5;
          vec3 side = normalize(cross(fall, p)); float near = length(p);
          p += cameraPosition + fall * position.y * (.55 + aSeed.z * .5) + side * position.x * (.006 + near * .0007);
          vA = smoothstep(1., 4., near) * smoothstep(17., 9., near); vV = uv.y;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uAmbientSky; uniform vec4 uFlash; varying float vA; varying float vV;
        void main(){ gl_FragColor = vec4(uAmbientSky * 1.6 + .16 + uFlash.rgb * uFlash.a, vA * .5 * smoothstep(0., .5, vV) * smoothstep(1., .8, vV)); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 50;
    this.mesh.name = 'yağmur';
    scene.add(this.mesh);
  }

  update(amount: number): void {
    this.geometry.instanceCount = Math.ceil(COUNT * Math.min(1, amount));
    this.mesh.visible = amount > 0.01;
  }

  dispose(): void { this.scene.remove(this.mesh); this.geometry.dispose(); this.mesh.material.dispose(); }
}
