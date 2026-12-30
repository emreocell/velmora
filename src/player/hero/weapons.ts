/** Asa, kılıç, yay ve kın: ayrı modeller. Üstünde en çok bir silah vardır: seçili olan elde ya da yerinde (kın, sırt); kılıçla yay uzay yarığından gelip gider, asanın başı hep yanında süzülür. Kademesi yükselen silahın modeli yerinde değişir. */
import { Group, Object3D, Quaternion, Vector3 } from 'three';
import type { Element, GameContext, Rng, Weapon } from '../../contracts';
import { Arsenal, type Tier } from './arsenal';
import { Backrest } from './backrest';
import { Crown, type Spot } from './crown';
import { Passage, type Span } from './passage';
import type { Taken } from './pluck';
import type { Sheet } from './sheet';
import { Relic } from './relics';
import { Rift, type Cutout } from './rift';
import { graspAt, Sheath } from './sheath';

const WEAPONS = ['sword', 'staff', 'bow'] as const;
/** Kirişin kurulu ve tam çekili yeri (yay uzayında z), assets-src/silah/yay.py ile aynı. */
const BRACE = 0.165, FULL_DRAW = 0.54, NOCK_REACH = 0.12, STRING_STIFF = 5200, STRING_DAMP = 26, /** Uzun karede de kararlı kalan adım, sn. */ STRING_STEP = 1 / 120;
/** Yan oturuşta asa: halkası önde, sapı kalçanın altında. */
const MOUNT = { x: 0, y: 0.79, z: 0.02 };
/** Sırttaki yerler, göğüs kemiğine göre: `up` sapın yönü, `face` modelin z'si. Asanın halkası sol omuzun, yayın ucu sağ omuzun üstünde. */
const BACK = {
  staff: { at: new Vector3(-0.05, 0.02, 0.25), up: new Vector3(-0.4, 0.91, -0.1), face: new Vector3(0, 0.11, 1) },
  bow: { at: new Vector3(0.05, 0.05, 0.225), up: new Vector3(0.46, 0.88, -0.08), face: new Vector3(0.88, -0.46, 0) },
};
/** Eteği bundan aşağı inen pelerin kını örter, m. */
const LONG_CAPE = 0.4;
/** Sırttaki silahın tutma noktasının altında kalan boyu, m. */
const BELOW = { staff: 1, bow: 0.62 };
/** Asanın kuyruk ucu, kendi uzayında. */
const TAIL_Y = -1;
/** Silah el değiştirirken yeni yerine süzülür, 1/sn. */
const HANDOVER = 14, /** Süzülen halka ele böyle uçar. */ RECALL = 26;
/** Ödül sunağı, kahraman uzayında: yeni silah önünde havada, hafif yatık döner. `height` silahın tutma noktasınındır. */
const ALTAR = { ahead: 0.78, height: { sword: 0.98, staff: 1.32, bow: 1.24 }, tilt: { sword: 0.16, staff: 0.24, bow: 0.12 }, spin: 1.7, bob: 0.03, bobRate: 2.4 };

/** Yarıkta kesildiği aralık: kılıç ucundan kabzasına, yay kirişinden kabzasına, kın ucundan ağzına girer. */
const SPAN: Record<Taken | 'sheath', Span> = {
  sword: { from: -0.16, to: 0.81, into: new Vector3(0, 1, 0), along: null },
  bow: { from: -0.1, to: 0.24, into: new Vector3(0, 0, 1), along: new Vector3(0, 1, 0) },
  sheath: { from: 0, to: 0.76, into: new Vector3(0, 1, 0), along: null },
};
/** Kılıcın yarığı düz ve keskin, yayınki kendi gibi kavislidir. */
const CUTOUT: Record<Taken, Cutout> = { sword: { long: 0.29, wide: 0.062, bend: 0, slant: 0.3 }, bow: { long: 0.62, wide: 0.085, bend: 0.15, slant: 0 } };
/** Boşluğa giden kılıcın bu payı kalınca asa ele gelir. */
const HANDS_FREE = 0.6;

/** Hazır istenen silahlar ve kademeleri. */
export type Ranks = Partial<Record<Weapon, Tier>>;
export async function loadWeapons(ctx: GameContext, dir: string, arms: Ranks): Promise<WeaponSet> {
  const set = new WeaponSet(new Arsenal(ctx, dir), ctx.rng.fork('asa-basi')); await Promise.all(WEAPONS.map((w) => arms[w] && set.rank(w, arms[w]))); return set;
}
/** Dosyası daha istenmemiş silahın yerini tutar. */
const blank = (): Relic => new Relic(new Object3D(), [], { lag: { value: new Vector3() } });

