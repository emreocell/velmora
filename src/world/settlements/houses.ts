/** Elde kurulmuş yapılar: her model bir kez iner, bütün kopyaları örneklenir. Kopya yaklaşınca ayrıntılı modeline karışarak geçer;
 *  gölgeyi hep sade model düşürür; kanat rüzgârla döner, tabela ve çan sallanır, asılı bez ve ip uçuşur. */
import { BufferAttribute, BufferGeometry, type Camera, Color, DynamicDrawUsage, Euler, Frustum, InstancedBufferAttribute, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial, type MeshLambertMaterial, type MeshStandardMaterial, type Object3D, Sphere, type Texture, TextureSource, Vector2, Vector3 } from 'three';
import type { GameContext, Quality } from '../../contracts';
import { hasLampMask, toPaint } from '../../render/paintMaterial';
import { PANES } from './details';
import { clampColor } from './kit';
import { isCrafted, NEAR_FILE, partInfo, partUrl } from './parts';
import { unroll } from './sight';
import type { Placed } from './types';

/** Bundan yakındaki yapı ayrıntılıdır; bırakma payı geçişin gidip gelmesini önler. */
const NEAR: Record<Quality, number> = { low: 11, mid: 20, high: 32, ultra: 120 }, LEAVE = 3;
/** İki model bu sürede birbirine karışır, saniye. */
const BLEND = 0.45;
/** Ayrıntılı ağ bu kadar erken istenir, m; köşeleri böyle öbek öbek açılır ki kare takılmasın. */
const HEAD_START = 40, BITE = 6000;
/** Dokunun kenarı; altındaki kalitelerde küçültülür. */
const TEXTURE: Record<Quality, number> = { low: 1024, mid: 1024, high: 2048, ultra: 4096 };
/** Yapılar önce çizilir: arkalarında kalan zemin ve bitki boyanmaz. */
const FIRST = -2;
const LOOK = { brush: 0.35, rim: 0.3 } as const;
/** Kanadın esintisizken ve rüzgârla artan hızı, rad/sn; tabelanın ve çanın genliği ile hızı. */
const SAIL = { idle: 0.3, wind: 0.42, most: 1.5 }, SIGN = { swing: 0.13, rate: 2 }, BELL = { swing: 0.05, wind: 0.035, rate: 1.35 };
/** `_salin` 1 iken asılı boy, m; daha sert rüzgâr bezi daha çok savurmaz. */
const HANG = 3, MOST_WIND = 1.8;
const WHITE = new Color(1, 1, 1), UNTOUCHED = new Color(0, 0, 0);

type Motion = 'still' | 'sail' | 'sign' | 'bell';
interface Layer { mesh: InstancedMesh; pivot: Vector3; motion: Motion; look: InstancedBufferAttribute; bloom: InstancedBufferAttribute; shutter: InstancedBufferAttribute }
interface Model { homes: Home[]; near: Layer[]; far: Layer[]; shade: Layer[]; paint: MeshLambertMaterial; dark: MeshBasicMaterial; full: Texture; /** Ayrıntılı ağın inişi. */ detail: Promise<void> | null }
interface Home { placed: Placed; site: number; bounds: Sphere; roof: Color; bloom: Color; shutter: Color; phase: number; /** 0 sade, 1 ayrıntılı. */ detail: number }
/** Yerin o karedeki hâli. */
export interface SiteState { shown: boolean; /** Yapılar kendi gölgesini düşürür; yoksa siluet verir. */ casts: boolean }

const view = new Matrix4(), frustum = new Frustum(), matrix = new Matrix4(), turn = new Matrix4(), angles = new Euler();

