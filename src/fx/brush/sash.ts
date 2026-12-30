/** Kaligrafi kuşağı: ak çekirdek, renkli gövde, kopuk mürekkep kenar. Eğri boyunca akar; arka yarısı ayrı çizilir ki sarmalın içi derin dursun. */
import * as THREE from 'three';
import { Lanes, Lifespan, stripGeometry, template, type Air, type Part } from '../lanes';
import { SASH_FRAG, SASH_LANES, SASH_VERT } from './sash-glsl';

export interface SashSpec {
  /** Yayın merkezi; eğride (`curve`) ilk nokta */ center: THREE.Vector3;
  /** Yayın düzlemi. sweep 0 ise düz çizgi: x yönünde r0, y yönünde r1 kamburu */ x: THREE.Vector3; y: THREE.Vector3;
  r0: number; r1: number; from: number; sweep: number; rise: number;
  /** r0'dan r1'e geçişin üssü */ open: number;
  width: number; delay: number; draw: number; hold: number; fade: number; spin: number;
  /** -1 dönel yüzeye yapışık, 0 kameraya dönük, 1 düzlemine yatık */ face: number;
  /** 0 gövde rengi, 1 vurgu rengi */ tone: number;
  /** Çekirdeğin ışığı */ heat: number;
  /** 0 yaş ve örtücü, 1 kuru fırça */ dry: number;
  /** Titreme ve uçta kalkma, m */ wobble: number; curl: number;
  /** Altında silindiği yükseklik */ floor: number;
  /** 1 ise uç ve kuyruk eş hızla akar */ flow: number;
  /** Arka yarısı ortadaki gövdenin ardında çizilsin */ wrap: boolean;
  seed: number;
}
export const sashSpec = (o: Partial<SashSpec>): SashSpec => template({
  center: new THREE.Vector3(), x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 0, -1), r0: 1, r1: 1, from: 0, sweep: 0, rise: 0, open: 1, width: 0.5, delay: 0, draw: 0.2, hold: 0, fade: 0.3, spin: 0,
  face: 0, tone: 0, heat: 0.6, dry: 0.35, wobble: 0, curl: 0, floor: -1e4, flow: 0, wrap: false, seed: 0, ...o,
});

export interface SashLook { core: THREE.Color; body: THREE.Color; shade: THREE.Color; accent: THREE.Color; ink: THREE.Color; /** Karanlıkta kendi ışığı */ light: number }
const tone = (c: string, k = 1): THREE.Color => new THREE.Color(c).multiplyScalar(k);
export const JADE: SashLook = { core: tone('#ffefc8', 1.05), body: tone('#8fc0a0'), shade: tone('#3f7f68'), accent: tone('#f0a63c', 1.05), ink: tone('#2f5748'), light: 0.8 };
export const LEAF: SashLook = { core: tone('#fbffe6', 1.18), body: tone('#8fe03a', 1.1), shade: tone('#3f9c2c'), accent: tone('#d8f27a', 1.05), ink: tone('#1f5230'), light: 0.85 };
export const AMBER: SashLook = { core: tone('#ffe9b0', 1.25), body: tone('#ffb53c', 1.1), shade: tone('#b56a1e'), accent: tone('#ff9a2a', 1.15), ink: tone('#3a2216'), light: 0.9 };
export const VIOLET: SashLook = { core: tone('#fff4ff', 1.6), body: tone('#a274ff', 1.1), shade: tone('#3b2080'), accent: tone('#ffc25a', 1.3), ink: tone('#150b2c'), light: 0.9 };
export const GOLD: SashLook = { core: tone('#ffe08c', 1.25), body: tone('#f0a02a'), shade: tone('#b0580e'), accent: tone('#ffca62', 1.15), ink: tone('#3a1c0a'), light: 1 };
export const AIR: SashLook = { core: tone('#fffdf4', 1.1), body: tone('#e9e6e0'), shade: tone('#a3aec6'), accent: tone('#ffeec4', 1.05), ink: tone('#7d809c'), light: 0.95 };
export const INK: SashLook = { core: tone('#6b3f1c'), body: tone('#2b1a17'), shade: tone('#130b10'), accent: tone('#8a4c18'), ink: tone('#0c0709'), light: 0.6 };