export class WeaponSet {
  /** Asaya yan oturuşta sapın durduğu yer; kahraman köküne bağlıdır. */ readonly mount = new Group();
  private back!: Record<'staff' | 'bow', Backrest>;
  private readonly strapped = new Set<Weapon>();
  sheath!: Sheath;
  private hands!: { r: Object3D; l: Object3D }; private root!: Object3D;
  private drawing = false; private draw = 0; private drawVel = 0;
  private time = 0;
  private readonly wanted: Record<Weapon, Tier> = { sword: 1, staff: 1, bow: 1 };
  private readonly altar = new Group();
  /** Sunakta duran silah. */ private offered: Weapon | null = null;
  private readonly held: Record<Weapon | 'sheath', Relic> = { sword: blank(), staff: blank(), bow: blank(), sheath: blank() };
  private readonly asked = new Set<Weapon>();
  /** Asanın süzülen başı. */ readonly crown: Crown;
  private head!: Object3D;
  private readonly staff = { held: true, chosen: false, owned: false };
  /** Son seçilen silah; el boşaltılınca da yerinde durur. */ private rest: Weapon | null = null;
  private inked = true; private readonly rift = new Rift();
  private readonly passage: Record<Taken | 'sheath', Passage>;
  constructor(private readonly arsenal: Arsenal, rng: Rng) {
    this.crown = new Crown(arsenal.cut, rng); const { gates } = this.rift;
    this.passage = { sword: new Passage(SPAN.sword, arsenal.slit('sword'), gates[0]), bow: new Passage(SPAN.bow, arsenal.slit('bow'), gates[1]), sheath: new Passage(SPAN.sheath, arsenal.slit('sheath')) };
  }

  attach(root: Object3D): Object3D[] {
    this.root = root;
    this.mount.position.set(MOUNT.x, MOUNT.y, MOUNT.z); this.mount.rotation.x = -Math.PI / 2; root.add(this.mount, this.altar, this.crown.float, this.crown.fume.mesh, this.rift.mesh);
    const bone = (name: string): Object3D => root.getObjectByName(name)!;
    this.hands = { r: bone('hand_r'), l: bone('hand_l') }; this.head = bone('head');
    this.back = { staff: new Backrest(bone('chest'), BACK.staff, BELOW.staff), bow: new Backrest(bone('chest'), BACK.bow, BELOW.bow) };
    this.sheath = new Sheath(new Group().add(this.held.sheath.root), bone('hips'), bone('leg_l'));
    // Hiç seçilmemiş silah da gizlice yerinde durur: ısınma onu kahramanın altında bulur, ilk değişim takılmaz.
    for (const w of WEAPONS) { const { root: model } = this.held[w]; model.visible = false; (w === 'sword' ? this.sheath : this.back[w]).seat.add(model); }
    return [];
  }
  /** Seçili silah, elde olmasa da: eskisi yarığa çekilir, yenisi yarıktan gelir. İlk silah, sunaktan alınan ve çanta yarık açmaz. Yarık açıldıysa doğrudur. */
  choose(w: Weapon | null): boolean {
    this.staff.chosen = w === 'staff'; const was = this.rest; if (w === null || w === was) return false;
    this.rest = w; const { root } = this.held[w], here = root.visible && root.parent === this.altar, gated = was !== null && !here && !this.crown.whole;
    if (was && was !== 'staff') this.pass(was, -1, gated);
    if (w !== 'staff') this.pass(w, 1, gated);
    return gated;
  }
  private pass(w: Taken, way: 1 | -1, gated: boolean): void {
    const { passage, crown: { whole, calm } } = this; this.rift.plain = calm > 0.5; this.rift.shape(w === 'sword' ? 0 : 1, CUTOUT[w], this.wanted[w]);
    if (whole) passage[w].snap(way > 0); else passage[w].start(way, gated, calm > 0.5);
    if (w === 'sword') if (whole) passage.sheath.snap(way > 0); else passage.sheath.start(way, false, calm > 0.5);
  }
  /** Vuruş geldi: yoldaki silah beklemeden tamamlanır. */
  hurry(): void { for (const p of Object.values(this.passage)) p.hurry(); }
  /** Süzülen halkanın rengi, yeri ve durması. */
  mood(element: Element | null, spot: Spot, calm: number): void { this.crown.element = element; this.crown.spot = spot; this.crown.calm = calm; }
  /** Çanta: seçili asa sırtta bütün durur, yarık açılmaz. */
  show(whole: boolean): void { this.crown.whole = whole; }
  /** Kazandıkları: seçili olan elde değilken yerinde görünür, asanın başı hep yanındadır. */
  strap(owned: Iterable<Weapon>): void { this.strapped.clear(); for (const w of owned) this.strapped.add(w); this.staff.owned = this.strapped.has('staff'); }
  /** Sırttakiler pelerinin üstüne bağlanır; kın uzun pelerinin altında dik asılır. */
  cloak(cape: Sheet | null): void { this.sheath.covered = cape !== null && cape.hem < LONG_CAPE; for (const b of [this.back.staff, this.back.bow]) { b.cape = cape; b.reset(); } }

