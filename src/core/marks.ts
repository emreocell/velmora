import * as THREE from 'three';
import type { MarkInput, MarkKind, Marks } from '../contracts';
import { CUT_ASPECT, MARK_CHANNEL, MarkLog } from './markLog';

const WORLD_SIZE = 1920;
const WORLD_PIXELS = 2048;
const DETAIL_SIZE = 256;
const DETAIL_PIXELS = 1024;
/** Ayrıntı penceresi bu kadar kayınca yeniden ortalanır. */
const DETAIL_SLACK = 40;
const BATCH = 256;

const VERTEX = /* glsl */ `
attribute vec4 place; // x, z, yarıçap, açı
attribute vec4 channel;
attribute vec2 traits; // tohum, tür (0 leke, 1 kesik, 2 buz)
uniform vec4 area; // merkez xz, 1 / yarı boy
varying vec2 vLocal; varying vec4 vChannel; varying vec2 vTraits;
void main() {
  float cut = step(0.5, traits.y) * step(traits.y, 1.5);
  vec2 p = position.xy * vec2(1.0, mix(1.0, ${CUT_ASPECT}, cut)) * place.z;
  float c = cos(place.w), s = sin(place.w);
  vec2 world = place.xy + vec2(p.x * c - p.y * s, p.x * s + p.y * c);
  vLocal = position.xy; vChannel = channel; vTraits = traits;
  gl_Position = vec4((world - area.xy) * area.z, 0.0, 1.0);
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vLocal; varying vec4 vChannel; varying vec2 vTraits;
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
void main() {
  float d = length(vLocal), a = atan(vLocal.y, vLocal.x);
  vec2 seed = vec2(fract(vTraits.x * 0.137) * 91.0, fract(vTraits.x * 0.311) * 57.0);
  float rough = noise(vLocal * 5.0 + seed) * 0.6 + noise(vLocal * 13.0 + seed) * 0.4;
  float petal = vTraits.y > 1.5 ? 0.16 * pow(abs(sin(a * 4.0 + seed.x)), 3.0) : 0.10 * noise(vec2(a * 3.0, seed.y));
  float edge = 1.0 - d - (rough - 0.35) * 0.34 - petal;
  float k = clamp(edge * 2.4, 0.0, 1.0);
  k *= 0.82 + 0.18 * rough;
  if (k <= 0.004) discard;
  gl_FragColor = vChannel * k;
}`;

interface Target { rt: THREE.WebGLRenderTarget; area: THREE.Vector4; from: number }

/** İzleri ekran kartında damgalar. Yeni izler `flush` sırasında topluca çizilir; kanallar en büyüğü tutar. */
export class GpuMarks implements Marks {
  readonly origin = { x: -WORLD_SIZE / 2, z: -WORLD_SIZE / 2 };
  readonly size = WORLD_SIZE;
  /** Oyuncunun çevresindeki ayrıntı katmanı; uv aynı kuralla. */
  readonly detail: { texture: THREE.Texture; origin: { x: number; z: number }; size: number };
  readonly log = new MarkLog();

  private readonly world = makeTarget(WORLD_PIXELS, WORLD_SIZE);
  private readonly near = makeTarget(DETAIL_PIXELS, DETAIL_SIZE);
  private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4);
  private readonly channel = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 4), 4);
  private readonly traits = new THREE.InstancedBufferAttribute(new Float32Array(BATCH * 2), 2);
  private readonly geometry = new THREE.InstancedBufferGeometry();
  private readonly material = new THREE.ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    uniforms: { area: { value: new THREE.Vector4() } },
  });
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly keptClear = new THREE.Color();

  constructor() {
    this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    this.geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.geometry.setAttribute('place', this.place);
    this.geometry.setAttribute('channel', this.channel);
    this.geometry.setAttribute('traits', this.traits);
    const quad = new THREE.Mesh(this.geometry, this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
    this.detail = { texture: this.near.rt.texture, origin: { x: -DETAIL_SIZE / 2, z: -DETAIL_SIZE / 2 }, size: DETAIL_SIZE };
  }

  get texture(): THREE.Texture { return this.world.rt.texture; }
  add(m: MarkInput): void { if (this.log.add({ ...m })) this.redraw(); }
  sample(x: number, z: number, kind: MarkKind): number { return this.log.sample(x, z, kind); }
  serialize(): string { return this.log.serialize(); }
  restore(data: string): void { this.log.restore(data); this.redraw(); }

  /** İlk darbenin damgası boş sahnede, kendi doğrusal hedefiyle derlenir. */
  async prepare(renderer: THREE.WebGLRenderer): Promise<void> {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.world.rt);
    const ready = renderer.compileAsync(this.scene, this.camera);
    renderer.setRenderTarget(before);
    await ready;
  }

  /** Kare başına bir kez, çizimden önce. `x,z` ayrıntının izleyeceği yer. */
  flush(renderer: THREE.WebGLRenderer, x: number, z: number): void {
    const a = this.near.area;
    if (Math.max(Math.abs(x - a.x), Math.abs(z - a.y)) > DETAIL_SLACK) {
      // Piksel boyuna oturtulmazsa her kaymada iz kenarları titreşir.
      const texel = DETAIL_SIZE / DETAIL_PIXELS;
      a.x = Math.round(x / texel) * texel;
      a.y = Math.round(z / texel) * texel;
      this.detail.origin.x = a.x - DETAIL_SIZE / 2;
      this.detail.origin.z = a.y - DETAIL_SIZE / 2;
      this.near.from = -1;
    }
    this.draw(renderer, this.world, WORLD_SIZE);
    this.draw(renderer, this.near, DETAIL_SIZE);
  }

  dispose(): void {
    this.world.rt.dispose(); this.near.rt.dispose(); this.geometry.dispose(); this.material.dispose();
  }

  private redraw(): void { this.world.from = this.near.from = -1; }

  private draw(renderer: THREE.WebGLRenderer, t: Target, size: number): void {
    const list = this.log.list;
    if (t.from === list.length) return;
    const fresh = t.from < 0;
    const kept = renderer.getRenderTarget(), autoClear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.keptClear);
    renderer.setRenderTarget(t.rt);
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = false;
    if (fresh) { renderer.setClearColor(0, 0); renderer.clear(); }
    (this.material.uniforms.area!.value as THREE.Vector4).copy(t.area);
    let count = 0;
    const submit = (): void => {
      this.geometry.instanceCount = count;
      for (const attr of [this.place, this.channel, this.traits]) attr.needsUpdate = true;
      if (count) renderer.render(this.scene, this.camera);
      count = 0;
    };
    for (let i = Math.max(0, t.from); i < list.length; i++) {
      const m = list[i]!;
      if (Math.max(Math.abs(m.x - t.area.x), Math.abs(m.z - t.area.y)) > size / 2 + m.radius) continue;
      this.place.setXYZW(count, m.x, m.z, m.radius, m.angle ?? 0);
      this.channel.setXYZW(count, 0, 0, 0, 0);
      this.channel.setComponent(count, MARK_CHANNEL[m.kind], m.strength);
      this.traits.setXY(count, m.seed % 1000, m.kind === 'cut' ? 1 : m.kind === 'frost' ? 2 : 0);
      if (++count === BATCH) submit();
    }
    submit();
    t.from = list.length;
    renderer.setRenderTarget(kept);
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.setClearColor(this.keptClear, alpha);
  }
}

const makeTarget = (pixels: number, size: number): Target => {
  const rt = new THREE.WebGLRenderTarget(pixels, pixels, {
    depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter,
  });
  return { rt, area: new THREE.Vector4(0, 0, 2 / size, 0), from: -1 };
};
