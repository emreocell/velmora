/** Bütün modüllerin ortak dili. Yalnız orkestratör değiştirir. Birim metre/saniye, y yukarı. */
import type { Camera, Color, Object3D, Scene, Texture, Vector3, WebGLRenderer } from 'three';

export type Quality = 'low' | 'mid' | 'high' | 'ultra';
export type Lang = 'tr' | 'en';
export type Weapon = 'sword' | 'staff' | 'bow';
export type Element = 'fire' | 'frost' | 'wind' | 'storm';
export type RegionId = 'observatory' | 'goldenfield' | 'mirrorcove' | 'windteeth' | 'rootlibrary' | 'froststrait' | 'ashcrown';
export type Localized = Record<Lang, string>;

export interface Rng {
  /** [0,1) */
  next(): number;
  range(min: number, max: number): number;
  /** Aynı ada her zaman aynı alt üreteci verir. */
  fork(label: string): Rng;
}

export interface System {
  readonly id: string;
  init?(ctx: GameContext): void | Promise<void>;
  update?(dt: number, time: number): void;
  /** Kalite değişince. */
  setQuality?(q: Quality): void;
  dispose?(): void;
}

export interface Terrain {
  heightAt(x: number, z: number): number;
  normalAt(x: number, z: number, out: Vector3): Vector3;
  /** Suyun yüzeyi; su yoksa -Infinity. */
  waterAt(x: number, z: number): number;
  regionAt(x: number, z: number): RegionId | null;
  /** Araziye ışın; çarpmazsa null. */
  raycast(origin: Vector3, dir: Vector3, maxDist: number, out: Vector3): Vector3 | null;
}

export type MarkKind = 'scorch' | 'glass' | 'frost' | 'cut' | 'wet' | 'crater';
export interface MarkInput {
  kind: MarkKind; x: number; z: number; radius: number;
  /** 0..1 */ strength: number; seed: number;
  /** Radyan; kesik gibi yönlü izler için. */ angle?: number;
}
/** Dünyada kalan izler. Arazi, bitki ve su bunu okur; kayda yazılır. */
export interface Marks {
  add(m: MarkInput): void;
  /** RGBA = yanık/cam, buz, kesik, ıslak. `worldToUv`: uv = (xz - origin) / size */
  readonly texture: Texture;
  readonly origin: { x: number; z: number };
  readonly size: number;
  sample(x: number, z: number, kind: MarkKind): number;
  serialize(): string;
  restore(data: string): void;
}

/** Büyülerin gökyüzünden ve ışıktan istediği değişim. Sıfır = etkisiz. `render/` ve `world/` yumuşatarak uygular. */
export interface Atmosphere {
  /** 0..1 yerel karartma */ darken: number;
  tint: Color;
  /** Dünya merkezli bulut toplanması. */ gather: { x: number; z: number; amount: number };
  /** Anlık çakma 0..1; her karede söner. */ flash: number;
  /** Rüzgâr: yön (xz) ve şiddet 0..3 */ wind: { x: number; z: number; strength: number };
  /** Noktasal itme: otu, suyu, kumaşı etkiler. amount eksi ise içeri çeker. */
  impulse(x: number, z: number, radius: number, amount: number, seconds: number): void;
  rain: number;
  /** 0..24 */ hour: number;
}

export interface CameraFx {
  shake(amount: number, seconds: number): void;
  /** Dünya zamanı çarpanı; süre gerçek saniye. */ slowmo(scale: number, seconds: number): void;
  punch(fovDelta: number, seconds: number): void;
  /** 0..1 renksizlik */ desaturate(amount: number, seconds: number): void;
}

export interface Damage {
  amount: number; element: Element | null; weapon: Weapon | null;
  /** 0..1 sersemletme */ stagger: number;
  source: 'player' | 'enemy' | 'world'; point: Vector3; dir: Vector3;
}
export interface Combatant {
  readonly id: string; readonly team: 'player' | 'enemy' | 'neutral';
  /** Tür adı (ör. 'ink-hound'); görev sayaçları buna bakar. */ readonly kind?: string;
  readonly position: Vector3; readonly radius: number; readonly height: number;
  hp: number; readonly maxHp: number; readonly alive: boolean;
  hit(d: Damage): void;
}
export interface Combat {
  register(c: Combatant): () => void;
  query(center: Vector3, radius: number, team: Combatant['team'], out: Combatant[]): Combatant[];
  /** Küre içindeki herkese; kenara doğru azalır. */ blast(center: Vector3, radius: number, d: Omit<Damage, 'point' | 'dir'>): void;
}