  /** Daha istenmemiş silahlar da iner. */
  async complete(): Promise<void> { await Promise.all(WEAPONS.filter((w) => !this.asked.has(w)).map((w) => this.rank(w, this.wanted[w]))); }
  /** Kademenin dosyasını önceden indirir. */
  async prepare(w: Weapon, tier: Tier): Promise<void> { await Promise.all([this.arsenal.get(w, tier), w === 'sword' ? this.arsenal.get('sheath', tier) : null]); }
  /** Silahı kahramanın önünde havaya asar; null geri bırakır, o da eline ya da yerine süzülür. */
  offer(w: Weapon | null): void { this.offered = w; if (w) { if (w !== 'staff') this.passage[w].snap(true); this.held[w].root.visible = false; this.altar.position.set(0, ALTAR.height[w], -ALTAR.ahead); this.altar.rotation.set(0, 0, ALTAR.tilt[w]); } }

  /** Silahın kademesi: model inince eskisinin durduğu yere geçer. Kılıçla kın birlikte değişir. */
  async rank(w: Weapon, tier: Tier): Promise<void> {
    this.wanted[w] = tier; this.asked.add(w);
    const [next, scabbard] = await Promise.all([this.arsenal.get(w, tier), w === 'sword' ? this.arsenal.get('sheath', tier) : null]);
    if (this.wanted[w] !== tier) return;
    if (w !== 'staff') this.rift.shape(w === 'sword' ? 0 : 1, CUTOUT[w], tier);
    if (w === 'staff') this.crown.tier = tier; this.swap(w, next); if (scabbard) this.swap('sheath', scabbard);
  }
  private swap(part: Weapon | 'sheath', next: Relic): void {
    const old = this.held[part]; if (old === next) return;
    const { root } = next; root.position.copy(old.root.position); root.quaternion.copy(old.root.quaternion); root.visible = old.root.visible;
    old.root.parent?.add(root); old.root.removeFromParent(); this.held[part] = next; next.reset();
  }
  /** Yeni silahın çizilmiş payı, 0..1. */
  reveal(w: Weapon, share: number): void { this.arsenal.reveal(w, share); if (w === 'staff') this.crown.veiled = share <= 0; }
  dim(w: Weapon, share: number): void { this.arsenal.dim(w, w === 'staff' ? share * this.crown.light : share); }
  outline(on: boolean): void { this.inked = on; this.arsenal.outline(on); }

  /** Silahları yerine koyar: eldeki `w`, uçarken asa her zaman altta; yarığa giden bırakıldığı yerdedir. `time` klibin kendi zamanı. */
  pose(clip: string, time: number, w: Weapon | null, riding: boolean): void {
    this.drawing = clip === 'bow_draw' && w === 'bow';
    const { passage, rest: chosen } = this, home = graspAt(clip, time)?.home, busy = passage.sword.way < 0 && passage.sword.share > HANDS_FREE;
    this.sheath.model.visible = passage.sheath.partial || w === 'sword' || (chosen === 'sword' && this.strapped.has('sword'));
    this.staff.held = (w === 'staff' && !busy) || riding || this.offered === 'staff';
    for (const k of WEAPONS) {
      const model = this.held[k].root, inHand = k === w && !(k === 'sword' && home) && !(k === 'staff' && busy), leaving = k !== 'staff' && passage[k].way < 0, place = leaving ? model.parent! : k === this.offered ? this.altar : k === 'staff' && riding ? this.mount : inHand ? this.hands[k === 'bow' ? 'l' : 'r'] : k === 'sword' ? this.sheath.seat : k === 'staff' && this.crown.floating && !this.staff.held ? this.crown.seat : this.back[k].seat;
      const seen = inHand || leaving || place === this.mount || place === this.altar || (k === 'staff' ? !this.crown.gone && (this.strapped.has(k) || !this.staff.chosen) : k === chosen && this.strapped.has(k));
      if (!seen) { model.visible = false; continue; }
      if (place === this.crown.seat && model.parent !== place) this.crown.launch(model, this.middle);
      if (model.parent !== place) if (model.visible) place.attach(model); else { place.add(model); lay(model); }
      model.visible = true;
    }
  }
  /** Halkanın ortası, asa uzayında, m. */ private get middle(): number { return this.held.staff.tip?.position.y ?? 0; }
  snap(): void {
    const { passage, rest } = this; this.crown.snap(this.staff); for (const w of WEAPONS) { lay(this.held[w].root); this.held[w].reset(); } this.sheath.reset();
    passage.sword.snap(rest === 'sword'); passage.sheath.snap(rest === 'sword'); passage.bow.snap(rest === 'bow'); this.rift.settle();
  }
  tail(out: Vector3): Vector3 { return this.held.staff.root.localToWorld(out.set(0, TAIL_Y, 0)); }
  tip(w: Weapon | null, out: Vector3): Vector3 { return ((w && this.held[w].tip) || this.hands.r).getWorldPosition(out); }