/** Çatı, çiçek ve panjur payı ile iki modelin birbirine karışması. */
const VERTEX = /* glsl */`
attribute vec4 aLook; attribute vec3 aBloom; attribute vec3 aShutter; attribute vec4 aPane; attribute float _salin; uniform vec2 uSway; varying vec3 vShutter; varying vec3 vRoofTone; varying vec3 vBloom; varying float vSeen; flat varying vec4 vPane; flat varying float vHomely; varying vec3 vHome;
`;
const ROOF = /* glsl */`
  float hang = _salin * ${HANG.toFixed(1)}, gust = uSway.x + dot(instanceMatrix[3].xz, vec2(.31, .17));
  transformed.xz += hang * uSway.y * vec2(.1 + .13 * sin(gust * 1.9 - hang * 1.7 + position.x), .09 * sin(gust * 1.4 - hang * 1.3 + position.z * 1.7)); vShutter = aShutter;
  vRoofTone = mix(vec3(1.), aLook.rgb, smoothstep(.1, .35, normal.y) * smoothstep(1.7, 2.2, position.y)); vBloom = aBloom; vSeen = aLook.a;
  vPane = aPane; vHome = position; vHomely = step(.22, fract(sin(dot(instanceMatrix[3].xz + aPane.xy * 7., vec2(12.99, 78.23))) * 43758.5));`;
const FRAGMENT = 'varying vec3 vShutter; varying vec3 vRoofTone; varying vec3 vBloom; varying float vSeen; flat varying vec4 vPane; flat varying float vHomely; varying vec3 vHome; uniform float uNight;\n';
/** Cam boyada koyu ve mavidir; gece içeriden sıcak ışık vurur. */
const PANE = /* glsl */`
  float glass = smoothstep(0., .012, pane.b - pane.r * .75) * (1. - smoothstep(.12, .3, pane.g));
  painted += uNight * vHomely * glass * (1. - smoothstep(vPane.w * .92, vPane.w * 1.12, distance(vHome, vPane.xyz))) * vec3(1.15, .5, .12) * (.75 + .5 * smoothstep(.02, .1, pane.b) + stroke.y);
  vec3 outgoingLight = painted`;
const TONE = /* glsl */`
  vec3 pane = diffuseColor.rgb;
  float grain = hash12(gl_FragCoord.xy);
  if (vSeen > 0. ? grain >= vSeen : grain < -vSeen) discard;
  // Maskeler boyanın kendi rengine bakar: köşe gölgesinin moru sıvayı çiçek sandırır.
  vec3 raw = diffuseColor.rgb;
  #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
  raw /= max(vColor.rgb, vec3(.05));
  #endif
  float leaf = smoothstep(.03, .09, raw.b - raw.r) * smoothstep(.02, .07, raw.g - raw.r) * step(.001, vShutter.r + vShutter.g + vShutter.b);
  float petal = (1. - leaf) * smoothstep(.03, .12, raw.b - raw.g) * smoothstep(.12, .24, 1. - raw.g / max(raw.b, .001)) * step(.001, vBloom.r + vBloom.g + vBloom.b);
  diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.g, diffuseColor.b) * vShutter, leaf * .9);
  diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.r, diffuseColor.b) * vBloom, petal * .85) * vRoofTone;`;

function housePaint(source: MeshStandardMaterial, lampMask: boolean, night: { value: number }, sway: { value: Vector2 }): MeshLambertMaterial {
  const m = clampColor(toPaint(source, { ...LOOK, lampMask })), own = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    own(shader, renderer); shader.uniforms.uNight = night; shader.uniforms.uSway = sway;
    shader.vertexShader = VERTEX + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>${ROOF}`);
    shader.fragmentShader = FRAGMENT + shader.fragmentShader.replace('#include <alphatest_fragment>', `${TONE}\n#include <alphatest_fragment>`).replace('vec3 outgoingLight = painted', PANE);
  };
  m.customProgramCacheKey = () => 'yerlesim-ev';
  return m;
}

