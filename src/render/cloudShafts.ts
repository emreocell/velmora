/** Bulutların arasından inen büyük huzmeler. Yerdeki bulut gölgesiyle aynı gürültüyü okur: huzme, gölgenin kenarına düşer ve bulutla yürür. */
import { AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, type Scene, ShaderMaterial, Vector2, type Vector3 } from 'three';
import type { Quality } from '../contracts';
import { CLOUD_ALTITUDE, CLOUD_CELL } from './cloudField';
import { NOISE } from './glsl';
import { paintUniforms } from './uniforms';

/** Huzmeler bulut düzleminde ACROSS² gözlük bir ızgaradan iner; göz boyu CELL metre. */
const ACROSS = 15, CELL = 118, REACH = (ACROSS * CELL) / 2;
/** Huzmenin göründüğü en alçak ve en yüksek yer (m); en yatık güneş. */
const FOOT = -20, HEAD = 330, LOWEST_SUN = 0.24;
const COUNT: Record<Quality, number> = { low: 0, mid: 113, high: ACROSS ** 2, ultra: ACROSS ** 2 };

const VERTEX = /* glsl */`
attribute vec2 aCell; uniform vec2 uCell; uniform vec3 uSunDir, uCloudShade; uniform float uTime;
varying vec2 vQ; varying float vA; varying float vSeed;
${NOISE}
void main(){
  vec2 c = uCell + aCell, h = hash22(c + 7.), roof = (c + h) * ${CELL.toFixed(1)}; float s = hash12(c + 23.);
  vec2 q = roof / ${CLOUD_CELL.toFixed(1)}; float cover = vnoise(q) * .66 + vnoise(q * 2.9 + 7.) * .34;
  vQ = vec2(position.x * 2., position.y + .5); vSeed = s;
  // Yalnız bulutun kıyısındaki aralıktan ışık iner; açık gökte ve bulutun altında huzme yoktur.
  float gap = smoothstep(.36, .46, cover) * smoothstep(.62, .52, cover);
  vec3 dir = normalize(vec3(uSunDir.x, max(uSunDir.y, ${LOWEST_SUN}), uSunDir.z));
  float y = mix(${FOOT.toFixed(1)}, ${HEAD.toFixed(1)}, vQ.y); vec3 at = vec3(roof.x + uCloudShade.x, y, roof.y + uCloudShade.y); at.xz -= dir.xz / dir.y * (${CLOUD_ALTITUDE.toFixed(1)} - y);
  vec3 ray = at - cameraPosition; float dist = length(ray), wide = 10. + 34. * s * s;
  vA = gap * (.35 + .65 * h.y) * smoothstep(40., 190., dist) * smoothstep(${REACH.toFixed(1)}, ${(REACH * 0.55).toFixed(1)}, length(ray.xz)) * (.2 + pow(max(0., dot(ray / dist, uSunDir)), 3.)) * (.8 + .2 * sin(uTime * .22 + s * 40.));
  at += normalize(cross(dir, ray)) * position.x * wide * 2.;
  gl_Position = vA < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(at, 1.);
}`;
const FRAGMENT = /* glsl */`
varying vec2 vQ; varying float vA; varying float vSeed; uniform sampler2D uBrush; uniform vec3 uSkyGlow, uSunColor; uniform float uAmount;
void main(){
  float soft = pow(max(0., 1. - abs(vQ.x)), 1.6), thread = texture2D(uBrush, vec2(vQ.y * .22 + vSeed, vQ.x * .3 + vSeed * 5.)).r;
  gl_FragColor = vec4((uSkyGlow * .6 + uSunColor * .22) * soft * (.6 + .8 * thread) * smoothstep(0., .3, vQ.y) * smoothstep(1., .72, vQ.y) * vA * uAmount, 1.);
}`;

export class CloudShafts {
  private readonly cell = new Vector2();
  private readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;

  constructor(private readonly scene: Scene, quality: Quality) {
    const g = new InstancedBufferGeometry().copy(new PlaneGeometry(1, 1, 1, 6) as unknown as InstancedBufferGeometry), half = (ACROSS - 1) / 2, cells: [number, number][] = [];
    for (let j = -half; j <= half; j++) for (let i = -half; i <= half; i++) cells.push([i, j]);
    // Orta kalite listenin başını çizer: önce satranç tahtasının akları.
    cells.sort((a, b) => Math.abs((a[0] + a[1]) % 2) - Math.abs((b[0] + b[1]) % 2));
    g.setAttribute('aCell', new InstancedBufferAttribute(new Float32Array(cells.flat()), 2));
    this.mesh = new Mesh(g, new ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      uniforms: { ...paintUniforms, uCell: { value: this.cell }, uAmount: { value: 0 } },
    }));
    this.mesh.name = 'bulut huzmesi'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 41; this.mesh.visible = false;
    this.setQuality(quality); scene.add(this.mesh);
  }

  setQuality(q: Quality): void { this.mesh.geometry.instanceCount = COUNT[q]; }

  /** shift bulutların rüzgârla yürüdüğü yol. */
  update(eye: Vector3, sun: Vector3, shift: Vector3, amount: number): void {
    this.mesh.visible = amount > 0.01 && this.mesh.geometry.instanceCount > 0;
    if (!this.mesh.visible) return;
    // Izgara, kameranın üstünü değil, huzmelerin bakış yüksekliğinde geçtiği yeri ortalar.
    const lean = (CLOUD_ALTITUDE - Math.min(eye.y, HEAD)) / Math.max(sun.y, LOWEST_SUN);
    this.cell.set(Math.floor((eye.x + sun.x * lean - shift.x) / CELL), Math.floor((eye.z + sun.z * lean - shift.y) / CELL));
    this.mesh.material.uniforms.uAmount!.value = amount;
  }

  dispose(): void { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