export interface SpellCast { origin: Vector3; target: Vector3; dir: Vector3; seed: number; power: number }
export interface SpellInstance { update(dt: number): void; readonly done: boolean; cancel(): void; dispose(): void }
export interface SpellDef {
  readonly id: string; readonly weapon: Weapon; readonly element: Element | null;
  readonly name: Localized; readonly mana: number; readonly cooldown: number;
  /** Etkinin indiği an, saniye. */ readonly impactAt: number; readonly duration: number;
  cast(ctx: GameContext, c: SpellCast): SpellInstance;
}

export interface AudioBus {
  play(id: string, o?: { at?: Vector3; gain?: number; rate?: number; delay?: number }): void;
  /** Bütün dünyayı kısar; süre sonunda geri gelir. */ duck(level: number, seconds: number): void;
  /** Seslendirilmiş repliği söyler, sonrakileri hazırlar; boş liste susturur. */ say?(lines: readonly { who: string; text: string }[]): void;
  readonly speaking?: boolean;
}

export interface GameEvents {
  'spell:cast': { id: string; cast: SpellCast };
  'spell:impact': { id: string; point: Vector3 };
  'reaction': { a: Element; b: Element; point: Vector3 };
  'combat:hit': { target: Combatant; damage: Damage };
  'combat:death': { target: Combatant };
  'region:enter': { region: RegionId };
  'story:flag': { flag: string };
  'story:talk': { npc: string };
  'story:collect': { item: string };
  /** Biten görev adımı, `görev.sıra`. */ 'story:step': { step: string };
  /** Koruyucuyla dövüş başlar; `end` hem yenince hem bırakınca gelir. */ 'guardian:start': { kind: string };
  'guardian:end': { kind: string; won: boolean };
  'player:land': { point: Vector3; speed: number };
  'player:fly': { on: boolean };
  /** Yere ya da suya yakın uçuş; her karede değil, 0,1 sn'de bir. */ 'player:skim': { point: Vector3; speed: number; water: boolean };
}
export interface EventBus {
  on<K extends keyof GameEvents>(k: K, f: (e: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]): void;
}

/** Dikey silindir ya da y ekseninde dönük kutu; üstünde yürünür. */
export interface Solid {
  x: number; z: number; /** Dünya y'si. */ bottom: number; top: number;
  /** Silindir. */ radius?: number;
  /** Kutu: yarı ölçüler ve dönüş. */ halfX?: number; halfZ?: number; yaw?: number;
}
/** Arazi dışındaki sabit katılar: ev, duvar, ağaç, köprü. */
export interface SolidField {
  add(s: Solid): void; /** `add` ile verilen nesne. */ remove(s: Solid): void;
  /** `y` yüksekliğindeki birinin altında kalan en yüksek üst yüzey; yoksa -Infinity. */ topAt(x: number, z: number, y: number): number;
  pushOut(pos: Vector3, vel: Vector3, radius: number, height: number): boolean;
  raycast(origin: Vector3, dir: Vector3, maxDist: number, radius: number): number;
}

export interface GameContext {
  readonly scene: Scene; readonly camera: Camera; readonly renderer: WebGLRenderer;
  readonly quality: Quality; readonly lang: Lang; readonly rng: Rng; readonly events: EventBus;
  readonly terrain: Terrain; readonly marks: Marks; readonly atmosphere: Atmosphere;
  readonly cameraFx: CameraFx; readonly combat: Combat; readonly audio: AudioBus; readonly solids: SolidField;
  loadModel(url: string): Promise<Object3D>;
  loadTexture(url: string, o?: { srgb?: boolean; repeat?: boolean }): Promise<Texture>;
}

/** labs/<ad>.ts varsayılan olarak bunu dışa verir. */
export interface Lab {
  /** seek() ile gezilecek toplam süre. */ readonly duration: number;
  start(host: { ctx: GameContext; setView(pos: [number, number, number], look: [number, number, number], fov?: number): void; query: URLSearchParams }): Promise<{ update(dt: number, time: number): void; reset?(): void }>;
}
