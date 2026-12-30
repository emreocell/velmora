/** Kök Kütüphane'nin son sayfası: okuma salonuna kaçar, yaklaşınca raftan rafa süzülür. Yorulunca, yetişilince ya da rüzgârla, ayazla durdurulunca alınır. */
import { Color, CustomBlending, InstancedBufferAttribute, DoubleSide, InstancedMesh, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import { carried } from '../world/layout';
import { flatDistance } from './places';
import type { Spot } from './things';

/** Konduğu yerler: açık salonun kenarında, rafların önünde. */
const PERCHES = [[-475, -636], [-466, -631], [-464, -614], [-482, -618], [-491, -629]].map(([x, z]) => carried('rootlibrary', { x: x!, z: z! }));
/** Bu yakınlıkta ürker, kondu mu bu kadar bekler (m, sn); bu kadar kaçınca yorulur. */
const SHY = 6.5, PAUSE = 0.7, TIRES = 5;
/** Kaçış yolu oyuncunun bu yakınından geçiyorsa (m) bu kadar uzak sayılır. */
const CLEAR = 4, OVERHEAD = 40;
/** Salona gelişi ve salondaki kaçışı, m/sn; yayın yüksekliği yolun payı, en çok m. */
const SPEED = { home: 42, hop: 9.5 }, ARC = { share: 0.24, most: 26 };
/** Konduğu yerden yükseklik; durdurulunca indiği, m. */
const FLOAT = 1.35, DOWN = 0.35;
/** Büyü oyuncuyla patladığı yer arasındaki çizginin bu yakınından geçerse sayfayı durdurur, m; süresi, sn. */
const CAUGHT: Readonly<Record<'frost' | 'wind', number>> = { frost: 4.5, wind: 5.5 }, HELD = 6;
/** Ardında bıraktığı kâğıt kırıntıları ve iki kırıntı arası, sn. */
const SCRAPS = 18, DROP = 0.07;
/** Sayfanın eni ve boyu, durağından yüksekliği, m. */
const SHEET = { wide: 0.86, tall: 1.18, up: 0.5 };
const GOLD = new Color('#ffcf6a'), TINT = { frost: new Color('#9fe4ff'), wind: new Color('#c8f5c0') };

interface Flat { x: number; z: number }
const segment = (p: Flat, a: Flat, b: Flat): number => {
  const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
};

export class Chase {
  /** Şimdiye dek kaçış sayısı. */ hops = 0;
  private spot: Spot | null = null; private key = '';
  private readonly from = new Vector3(); private readonly to = new Vector3(); private readonly last = new Vector3();
  private perch = 0; private before = 0;
  /** Yolun geçilen payı ve boyu; konmuşsa pay 1'dir. */ private gone = 1; private long = 1; private pace = SPEED.home;
  private rest = 0; private held = 0; private clock = 0; private due = 0; private next = 0;
  private readonly look = new InstancedBufferAttribute(new Float32Array(SCRAPS * 2), 2);
  private readonly born = new Float32Array(SCRAPS).fill(-Infinity);
  private readonly scraps: InstancedMesh<PlaneGeometry, ShaderMaterial>;
  private readonly sheet: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly at = new Matrix4();
  private readonly tint = GOLD.clone();
  private readonly stop: () => void;

  constructor(private readonly ctx: GameContext, private readonly player: { position: Vector3 }) {
    const quad = new PlaneGeometry(2, 2);
    quad.setAttribute('look', this.look);
    this.scraps = new InstancedMesh(quad, new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { time: { value: 0 }, tint: { value: this.tint } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }), SCRAPS);
    this.scraps.frustumCulled = this.scraps.visible = false; this.scraps.renderOrder = 5;
    this.sheet = new Mesh(new PlaneGeometry(SHEET.wide, SHEET.tall, 8, 10), new ShaderMaterial({ vertexShader: SHEET_VERTEX, fragmentShader: SHEET_FRAGMENT, uniforms: { time: { value: 0 }, tint: { value: this.tint }, wild: { value: 0 }, cold: { value: 0 } }, side: DoubleSide }));
    this.sheet.visible = false;
    ctx.scene.add(this.scraps, this.sheet);
    this.stop = ctx.events.on('spell:impact', ({ id, point }) => {
      const kind = id.includes('frost') ? 'frost' : id.includes('wind') ? 'wind' : null;
      if (kind && this.spot && segment(this.spot.position, player.position, point) < CAUGHT[kind]) this.hold(kind);
    });
  }
  /** Artık kaçmıyor: yorgun ya da durdurulmuş. */
  get still(): boolean { return this.gone >= 1 && (this.held > 0 || this.hops >= TIRES); }

  /** `page` kalan son sayfa; henüz ona sıra gelmediyse null. */
  update(dt: number, page: Spot | null): void {
    this.clock += dt;
    if (page?.key !== this.key) this.begin(page);
    else if (page && page !== this.spot) { page.position.copy(this.last); this.spot = page; }
    if (page) this.move(dt, page.position);
    this.draw(page?.position ?? null); this.flutter(dt, page?.position ?? null);
  }
  reset(): void { this.begin(null); this.born.fill(-Infinity); }
  dispose(): void { this.stop(); this.sheet.removeFromParent(); this.sheet.geometry.dispose(); this.sheet.material.dispose(); this.scraps.removeFromParent(); this.scraps.geometry.dispose(); this.scraps.material.dispose(); this.scraps.dispose(); }

  private begin(page: Spot | null): void {
    this.spot = page; this.key = page?.key ?? ''; this.hops = this.held = this.rest = this.perch = this.before = 0; this.gone = 1; this.tint.copy(GOLD);
    if (page) this.fly(0, page.position, SPEED.home);
  }
  private fly(perch: number, from: Vector3, pace: number): void {
    const { x, z } = PERCHES[perch]!;
    this.before = this.perch; this.perch = perch; this.pace = pace;
    this.from.copy(from); this.to.set(x, this.ctx.terrain.heightAt(x, z) + FLOAT, z);
    this.long = Math.max(1, this.from.distanceTo(this.to)); this.gone = 0; this.rest = 0;
    this.ctx.audio.play('fly_flap', { at: from, rate: 1.7, gain: 0.8 });
  }
  private hold(kind: 'frost' | 'wind'): void {
    const { spot, ctx } = this;
    this.held = HELD; this.tint.copy(TINT[kind]);
    ctx.audio.play(kind === 'frost' ? 'ice_step_crack' : 'fly_stop', { at: spot!.position, rate: 1.3 });
    // Havada yakalanan olduğu yerin altına iner.
    this.gone = 1; this.from.copy(spot!.position); this.to.copy(spot!.position).setY(ctx.terrain.heightAt(spot!.position.x, spot!.position.z) + FLOAT);
  }
  private move(dt: number, p: Vector3): void {
    if (this.gone < 1) {
      this.gone = Math.min(1, this.gone + (dt * this.pace) / this.long);
      const k = this.gone * this.gone * (3 - 2 * this.gone);
      p.lerpVectors(this.from, this.to, k); p.y += Math.sin(this.gone * Math.PI) * Math.min(ARC.most, this.long * ARC.share) + Math.sin(this.clock * 7) * 0.18;
      this.shed(p);
    } else {
      if (this.held > 0 && (this.held -= dt) <= 0) this.tint.copy(GOLD);
      const y = this.to.y - (this.held > 0 ? FLOAT - DOWN : 0) + (this.still ? 0.06 : 0.16) * Math.sin(this.clock * (this.still ? 1.6 : 3.4));
      p.set(this.to.x, p.y + (y - p.y) * Math.min(1, dt * 5), this.to.z);
      this.rest += dt;
      if (!this.still && this.rest > PAUSE && flatDistance(p, this.player.position) < SHY) { this.hops++; this.fly(this.away(), p, SPEED.hop); }
    }
    this.last.copy(p);
  }
  /** Oyuncudan uzak ve yolu tepesinden geçmeyen yer: kaçışı göz önünde olsun. Geldiğine dönmez. */
  private away(): number {
    const { position } = this.player; let best = 0, most = -Infinity;
    for (let i = 0; i < PERCHES.length; i++) {
      if (i === this.perch || i === this.before) continue;
      const score = flatDistance(PERCHES[i]!, position) - (segment(position, this.last, PERCHES[i]!) < CLEAR ? OVERHEAD : 0);
      if (score > most) { most = score; best = i; }
    }
    return best;
  }
  private shed(p: Vector3): void {
    if (this.clock < this.due) return;
    this.due = this.clock + DROP;
    this.born[this.next] = this.clock;
    this.scraps.setMatrixAt(this.next, this.at.makeTranslation(p.x, p.y, p.z)); this.scraps.instanceMatrix.needsUpdate = true;
    this.next = (this.next + 1) % SCRAPS;
  }
  /** Uçarken yola yatar ve çırpınır, konunca salınır, durdurulunca katılaşır. */
  private flutter(dt: number, p: Vector3 | null): void {
    const { sheet, clock, held } = this, { time, wild, cold } = sheet.material.uniforms, flies = this.gone < 1, ease = Math.min(1, dt * 6);
    sheet.visible = p !== null;
    if (!p) return;
    time!.value += dt * (held > 0 ? 0.15 : 1); wild!.value += ((flies ? 1 : this.still ? 0.18 : 0.42) - wild!.value) * ease; cold!.value += (+(held > 0) - cold!.value) * ease;
    sheet.position.set(p.x, p.y + SHEET.up, p.z);
    const yaw = flies ? Math.atan2(this.to.x - this.from.x, this.to.z - this.from.z) + Math.sin(clock * 5) * 0.5 : Math.atan2(this.player.position.x - p.x, this.player.position.z - p.z) + Math.sin(clock * 1.1) * 0.45;
    sheet.rotation.set((flies ? 0.85 : 0.12) + Math.sin(clock * 2.3) * 0.12, yaw, Math.sin(clock * 1.7) * (flies ? 0.6 : 0.16));
  }
  /** Uçarken arkada kalan kırıntılar; durdurulunca çevresinde dönen kırağı ya da esinti. */
  private draw(p: Vector3 | null): void {
    const { scraps, look, held, clock } = this, bound = p !== null && held > 0;
    let live = false;
    for (let i = 0; i < SCRAPS; i++) {
      if (bound) { const a = clock * 1.8 + (i / SCRAPS) * Math.PI * 2; scraps.setMatrixAt(i, this.at.makeTranslation(p.x + Math.cos(a) * 0.95, p.y + 0.5 + 0.35 * Math.sin(a * 3 + i), p.z + Math.sin(a) * 0.95)); }
      const age = bound ? 0.35 : (clock - this.born[i]!) / 1.6;
      look.setXY(i, Math.min(1, age), i * 1.7); live ||= age < 1;
    }
    scraps.visible = live;
    if (!live) return;
    look.needsUpdate = true; if (bound) scraps.instanceMatrix.needsUpdate = true;
    scraps.material.uniforms.time!.value = clock;
  }
}

