import * as T from 'three';
import { NOISE } from '../../render/glsl';
import { paintUniforms } from '../../render/uniforms';

const PIECES = 14, SPLINTERS = 18, BEND = 9;
/** Boynuz halkası ve taç: yarıçap, bandın yüksekliği ve kalınlığı, m. */
export const HORN = { radius: 2.35, band: 0.62, thick: 0.34 }, HALO = { radius: 5.9, band: 0.95, thick: 0.55 };
const VERTEX = /* glsl */ `
  attribute vec3 spec; varying vec3 own, n, world; varying vec2 st; varying float seed, life;
  void main() {
    st = uv; seed = spec.x; life = spec.y; own = position;
    vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); world = w.xyz; n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
/** Işıyan altın: oyuk işaretler daha parlak, kırık uçlar beyaza yakın. */
const FRAGMENT = /* glsl */ `
  uniform float clock, glow; varying vec3 own, n, world; varying vec2 st; varying float seed, life;
  ${NOISE}
  void main() {
    vec3 v = normalize(cameraPosition - world); float facing = abs(dot(normalize(n), v)), grain = vnoise(st * vec2(22., 5.) + seed * 9.);
    vec2 q = vec2(fract(st.x * 5. + seed * 3.), st.y); float pick = hash12(vec2(floor(st.x * 5. + seed * 3.), seed * 7.));
    float rune = min(abs(q.y - .5 - (q.x - .5) * (pick > .5 ? 1.1 : -1.1)), abs(q.x - .3 - .3 * pick)) , line = smoothstep(.09, .03, rune) * step(.16, q.y) * step(q.y, .84) * step(.12, q.x);
    float frame = smoothstep(.10, .05, min(st.y, 1. - st.y)), breath = .85 + .15 * sin(clock * 2.1 + seed * 6.);
    vec3 c = mix(vec3(.80, .40, .08), vec3(1.55, .92, .28), .35 + .5 * grain) * (.55 + .6 * facing);
    c = mix(c, vec3(2.7, 2.0, .85), max(line, frame * .6)) * breath * glow;
    gl_FragColor = vec4(c, life);
    #include <colorspace_fragment>
  }`;

/** Halkanın bir parçası: bir radyanlık yay, uçları kırık. Birim yarıçaplıdır; bant y, kalınlık dışa doğru. */
function shard(): T.BufferGeometry {
  const at: number[] = [], uv: number[] = [], index: number[] = [], corners = [[1, -0.5], [1, 0.5], [0, 0.5], [0, -0.5]] as const;
  for (let i = 0; i <= BEND; i++) {
    const u = i / BEND, jag = i === 0 ? -0.1 : i === BEND ? 0.12 : 0;
    corners.forEach(([out, y], c) => {
      const a = u - 0.5 + jag * (y > 0 ? 1 : -0.4) * (out ? 1 : 0.6), r = 1 + (out - 0.5) * 0.16;
      at.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(u, c === 1 || c === 2 ? 1 : 0);
      if (i) { const w = i * 4, p = w - 4, d = (c + 1) % 4; index.push(p + c, w + c, w + d, p + c, w + d, p + d); }
    });
  }
  const e = BEND * 4;
  index.push(0, 1, 2, 0, 2, 3, e, e + 2, e + 1, e, e + 3, e + 2);
  const g = new T.BufferGeometry().setIndex(index).toNonIndexed();
  g.deleteAttribute('normal');
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(index.flatMap((i) => at.slice(i * 3, i * 3 + 3))), 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(index.flatMap((i) => uv.slice(i * 2, i * 2 + 2))), 2));
  g.computeVertexNormals();
  return g;
}

/** Kırık altın mühür: fırtınada boynuzların çevresinde iki bilek, taçta başın üstünde büyük hale. */
export class Crown {
  /** 0 boynuzlarda, 1 taç. */ halo = 0;
  glow = 1;
  /** Boynuz başına kalan pay; kırılan halkanın parçaları savrulur. */ readonly whole = new Float32Array([1, 1]);
  private readonly mesh: T.InstancedMesh<T.BufferGeometry, T.ShaderMaterial>;
  private readonly spec: T.InstancedBufferAttribute;
  private readonly now = { halo: 0, whole: new Float32Array([1, 1]) };
  private readonly t = new T.Object3D();
  private readonly tilt = new T.Quaternion();
  private readonly spun = new T.Quaternion();
  private readonly e = new T.Euler();
  private readonly p = new T.Vector3();
  private readonly home = new T.Vector3();
  constructor(parent: T.Object3D) {
    const g = shard(), n = PIECES + SPLINTERS;
    this.spec = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    g.setAttribute('spec', this.spec);
    this.mesh = new T.InstancedMesh(g, new T.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, side: T.DoubleSide, uniforms: { ...paintUniforms, clock: { value: 0 }, glow: { value: 1 } } }), n);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    parent.add(this.mesh);
  }
  jump(): void { this.now.halo = this.halo; this.now.whole.set(this.whole); }
  /** `horns` iki boynuzun, `head` tacın ortası; `lean` halkaların dünyadaki eğimi. */
  update(dt: number, clock: number, horns: readonly [T.Vector3, T.Vector3], head: T.Vector3, lean: T.Quaternion): void {
    const { mesh, now, t, p, home } = this;
    now.halo = T.MathUtils.damp(now.halo, this.halo, 1.6, dt);
    for (const i of [0, 1]) now.whole[i] = T.MathUtils.damp(now.whole[i]!, this.whole[i]!, 5, dt);
    const h = T.MathUtils.smoothstep(now.halo, 0, 1), flight = Math.sin(Math.PI * h);
    for (let i = 0; i < PIECES + SPLINTERS; i++) {
      const splinter = i >= PIECES, side = i % 2, k = Math.floor(i / 2), n = splinter ? SPLINTERS / 2 : PIECES / 2, own = Math.sin(i * 12.9898) * 0.5 + 0.5, whole = Math.max(now.whole[side]!, h);
      const small = (k + own * 0.35) / n * Math.PI * 2 + clock * (side ? 0.55 : -0.5), big = (i % PIECES + own * 0.4) / PIECES * Math.PI * 2 + clock * 0.22, away = splinter ? 1.12 + 0.35 * own : 1 + 0.03 * Math.sin(clock * 1.3 + i);
      const a = T.MathUtils.lerp(small, big, h), r = T.MathUtils.lerp(HORN.radius * (1 + (1 - whole) * 1.6), HALO.radius, h) * away + flight * 3 * own;
      home.lerpVectors(horns[side]!, head, h);
      this.tilt.copy(lean).multiply(this.spun.setFromEuler(this.e.set(T.MathUtils.lerp(-0.5, 0.12, h), 0, T.MathUtils.lerp(side ? 0.62 : -0.62, 0.05, h))));
      p.set(Math.sin(a) * r, (own - 0.5) * (splinter ? 1.5 : 0.35) + 0.15 * Math.sin(clock * 1.7 + i * 2.1), Math.cos(a) * r);
      t.quaternion.copy(this.tilt).multiply(this.spun.setFromEuler(this.e.set(splinter ? clock * (0.6 + own) : 0.12 * Math.sin(i * 5), a, splinter ? i * 1.7 : 0.10 * Math.sin(i * 3.3))));
      const size = splinter ? 0.26 + 0.3 * own : T.MathUtils.lerp(HORN.radius * 0.72, HALO.radius * (0.26 + 0.2 * own), h), band = splinter ? size : T.MathUtils.lerp(HORN.band, HALO.band, h);
      // Yayın parçası kendi merkezinden değil halkanın merkezinden döner: geri çekilir.
      p.x -= Math.sin(a) * size; p.z -= Math.cos(a) * size;
      t.position.copy(p).applyQuaternion(this.tilt).add(home);
      t.scale.set(size, band, size);
      t.updateMatrix();
      mesh.setMatrixAt(i, t.matrix);
      this.spec.setXYZ(i, own, T.MathUtils.clamp(whole * 1.4 - (splinter ? 0 : 0.4 * own), 0, 1), 0);
    }
    mesh.instanceMatrix.needsUpdate = this.spec.needsUpdate = true;
    const u = mesh.material.uniforms;
    u.clock!.value = clock; u.glow!.value = this.glow;
    mesh.visible = this.glow > 0.02;
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