/** Sıkıştırılmış köşeler yapının kendi ölçüsüne açılır: bütün kopyalar ve kademeler aynı eksende durur. */
async function unpacked(node: Mesh, pivot: Vector3, panes: readonly (readonly [number, number, number, number])[]): Promise<BufferGeometry> {
  const from = node.geometry as BufferGeometry, p = from.getAttribute('position'), c = from.getAttribute('color'), g = new BufferGeometry(), at = new Float32Array(p.count * 3), tone = new Uint8Array(p.count * 3), pane = new Float32Array(p.count * 4), v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    if (i % BITE === 0) await breath();
    v.fromBufferAttribute(p, i).applyMatrix4(node.matrixWorld).sub(pivot).toArray(at, i * 3);
    let best = Infinity;
    for (const w of panes) { const d = Math.hypot(v.x - w[0], v.y - w[1], v.z - w[2]) / w[3]; if (d < best) { best = d; pane.set(w, i * 4); } }
    tone.set([c.getX(i) * 255, c.getY(i) * 255, c.getZ(i) * 255], i * 3);
  }
  for (const name of Object.keys(from.attributes)) g.setAttribute(name, from.getAttribute(name));
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('color', new BufferAttribute(tone, 3, true)); g.setAttribute('aPane', new BufferAttribute(pane, 4)); g.setIndex(from.index);
  return g;
}

const breath = (): Promise<void> => new Promise((next) => { setTimeout(next); });
const meshesOf = (root: Object3D): Mesh[] => { const out: Mesh[] = []; root.updateMatrixWorld(true); root.traverse((o) => { if (o instanceof Mesh) out.push(o); }); return out; };