const VERTEX = /* glsl */ `
attribute vec2 look; varying vec2 vUv, vLook; uniform float time;
void main() {
  vUv = position.xy; vLook = look;
  vec4 c = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float a = look.y + time * 2.2, size = 0.2 * (1.0 - look.x * 0.6); c.y -= look.x * look.x * 0.9; c.x += 0.35 * look.x * sin(look.y * 5.0);
  c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * (position.xy * size);
  gl_Position = projectionMatrix * c;
}`;
const FRAGMENT = /* glsl */ `
varying vec2 vUv, vLook; uniform vec3 tint;
void main() {
  // Yırtık kenarlı kırıntı, çevresinde ince ışık.
  float edge = max(abs(vUv.x) * 1.5, abs(vUv.y)) + 0.08 * sin(vUv.y * 17.0 + vLook.y * 3.0), scrap = smoothstep(0.56, 0.46, edge), glow = smoothstep(1.0, 0.1, length(vUv)) * 0.3, out_ = 1.0 - vLook.x;
  gl_FragColor = vec4((mix(tint, vec3(1.0, 0.95, 0.82), 0.45) * scrap * 1.1 + tint * glow) * out_, (scrap * 0.9 + glow * 0.2) * out_);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const SHEET_VERTEX = /* glsl */ `