  /** Kın sallanır, kılıç ağza uyar; kiriş çekerken sağ eli izler, bırakınca titreyerek yerine döner. */
  update(dt: number, clip: string, time: number, accel: Vector3, speed: number): void {
    const k = 1 - Math.exp(-HANDOVER * dt), held = graspAt(clip, time)?.held ?? 0, sword = this.held.sword.root; this.time += dt;
    if (this.offered) { this.altar.rotation.y += ALTAR.spin * dt; this.altar.position.y = ALTAR.height[this.offered] + ALTAR.bob * Math.sin(this.time * ALTAR.bobRate); }
    for (const w of WEAPONS) { const m = this.held[w].root; if (!m.visible) continue; const fast = w === 'staff' && this.crown.bare ? 1 - Math.exp(-RECALL * dt) : k; m.position.multiplyScalar(1 - fast); m.quaternion.slerp(UNTURNED, fast); m.scale.lerp(ONE, fast); }
    this.crown.update(dt, this.staff, this.held.staff.root, this.head, this.middle);
    if (this.sheath.model.visible) this.sheath.update(dt, accel, speed, this.hands.r, held);
    for (const b of [this.back.staff, this.back.bow]) if (b.seat.children[0]?.visible) b.update(dt);
    if (sword.parent === this.hands.r && sword.visible) this.sheath.guide(sword, held);
    this.pull(dt); this.travel(dt); this.shade();
    for (const w of WEAPONS) if (this.held[w].root.visible) this.held[w].update(dt, this.time, w === 'bow' ? Math.max(0, this.draw) : 0);
  }
  /** Yarıktaki silahların kesimi ve yarığın yeri. */
  private travel(dt: number): void {
    const { passage, held } = this;
    for (const w of PASSING) { const p = passage[w], model = w === 'sheath' ? this.sheath.model : held[w].root; if (p.step(dt)) model.visible = false; p.write(model, this.root); }
    this.rift.settle();
  }
  /** Eksik silah gölge düşürmez: gölge kesimi bilmez. Yedekteki halka sade çizilir. */
  private shade(): void {
    const { held, passage, crown, staff } = this; held.staff.doze(crown.floating && !staff.chosen, this.inked);
    for (const k of PARTS) { const casts = k === 'staff' ? !this.crown.bare : !passage[k].partial; for (const l of held[k].lines) l.parent!.castShadow = casts; }
  }
  private pull(dt: number): void {
    const { root, strung, arrow } = this.held.bow; if (!root.visible) return;
    if (this.drawing) {
      this.hands.r.getWorldPosition(hand); root.worldToLocal(hand);
      this.draw = Math.hypot(hand.x, hand.y) < NOCK_REACH ? Math.min(1, Math.max(0, (hand.z - BRACE) / (FULL_DRAW - BRACE))) : 0; this.drawVel = 0;
    } else for (let left = dt; left > 1e-6; left -= STRING_STEP) { const h = Math.min(left, STRING_STEP); this.drawVel += (-STRING_STIFF * this.draw - STRING_DAMP * this.drawVel) * h; this.draw += this.drawVel * h; }
    for (const m of strung) m.morphTargetInfluences![0] = this.draw;
    if (arrow) { arrow.visible = this.drawing; arrow.position.z = BRACE + (FULL_DRAW - BRACE) * this.draw; }
  }
  dispose(): void { this.crown.dispose(); this.rift.dispose(); this.arsenal.dispose(); }
}
const hand = new Vector3(), UNTURNED = new Quaternion(), ONE = new Vector3(1, 1, 1);
const PASSING = ['sword', 'sheath', 'bow'] as const, PARTS = ['sword', 'staff', 'bow', 'sheath'] as const;
/** Tutma noktasına oturtur. */
const lay = (m: Object3D): void => { m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); };