const bitmap = (map: Texture): ImageBitmap => map.image as ImageBitmap;
async function shrink(map: Texture, size: number): Promise<Texture> {
  const image = bitmap(map); if (image.width <= size) return map;
  const small = map.clone(); small.source = new TextureSource(await createImageBitmap(image, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); small.needsUpdate = true;
  return small;
}

export class Houses {
  private readonly models = new Map<string, Model>();
  private readonly meshes = new Map<string, Float32Array>();
  private readonly homes = new Map<string, Home[]>();
  private readonly loading = new Map<string, Promise<void>>();
  /** 0..1 gece. */ private readonly night = { value: 0 };
  /** Geçen süre ve rüzgârın gücü. */ private readonly sway = { value: new Vector2() };
  /** Kanadın birikmiş açısı. */ private sail = 0;
  /** Çanın salınım genliği. */ private toll = 0;
  private gone = false;

  constructor(private readonly ctx: GameContext, sites: readonly { placed: readonly Placed[] }[]) {
    sites.forEach(({ placed }, site) => {
      for (const p of placed) {
        if (!isCrafted(p.part)) continue;
        const { min, max } = partInfo(p.part), low = new Vector3(...min), high = new Vector3(...max), centre = low.clone().add(high).multiplyScalar(0.5);
        const home: Home = { placed: p, site, bounds: new Sphere(centre.applyMatrix4(p.matrix), (low.distanceTo(high) / 2) * Math.max(...p.scale)), roof: p.tones ? new Color(p.tones[0]) : WHITE, bloom: p.tones?.[1] ? new Color(p.tones[1]) : UNTOUCHED, shutter: p.tones?.[2] ? new Color(p.tones[2]) : UNTOUCHED, phase: p.x * 1.3 + p.z * 0.7, detail: 0 };
        const list = this.homes.get(p.part); if (list) list.push(home); else this.homes.set(p.part, [home]);
      }
    });
  }

  load(part: string): Promise<void> {
    let work = this.loading.get(part); if (!work) this.loading.set(part, work = this.fetch(part));
    return work;
  }

  /** Sade modelin görünen üçgenleri, köşe köşe; yapı inmediyse null. */
  mesh(part: string): Float32Array | null {
    const model = this.models.get(part); let mesh = this.meshes.get(part);
    if (model && !mesh) { const out: number[] = []; for (const { mesh: m, pivot } of model.far) unroll(m.geometry as BufferGeometry, pivot, out); this.meshes.set(part, mesh = new Float32Array(out)); }
    return mesh ?? null;
  }

  /** İnmiş yapıların kalan ayrıntılarını sırayla indirir. */
  samples(): Mesh[] {
    return Array.from(this.models.values(), (m) => m.far[0]!.mesh);
  }

  async details(): Promise<void> { for (const [part, model] of this.models) await this.refine(part, model); }

  private async fetch(part: string): Promise<void> {
    const { renderer, quality, loadModel } = this.ctx, nodes = meshesOf(await loadModel(partUrl(part)));
    const source = nodes[0]!.material as MeshStandardMaterial, full = source.map!, map = await shrink(full, TEXTURE[quality]);
    renderer.initTexture(map);
    const paint = housePaint(source, hasLampMask(nodes[0]!.geometry as BufferGeometry), this.night, this.sway), dark = new MeshBasicMaterial({ map, alphaTest: source.alphaTest, side: source.side, colorWrite: false, depthWrite: false });
    paint.map = map;
    const model: Model = { homes: this.homes.get(part) ?? [], near: [], far: [], shade: [], paint, dark, full, detail: null };
    for (const node of nodes) {
      const plain = await this.layer(part, node, model, paint, false);
      model.far.push(plain); model.shade.push(this.instanced(part, new BufferGeometry().copy(plain.mesh.geometry as BufferGeometry), dark, model, plain, true));
    }
    if (this.gone) { this.dropModel(model); return; }
    this.models.set(part, model);
    if (quality !== this.ctx.quality) await this.resize(model, this.ctx.quality);
  }

  async setQuality(q: Quality): Promise<void> {
    for (const model of this.models.values()) {
      if (this.gone || this.ctx.quality !== q) return;
      await new Promise(requestAnimationFrame);
      if (this.gone || this.ctx.quality !== q) return;
      await this.resize(model, q);
    }
  }

  private async resize(model: Model, q: Quality): Promise<void> {
    const { full, paint, dark } = model, old = paint.map!;
    if (bitmap(old).width === Math.min(bitmap(full).width, TEXTURE[q])) return;
    const map = await shrink(full, TEXTURE[q]);
    if (this.gone || this.ctx.quality !== q || paint.map !== old) {
      if (map !== full) { map.dispose(); bitmap(map).close(); }
      return;
    }
    this.ctx.renderer.initTexture(map);
    paint.map = dark.map = map;
    old.dispose();
    if (old !== full) bitmap(old).close();
  }

  private refine(part: string, model: Model): Promise<void> {
    return (model.detail ??= (async () => {
      const layers: Layer[] = [];
      for (const node of meshesOf(await this.ctx.loadModel(partUrl(part + NEAR_FILE)))) layers.push(await this.layer(part, node, model, model.paint, true));
      if (this.gone) layers.forEach(drop); else model.near = layers;
    })());
  }

  private async layer(part: string, node: Mesh, model: Model, material: Material, fine: boolean): Promise<Layer> {
    const holder = /^(kanat|tabela|can)/.test(node.name) ? node.parent! : null, pivot = holder ? new Vector3().setFromMatrixPosition(holder.matrixWorld) : new Vector3(), motion: Motion = !holder ? 'still' : node.name.startsWith('kanat') ? 'sail' : node.name.startsWith('can') ? 'bell' : 'sign';
    const made = this.instanced(part, await unpacked(node, pivot, PANES[part] ?? []), material, model, { pivot, motion }, false);
    made.mesh.renderOrder = fine ? FIRST : FIRST + 1;
    return made;
  }

  private instanced(part: string, g: BufferGeometry, material: Material, { homes }: Model, { pivot, motion }: Pick<Layer, 'pivot' | 'motion'>, cast: boolean): Layer {
    const look = new InstancedBufferAttribute(new Float32Array(homes.length * 4), 4).setUsage(DynamicDrawUsage), bloom = new InstancedBufferAttribute(new Float32Array(homes.length * 3), 3).setUsage(DynamicDrawUsage), shutter = new InstancedBufferAttribute(new Float32Array(homes.length * 3), 3).setUsage(DynamicDrawUsage);
    g.setAttribute('aLook', look); g.setAttribute('aBloom', bloom); g.setAttribute('aShutter', shutter);
    const mesh = new InstancedMesh(g, material, homes.length); mesh.name = part; mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.castShadow = cast; mesh.receiveShadow = !cast; mesh.matrixAutoUpdate = false; mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.ctx.scene.add(mesh);
    return { mesh, pivot, motion, look, bloom, shutter };
  }

  /** `refine`: açılış bitti, yaklaşılan yapının ayrıntısı istenebilir. */
  update(dt: number, time: number, camera: Camera, wind: number, night: number, quality: Quality, states: readonly SiteState[], jump: boolean, refine: boolean): void {
    this.night.value = night; this.sway.value.set(time, Math.min(MOST_WIND, wind)); this.toll = BELL.swing + BELL.wind * Math.min(MOST_WIND, wind);
    this.sail -= dt * Math.min(SAIL.most, SAIL.idle + wind * SAIL.wind);
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const near = NEAR[quality], step = jump ? 1 : dt / BLEND;
    for (const [part, model] of this.models) {
      const { homes } = model, sharp = model.near.length > 0; let fine = 0, plain = 0, shade = 0;
      for (const home of homes) {
        const state = states[home.site]!; if (!state.shown) { home.detail = 0; continue; }
        const away = home.bounds.distanceToPoint(camera.position), wanted = sharp && away < near + (home.detail > 0 ? LEAVE : 0);
        if (refine && !model.detail && away < near + HEAD_START) void this.refine(part, model);
        home.detail = Math.min(1, Math.max(0, home.detail + (wanted ? step : -step)));
        if (frustum.intersectsSphere(home.bounds)) {
          if (home.detail > 0) this.put(model.near, fine++, home, home.detail, time);
          if (home.detail < 1) this.put(model.far, plain++, home, -home.detail, time);
        }
        if (state.casts) this.put(model.shade, shade++, home, 1, time);
      }
      close(model.near, fine); close(model.far, plain); close(model.shade, shade);
    }
  }

  private put(layers: readonly Layer[], i: number, { placed, roof, bloom, shutter, phase }: Home, seen: number, time: number): void {
    for (const l of layers) {
      matrix.copy(placed.matrix);
      if (l.motion !== 'still') matrix.multiply((l.motion === 'sail' ? turn.makeRotationZ(this.sail + phase) : turn.makeRotationFromEuler(angles.set(l.motion === 'bell' ? this.toll * Math.sin(time * BELL.rate + phase) : SIGN.swing * Math.sin(time * SIGN.rate + phase), 0, 0))).setPosition(l.pivot));
      l.mesh.setMatrixAt(i, matrix); l.look.setXYZW(i, roof.r, roof.g, roof.b, seen); l.bloom.setXYZ(i, bloom.r, bloom.g, bloom.b); l.shutter.setXYZ(i, shutter.r, shutter.g, shutter.b);
    }
  }

  private dropModel(m: Model): void {
    [...m.near, ...m.far, ...m.shade].forEach(drop);
    m.paint.dispose(); m.dark.dispose();
    const map = m.paint.map!;
    map.dispose();
    if (map !== m.full) bitmap(map).close();
  }

  dispose(): void {
    this.gone = true;
    for (const m of this.models.values()) this.dropModel(m);
  }
}

function drop({ mesh }: Layer): void { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.dispose(); }
function close(layers: readonly Layer[], count: number): void {
  for (const { mesh, look, bloom, shutter } of layers) { mesh.count = count; mesh.visible = count > 0; if (count) mesh.instanceMatrix.needsUpdate = look.needsUpdate = bloom.needsUpdate = shutter.needsUpdate = true; }
}
