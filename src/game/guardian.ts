import { Group, Mesh, PlaneGeometry, ShaderMaterial, Vector3, type Vector4 } from 'three';
import type { AudioBus, Combatant, Damage, GameContext, GameEvents, Solid } from '../contracts';
import type { Bond } from '../creatures/koruyucu/bond';
import type { Guardian } from '../creatures/koruyucu/encounter';
import { termsOf, type Terms } from './again';
import type { Foe } from './foe';

/** Birlikte dövüşün bağı: bu ekranın vuruşu burada işlemez, odaya gider. */
export interface Tie extends Bond { struck(d: Damage): void }

/** Koruyucunun oyundaki ölçüleri: gövde katısı ve vuruşun ulaştığı yarıçap, m. */
interface Build { who: string; trunk: number; reach: number; /** Yerdeki gölgenin yarı eni ve boyu, m. */ shade: readonly [number, number] }
const DRAGON: Build = { who: 'last_guardian', trunk: 6, reach: 9, shade: [8, 13] };
const BUILD: Record<string, Build> = {
  'stone-sentinel': { who: 'stone_sentinel', trunk: 1.9, reach: 4, shade: [5, 5] },
  'cliff-crane': { who: 'cliff_crane', trunk: 1.8, reach: 3, shade: [4, 5] },
  'frost-stag': { who: 'frost_stag', trunk: 2.2, reach: 4, shade: [3.6, 6] },
  'root-mother': { who: 'root_mother', trunk: 4.6, reach: 6, shade: [8, 8] },
  'last-guardian-storm': DRAGON,
  'last-guardian-crown': DRAGON,
};
const CROWN = 'last-guardian-crown';
/** Yeniden doğuş: gökten (artı) ya da yerin altından (eksi) kaç metreden gelir, kaç saniyede varır, hangi saniyede kükrer. */
interface Arrival { from: number; time: number; roar: number }
const LANDING: Arrival = { from: 58, time: 4.6, roar: 2.7 };
const ARRIVAL: Record<string, Arrival> = {
  'stone-sentinel': { from: -12, time: 2.6, roar: Infinity }, 'cliff-crane': { from: 48, time: 3.4, roar: 1.3 }, 'frost-stag': { from: -15, time: 3.1, roar: 1 },
  'root-mother': { from: -17, time: 3.7, roar: 1.6 }, 'last-guardian-storm': LANDING, 'last-guardian-crown': LANDING,
};
/** Yerden doğan, varış süresinin bu payında bütünüyle çıkmıştır. */
const EMERGED = 0.62;
/** Ayak altı gölgesi: koyuluk, zeminden pay ve söndüğü yükseklik, m. */
const SHADE = { dark: 0.75, lift: 0.16, gone: 16 };
const SHADE_VERTEX = /* glsl */ `varying vec2 at; void main(){ at = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
/** Kenarı fırça gibi dağılan lacivert leke. */
const SHADE_FRAGMENT = /* glsl */ `varying vec2 at; uniform float dark; void main(){
  float a = atan(at.y, at.x), r = length(at) * (1. + .07 * sin(a * 3. + 1.) + .05 * sin(a * 7.) + .025 * sin(a * 23. + at.x * 9.));
  float k = smoothstep(1., .1, r); gl_FragColor = vec4(.035, .04, .13, k * k * (3. - 2. * k) * dark); }`;
/** Hamle dışı sesler ve ses kitabındaki karşılıkları. */
const VOICE: Record<string, readonly [id: string, gain: number, rate: number]> = {
  'sentinel.bell': ['stone_sentinel_hurt', 1.1, 1.25], 'sentinel.crack': ['stone_sentinel_hurt', 1, 0.75],
  'windteeth.bell': ['cliff_crane_hurt', 0.8, 0.8], 'stag.knot': ['frost_stag_hurt', 1, 0.8], 'root.bind': ['root_mother_hurt', 1, 0.8],
  'storm.clear': ['last_guardian_hurt', 0.8, 1.2], 'seal.release': ['last_guardian_hurt', 1, 0.85],
};
const FLINCH_EVERY = 0.6;
/** Uyanınca bu kadar metreden sonra ne çizilir ne düşünür. */
const FAR = 420;

/**
 * `creatures/` koruyucusunu hikâyeye bağlar. `wake` sahneye çağırır ve modeli yükler, `dispose` kaldırır ve modeli bellekten boşaltır;
 * çağrılmadan önce `prepare` ile hazırlanan bellekte kalır. Fırtına dağılınca aynı nesnenin türü taç olur.
 */
export class GuardianFoe implements Foe {
  readonly team = 'enemy';
  readonly rooted = true;
  readonly gone = false;
  /** Modelin bütün parçaları; yükleyici bunu önceden derler. */ readonly stage = new Group();
  loading = true;
  private here = false;
  private awake = false;
  private standing = false;
  private yaw = 0;
  private floor = 0;
  private clock = 0;
  private flinched = -Infinity;
  private calmed = false;
  private loaded: Promise<void> | null = null;
  /** Önceden hazırlandı: gidince de bellekte kalır. */ private kept = false;
  /** Anı dövüşü: hikâyenin bayraklarını yaymaz. */ private memory = false;
  private terms: Terms = termsOf(0);
  private mild = 1;
  private tie: Tie | null = null;
  /** Mühür tamamlanana dek görünmez. */ private veiled = false;
  /** Gövde bütünüyle yeryüzünde. */ private risen = true;
  /** Doğuşun saniyesi; dövüşe hazırsa sonsuz. */ private arriving = Infinity;
  private readonly trunk: Solid = { x: 0, z: 0, bottom: 0, top: 0, radius: 1 };
  private readonly weak: Vector3[] = [];
  private readonly shade = new Mesh(new PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { dark: { value: 0 } }, vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT }));

  /** `warm` yüklenen modeli parça parça ekran kartına indirir; ilk görünüşte oyun takılmaz. */
  constructor(protected readonly ctx: GameContext, private readonly model: Guardian, private readonly warm?: (root: Group) => Promise<void>) {
    this.stage.visible = false;
    this.stage.add(this.shade);
    this.shade.renderOrder = 1;
    model.group.rotation.order = 'YXZ';
  }
  get kind(): string { return this.model.kind; }
  get id(): string { return this.model.kind; }
  get position(): Vector3 { return this.model.position; }
  get radius(): number { return this.build.reach; }
  get height(): number { return this.model.height; }
  get hp(): number { return this.model.hp; }
  get maxHp(): number { return this.model.maxHp; }
  get alive(): boolean { return this.here && !this.calmed && !this.veiled && (this.loading || this.model.alive); }
  /** Çöktü ya da kükrüyor: vurmuyor. */
  get faltering(): boolean { return this.alive && !this.loading && (this.model.clip === 'stagger' || this.model.clip === 'phase'); }
  /** Hazırladığı vuruşa kalan süre, sn. */
  get impending(): number { return this.loading || !this.alive ? Infinity : this.model.impending; }
  /** 0..1: dolunca çöker, zayıf nokta açılır. */
  get poise(): number { return this.loading ? 0 : this.model.poise; }
  /** Açık zayıf noktalar; hepsi kapalıyken gövdenin ortası. */
  get weakPoints(): readonly Vector3[] {
    const { weak, model } = this;
    weak.length = 0;
    if (this.loading || !this.alive) return weak;
    for (let i = 0; i < model.weakPoints.length; i++) if (model.activePoint(i)) weak.push(model.weakPoints[i]!);
    if (!weak.length) weak.push(model.core);
    return weak;
  }
  private get build(): Build { return BUILD[this.model.kind]!; }

  /** Modeli yükler; `wake`ten önce çağrılırsa model hep bellekte kalır. */
  prepare(): Promise<void> {
    if (!this.here) this.kept = true;
    return this.loaded ??= (async () => {
      this.ctx.scene.add(this.stage);
      await this.model.init(this.wrapped());
      await this.warm?.(this.stage);
      this.loading = false;
      if (this.here) this.settle(); else if (!this.kept) this.unload();
    })();
  }
  /** Yerine çağırır. `calmed`: dövüşü bitmiş, dinleniyor. `tier`: anı dövüşünün basamağı; `arrive` denene dek görünmez, hikâyenin bayraklarını yaymaz. */
  wake(kind: string, at: Vector3, yaw: number, calmed: boolean, tier = 0): this {
    this.model.home.copy(at);
    this.model.position.copy(at);
    this.floor = at.y;
    this.yaw = yaw;
    this.calmed = calmed;
    if ('crownOnly' in this.model) this.model.crownOnly = kind === CROWN || calmed;
    if ('facing' in this.model) this.model.facing = yaw;
    this.here = true;
    this.memory = this.veiled = tier > 0;
    this.arriving = Infinity;
    this.grow(tier);
    if (this.loading) void this.prepare(); else this.settle();
    return this;
  }

  /** Anı dövüşünün basamağı canı ve hasarı büyütür. */
  grow(tier: number): void { this.terms = termsOf(tier); this.ease(1); }
  /** Canını ve hasarını bu payla çarpar: üst üste yenilen oyuncuya sessizce yumuşar. */
  ease(share: number): void { this.mild = share; this.model.might = this.terms.might * share; }
  /** Mühür tamamlandı: görünür ve girişini oynar. `lying` yattığı yerden kalkar. */
  arrive(lying = false): void {
    this.veiled = false;
    this.arriving = 0;
    this.stage.visible = true;
    const { from } = this.arrival;
    if (from > 0 && !lying) this.model.arrive(from);
    this.risen = from > 0 || lying;
    this.emerge();
    this.ctx.audio.play(`${this.build.who}_wake`, { at: this.position });
  }
  /** Yatışmış, yerinde yatıyor. */
  get resting(): boolean { return this.here && !this.loading && !this.veiled && !this.model.alive; }
  /** Girişi bitti; dövüşe hazır. */
  get arrived(): boolean { return !this.loading && !this.veiled && this.arriving === Infinity; }
  /** Yeryüzüne çıkan payı 0..1. */
  private get emerged(): number { return this.risen ? 1 : Math.min(1, this.arriving / (this.arrival.time * EMERGED)); }
  private get arrival(): Arrival { return ARRIVAL[this.model.kind]!; }

  /** Birlikte dövüşe girer; `null` hikâyeye döner. */
  join(tie: Tie | null): this { this.tie = this.model.bond = tie; return this; }
  /** Birlikte dövüşün gücü: kişiyle büyür. */
  rally(terms: Terms): void { this.terms = terms; this.ease(1); }
  hit(d: Damage): void {
    const { tie, model } = this;
    if (!tie) { this.suffer(d); return; }
    if (this.loading || !this.alive || this.arriving < Infinity) return;
    if (tie.lead) model.wince(d);
    if (model.clip !== 'phase') { this.cry(); this.ctx.events.emit('combat:hit', { target: this, damage: d }); }
    tie.struck(d);
  }
  /** Vuruş işler; `from` vuranın yeri, yoksa bakılan kahraman. */
  suffer(d: Damage, from: Vector3 | null = null): void {
    if (this.loading || !this.alive || this.arriving < Infinity) return;
    this.model.striker = from;
    const heft = this.terms.heft * this.mild;
    this.model.hit(heft === 1 ? d : { ...d, amount: d.amount / heft });
  }
  joints(out: Vector4[]): number { return this.loading ? 0 : this.model.joints(out); }
  /** Sıradaki hamleyi seçer: betik ve sınama için. */
  perform(move: string): void { if (!this.loading && this.alive) this.model.play(move); }
  step(dt: number, _time: number, awake: boolean): void {
    if (this.loading) return;
    const { model } = this, { camera } = this.ctx, seen = Math.hypot(camera.position.x - model.home.x, camera.position.z - model.home.z) < FAR;
    this.stage.visible = seen && !this.veiled;
    if (!seen) return;
    if (this.veiled) return;
    this.awake = awake && this.alive && this.arriving === Infinity;
    this.clock += dt;
    if (model.quality !== this.ctx.quality) model.setQuality(this.ctx.quality);
    model.update(dt);
    if (this.arriving < Infinity) this.enter(dt);
    this.stand();
    this.ground();
  }
  private enter(dt: number): void {
    const { time, roar } = this.arrival, was = this.arriving;
    this.arriving += dt;
    if (was < roar && this.arriving >= roar) this.model.play('phase');
    this.emerge(dt);
    if (this.arriving >= time) { this.arriving = Infinity; this.risen = true; }
  }
  /** Yerden doğan gövde toprağın altından yükselir. */
  private emerge(dt = 0): void {
    if (this.risen) return;
    const left = 1 - this.emerged;
    this.model.group.position.y += this.arrival.from * left * left;
    if (dt > 0) this.model.heave(this.model.home, left, dt);
    this.model.group.updateMatrixWorld();
  }
  reset(): void { if (!this.loading) this.settle(); }
  dispose(): void {
    this.lift();
    this.here = this.awake = this.stage.visible = false;
    if (this.loading) return;
    if (this.kept) this.model.reset(); else this.unload();
  }
  /** Geometri, doku ve malzeme ekran kartından iner; sonraki çağrıda yeniden yüklenir. */
  private unload(): void {
    this.model.reset();
    this.model.dispose();
    this.stage.traverse((o) => { if (o instanceof Mesh) { (o as Mesh).geometry.dispose(); ((o as Mesh).material as { dispose(): void }).dispose(); } });
    this.stage.removeFromParent();
    this.loading = true;
    this.loaded = null;
  }

  private settle(): void {
    const { model } = this;
    // Fırtınası dağılmış ejderha düşüp kalkınca taçtan sürer.
    if ('crownOnly' in model && model.kind === CROWN) model.crownOnly = true;
    model.yaw = this.yaw;
    model.reset();
    if (this.calmed) model.soothe();
    this.stage.visible = !this.veiled;
    model.update(0);
    this.stand();
  }

  private ground(): void {
    const { shade, model: { position: p, group }, build: { shade: [wide, long] } } = this, up = Math.max(0, p.y - this.floor), spread = 1 + up / SHADE.gone;
    shade.position.set(p.x, this.floor + SHADE.lift, p.z);
    shade.rotation.y = group.rotation.y;
    shade.scale.set(wide * spread, 1, long * spread);
    shade.material.uniforms.dark!.value = SHADE.dark * Math.max(0, 1 - up / SHADE.gone);
  }
  /** Gövde yerdeyken yürünemez; havadakinin altından geçilir, koşan oyuncuyu önüne katıp sürüklemez. */
  private stand(): void {
    const { trunk, model: { position: p, height, rushing } } = this, solid = !this.veiled && !rushing && p.y < this.floor + 1;
    if (this.standing === solid && trunk.x === p.x && trunk.z === p.z) return;
    this.lift();
    if (!solid) return;
    Object.assign(trunk, { x: p.x, z: p.z, bottom: p.y - 1, top: p.y + height * 0.7, radius: this.build.trunk });
    this.ctx.solids.add(trunk);
    this.standing = true;
  }
  private lift(): void { if (this.standing) this.ctx.solids.remove(this.trunk); this.standing = false; }

  /** Modele giden bağlam: kendi sahnesi, susturulmuş kayıt, bu nesne adına olaylar ve ses kitabının adları. */
  private wrapped(): GameContext {
    const { ctx } = this, combat = Object.create(ctx.combat, {
      register: { value: () => () => {} },
      query: { value: (center: Vector3, radius: number, team: Combatant['team'], out: Combatant[]) => { out.length = 0; return this.awake ? ctx.combat.query(center, radius, team, out) : out; } },
    }) as GameContext['combat'];
    const events = Object.create(ctx.events, { emit: { value: (kind: string, e: object) => this.tell(kind, e) } }) as GameContext['events'];
    const audio: AudioBus = { play: (name, o) => this.say(name, o), duck: (level, seconds) => ctx.audio.duck(level, seconds) };
    // Durak bir güverteyse zemin de onun yüksekliğindedir.
    const terrain = { heightAt: (x: number, z: number) => ctx.terrain.heightAt(x, z) + this.floor - ctx.terrain.heightAt(this.model.home.x, this.model.home.z) };
    return Object.create(ctx, { scene: { value: this.stage }, combat: { value: combat }, events: { value: events }, audio: { value: audio }, terrain: { get: () => Object.create(ctx.terrain, { heightAt: { value: terrain.heightAt } }) as GameContext['terrain'] } }) as GameContext;
  }
  /** Hikâyeye haber; anı dövüşünde susar. */
  protected herald(flag: string): void { if (!this.memory) this.ctx.events.emit('story:flag', { flag }); }
  private cry(): void { if (this.clock - this.flinched > FLINCH_EVERY) { this.flinched = this.clock; this.ctx.audio.play(`${this.build.who}_hurt`, { at: this.position, gain: 0.8 }); } }
  private tell(kind: string, e: object): void {
    const mine = kind === 'combat:hit' || kind === 'combat:death', { who } = this.build;
    if (kind === 'story:flag') { this.herald((e as { flag: string }).flag); return; }
    if (kind === 'combat:hit') { this.cry(); if (this.tie) return; }
    if (kind === 'combat:death') this.ctx.audio.play(this.model.kind === 'last-guardian-storm' ? `${who}_wake` : `${who}_calm`, { at: this.position });
    this.ctx.events.emit(kind as 'combat:hit', (mine ? { ...e, target: this } : e) as GameEvents['combat:hit']);
  }
  private say(name: string, o?: Parameters<AudioBus['play']>[1]): void {
    if (!this.here) return;
    const { who } = this.build, [id, gain, rate] = VOICE[name] ?? (name.endsWith('.prepare') ? [`${who}_wake`, 0.35, 1.25] : name.startsWith(this.model.kind) ? [`${who}_attack`, 1, 1] : [name, 1, 1]);
    this.ctx.audio.play(id, { ...o, gain, rate });
  }
}