varying vec2 vUv; varying float vBend; uniform float time, wild;
void main() {
  vUv = uv; vec3 p = position;
  // Üst kenardan tutulmuş gibi: dalga aşağı indikçe büyür, köşeler kıvrılır.
  float fall = 1.0 - uv.y, wave = sin(uv.y * 5.0 + time * 9.0 + uv.x * 2.0) * 0.16 * wild * (0.35 + fall), curl = pow(abs(uv.x - 0.5) * 2.0, 2.0) * (0.09 + 0.12 * wild);
  p.z += wave + curl + 0.05 * sin(uv.y * 3.0 + time * 2.0); vBend = cos(uv.y * 5.0 + time * 9.0 + uv.x * 2.0) * wild + (uv.x - 0.5) * 0.8;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const SHEET_FRAGMENT = /* glsl */ `
varying vec2 vUv; varying float vBend; uniform float time, cold; uniform vec3 tint;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x), f.y); }
void main() {
  vec2 q = vUv; float rag = 0.035 * noise(q * 13.0) + 0.02 * noise(q * 41.0), rim = min(min(q.x, 1.0 - q.x), min(q.y, 1.0 - q.y)) - rag;
  if (rim < 0.0) discard;
  // Boyanmış kâğıt: sıcak krem, kenarda yanık, üstünde el yazısı satırlar ve bir yıldız.
  vec3 c = mix(vec3(0.93, 0.76, 0.45), vec3(1.0, 0.94, 0.76), smoothstep(0.0, 0.16, rim)) * (0.9 + 0.16 * noise(q * vec2(5.0, 9.0)) + 0.05 * noise(q * 60.0));
  float row = q.y * 13.0, n = floor(row), hand = abs(fract(row) - 0.5 + 0.16 * (noise(vec2(q.x * 26.0, n * 7.0)) - 0.5)), end = 0.62 + 0.24 * hash(vec2(n, 2.0));
  float ink = smoothstep(0.12, 0.05, hand) * step(0.14, q.x) * step(q.x, end) * step(1.0, n) * step(n, 7.0) * smoothstep(0.3, 0.45, noise(vec2(q.x * 34.0, n)));
  vec2 s = abs(q - vec2(0.5, 0.79)) * vec2(1.0, 1.35); ink = max(ink, smoothstep(0.42, 0.36, sqrt(s.x) + sqrt(s.y)) + smoothstep(0.014, 0.006, abs(length(s) - 0.155)));
  c = mix(c, vec3(0.22, 0.15, 0.27), min(1.0, ink) * 0.9);
  c *= 0.86 + 0.2 * clamp(vBend, -1.0, 1.0);
  // Kendi ışığı kenarından taşar; tutulunca kırağı ya da esinti rengi alır.
  c = c * 0.7 + tint * (0.06 + 0.45 * smoothstep(0.1, 0.0, rim)) * (0.8 + 0.2 * sin(time * 3.0));
  c = mix(c, tint * (0.75 + 0.45 * noise(q * 9.0)), cold * (0.3 + 0.5 * smoothstep(0.3, 0.0, rim)));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