const BEZIER = 1;
const BACK_ORDER = 13;
const FRONT_ORDER = 17;
const enum L { origin, b, c, d, time, look, paint, place }

export class Sashes implements Part {
  readonly object = new THREE.Group();
  readonly shift = new THREE.Vector3();
  /** Sarmalın gövdesini büken salınım, bütünün örtüsü */
  sway = 0; fade = 1;
  private time = 0;
  private readonly lanes: Lanes;
  private readonly back = new Lifespan();
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly materials: THREE.ShaderMaterial[] = [];

  constructor(look: SashLook, capacity: number, segments = 48) {
    this.lanes = new Lanes(stripGeometry(segments), SASH_LANES, capacity); const u = (value: unknown): THREE.IUniform => ({ value });
    this.uniforms = { uTime: u(0), uHeight: u(720), uSway: u(0), uFade: u(1), uShift: u(this.shift), uLight: u(look.light), uCore: u(look.core), uBody: u(look.body), uShade: u(look.shade), uAccent: u(look.accent), uInk: u(look.ink), uSun: u(new THREE.Color()), uSky: u(new THREE.Color()), uSunDir: u(new THREE.Vector3(0, 1, 0)) };
    for (const [side, order] of [[-1, BACK_ORDER], [1, FRONT_ORDER]] as const) {
      const material = new THREE.ShaderMaterial({ vertexShader: SASH_VERT, fragmentShader: SASH_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.uniforms, uSide: { value: side } } });
      const mesh = new THREE.Mesh(this.lanes.geometry, material); mesh.frustumCulled = false; mesh.renderOrder = order; this.materials.push(material); this.object.add(mesh);
      mesh.onBeforeRender = (r) => { this.uniforms.uHeight!.value = r.getRenderTarget()?.height ?? r.domElement.height; };
    }
  }

  add(s: SashSpec): void {
    const l = this.lanes, i = l.next();
    l.put(L.b, i, s.x.x, s.x.y, s.x.z, s.r0); l.put(L.c, i, s.y.x, s.y.y, s.y.z, s.r1); l.put(L.d, i, s.from, s.sweep, s.rise, 0); this.rest(i, s);
  }
  /** Dört denetim noktalı eğri; `center`, `x`, `y` kullanılmaz. */
  curve(s: SashSpec, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3): void {
    const l = this.lanes, i = l.next(); s.center.copy(a);
    l.put(L.b, i, b.x, b.y, b.z, 0); l.put(L.c, i, c.x, c.y, c.z, 0); l.put(L.d, i, d.x, d.y, d.z, BEZIER); this.rest(i, s);
  }
  private rest(i: number, s: SashSpec): void {
    const birth = this.time + s.delay, life = s.draw + s.hold + s.fade;
    this.lanes.span.add(birth, life);
    if (s.wrap) this.back.add(birth, life);
    const l = this.lanes; l.put(L.origin, i, s.center.x, s.center.y, s.center.z, this.time + s.delay); l.put(L.time, i, s.width, s.draw, s.hold, s.fade);
    l.put(L.look, i, s.spin, s.face, s.tone, s.seed); l.put(L.paint, i, s.heat, s.dry, s.wobble, s.curl); l.put(L.place, i, s.floor, s.flow, s.open, s.wrap ? 1 : 0);
  }

  light(a: Air): void { const u = this.uniforms; u.uSun!.value.copy(a.sun); u.uSky!.value.copy(a.sky); u.uSunDir!.value.copy(a.sunDir); }
  update(dt: number): void {
    this.time += dt;
    this.object.visible = this.fade !== 0 && this.lanes.span.active(this.time);
    this.object.children[0]!.visible = this.back.active(this.time);
    const u = this.uniforms; u.uTime!.value = this.time; u.uSway!.value = this.sway; u.uFade!.value = this.fade; this.lanes.flush();
  }
  clear(): void { this.time = this.sway = 0; this.fade = 1; this.shift.set(0, 0, 0); this.object.position.set(0, 0, 0); this.object.quaternion.identity(); this.object.scale.setScalar(1); this.lanes.clear(); this.back.clear(); }
  dispose(): void { this.object.removeFromParent(); this.lanes.geometry.dispose(); for (const m of this.materials) m.dispose(); }
}
