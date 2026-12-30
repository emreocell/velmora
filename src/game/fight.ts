import { Vector3 } from 'three';
import { CombatSystem } from '../combat';
import { ATTACKS, CHARGED, HELD, HOLD, MOUNTED, PLUNGES, SEALS, SPELLS, airHold, handBusy, isHeld, type Row } from '../combat/balance';
import type { Combatant, Element, GameContext, SpellCast, Weapon } from '../contracts';
import type { Player } from '../player';
import type { ActName, MoveName } from '../player/anim';
import { rushMight } from '../player/steed/charge';
import { ELEMENTS, spellKey } from './spellbook';
import { LockOn } from './lockon';
import { AIM, CAST, CHARGE, GRAND, LOCK, LUNGE, BOUND } from './tuning';
import type { GameView } from './view';
import type { Vitals } from './vitals';

type Key = 'attack' | 'aim' | 'swap' | 'seal' | 'dash' | Element;
export interface FightHost {
  ctx: GameContext; input: { down(a: Key): boolean; pressed(a: Key): boolean; readonly look?: { readonly x: number; readonly y: number } };
  player: Player; vitals: Vitals;
  /** Hikâye kilidi: `silah.element`, `silah.grand` ya da `swap`. */ allowed(key: string): boolean;
  /** Elementin ustalık basamağı. */ mastery?(element: Element): number;
  /** Dalışın başladığı en az yükseklik, m; yoksa hikâyeninki. */ least?(): number;
  /** Elde dolaşan silahlar, sırayla; yoksa üçü de. */ kit?(): readonly Weapon[]; /** İki değişim arası, sn. */ swapRest?: number;
  /** Havada bağın süresi bu katla çarpılır; yoksa hikâyeninki. */ tether?: number;
}

/** Yüklemenin ve ağır vuruşun duruşları; yay klipleriyle, ötekiler bütün gövdeyle oynar. */
const CHARGE_MOVES: Partial<Record<Weapon, MoveName>> = { sword: 'charge_sword', staff: 'charge_staff' };
const HEAVY_MOVES: Record<string, MoveName> = {
  'sword-arc': 'release_sword', 'sword-rift': 'release_sword', 'staff-star': 'release_staff', 'staff-well': 'release_staff', 'sword-plunge': 'plunge_land', 'staff-plunge': 'plunge_land', 'sword-reap': 'release_sword', 'staff-crest': 'release_staff',
};
/** Basılı tutulan büyünün bırakılışı; yay okunu salar. */
const HELD_MOVES: Partial<Record<Weapon, MoveName>> = { sword: 'release_sword', staff: 'release_staff' };
const BLOW_MOVES: Record<string, ActName> = {
  'sword-1': 'sword_1', 'sword-2': 'sword_2', 'sword-3': 'sword_3', 'staff-shot': 'cast_light', 'bow-shot': 'bow_release', 'bow-pierce': 'bow_release', 'bow-gale': 'bow_release', 'bow-plunge': 'bow_release', 'bow-fan': 'bow_release',
};
/** Eyerde dolum ve bırakış: bacaklar atta kalır, yalnız üst gövde oynar. */
const SADDLE_HOLDS: Partial<Record<Weapon, ActName>> = { sword: 'sword_1', staff: 'cast_light' }, SADDLE_BLOWS: Partial<Record<Weapon, ActName>> = { sword: 'sword_3', staff: 'cast_heavy' };
const CASTS: Record<Weapon, ActName> = { sword: 'sword_1', staff: 'cast_heavy', bow: 'bow_release' };

const ROWS: Record<string, Row> = { ...SPELLS, ...HELD, ...SEALS, ...ATTACKS, ...CHARGED, ...PLUNGES, ...MOUNTED };
const sealId = (w: Weapon): string => `${w}-seal`;
const isElement = (a: string): a is Element => (ELEMENTS as readonly string[]).includes(a);
const way = new Vector3(), around: Combatant[] = [];

/** Savaşın oyundaki yüzü: hikâye kilidi, Büyük Mühür dolumu, kahramanın hareketi ve kamera. Büyüleri `CombatSystem` yürütür. */
export class Fight {
  readonly combat: CombatSystem;
  /** Vuruşun gittiği yer. */ readonly aim = new Vector3();
  /** Büyük Mühür için basılı tutma, 0..1. */ charge = 0;
  /** Kaç kez hangi büyü; finaldeki afiş bunu okur. */ used: Record<string, number> = {};
  private enabled = false;
  private sealing = false;
  private spent = false;
  /** Yükleme sürüyor ve son görülen kademesi; yükleme yokken -1. */ private stage = -1;
  private readonly shown: NonNullable<GameView['load']> = { slot: -1, share: 0, first: 0, tier: 0, stalled: false, locked: false };
  /** Geçen karede at üstündeydi. */ private saddled = false;
  private busy = 0;
  private pace = 1;
  /** Havadaki bağın kalan süresi ve gücü. */ private bound = 0;
  private tie = 0;
  private vista = 0;
  /** Sağ tuşla tutulan düşman. */ readonly lock: LockOn;
  private readonly off: () => void;

  constructor(private readonly host: FightHost) {
    const { input, vitals, allowed, ctx } = host, { player } = host;
    const open = (a: Key): boolean => this.enabled && a !== 'seal' && (!isElement(a) || allowed(spellKey(vitals.weapon, a))) && (a !== 'swap' || allowed('swap'));
    this.combat = new CombatSystem({
      input: { down: (a) => open(a) && input.down(a), pressed: (a) => (a === 'seal' ? this.sealing : open(a) && input.pressed(a)) },
      focus: player.position,
      deferWarm: true,
      plunge: player.plunge,
      flying: () => player.motion.mode === 'ride',
      prey: () => this.lock.foe,
      mastery: host.mastery, kit: host.kit, swapRest: host.swapRest, least: host.least,
      rank: (weapon) => vitals.worn[weapon],
      mounted: () => player.mount.riding,
      rush: () => (player.mount.riding ? rushMight(player.mount.speed) : 1),
    });
    this.lock = new LockOn(host);
    this.off = ctx.events.on('spell:cast', ({ id, cast }) => this.gesture(id, cast));
    this.combat.init(ctx);
    player.dives = () => this.enabled && this.combat.plunge();
  }

  /** Dolum, 0..1. */ get hold(): number { return this.combat.hold; }
  /** Dolan kademe. */ get tier(): 0 | 1 | 2 { return this.combat.tier; }
  /** Nişanın ve büyü yuvasının çizdiği dolum; bas-bırakta görünmez. */
  get load(): GameView['load'] {
    const { loading } = this.combat; if (!loading || !this.weighty) return null;
    const { load, marks, element } = loading; return Object.assign(this.shown, { slot: element ? ELEMENTS.indexOf(element) : -1, share: load.share, first: marks[0] / marks[1], tier: load.tier, stalled: load.stalled, locked: load.locked });
  }
  /** Bas-bırak sanılamayacak kadar basıldı: beden ağırlaşır, kamera omza iner. Saldırı yüklemesi zaten o andan sonra başlar. */
  private get weighty(): boolean { const { loading } = this.combat; return loading !== null && (loading.key === 'attack' || loading.load.time >= HOLD.from); }

  /** Kare başı: tuşlar, büyüler ve kahramanın duruşu. */
  early(dt: number, enabled: boolean): void {
    const { combat, host: { input, player, vitals, ctx } } = this;
    if (this.enabled && !enabled) this.release();
    this.enabled = enabled;
    if (enabled) this.holdSeal(dt, input.down('seal'));
    combat.weapon = vitals.weapon;
    combat.mana = this.sealing ? SEALS['staff-seal'].mana : vitals.mana;
    combat.early(dt);
    vitals.mana = combat.mana;
    this.sealing = false;
    if (combat.weapon !== vitals.weapon) { vitals.weapon = combat.weapon; player.hold(combat.weapon); ctx.audio.play('weapon_swap'); }
    ELEMENTS.forEach((e, i) => { vitals.cooldowns[i] = 1 - combat.ready(`${vitals.weapon}-${e}`); });
    if (enabled) this.pose(dt);
  }

  /** Yarım kalan her şeyi bırakır: baygınlık, ışınlanma, yeni kayıt. */
  clear(): void { this.release(); this.combat.clear(); }
  /** Yeni oyun ya da kayıt. */
  reset(): void { this.clear(); this.combat.refresh(); this.used = {}; }
  dispose(): void { this.off(); this.combat.dispose(); }

  private release(): void {
    const { player } = this.host;
    this.combat.rest(); this.lock.release();
    this.charge = this.busy = this.vista = this.bound = player.bind = 0;
    this.sealing = false;
    this.stage = -1;
    player.anim.perform(null); player.anim.let('bow_draw');
    player.rig.aiming = player.rig.vast = false;
    player.pace = 1;
    player.face = null;
  }
  /** Yüklerken ağır yürür ve baktığı yere döner; yalnız yay ve hedefsiz nişan kamerayı omza alır; kilitliyken düşmana döner. */
  private pose(dt: number): void {
    const { combat, host: { input, player } } = this, stage = combat.loading ? combat.tier : -1;
    const move = CHARGE_MOVES[combat.weapon], raise = SADDLE_HOLDS[combat.weapon], was = this.saddled, saddled = this.saddled = player.mount.riding, fresh = stage >= 0 && (this.stage < 0 || was !== saddled);
    // Eyerde ağır yük de Büyük Mühür de tek elle, silah kalkık dolar.
    if (raise && saddled && (stage >= 0 || this.charge > 0)) { if (fresh || player.anim.act === null) player.anim.play(raise, true); } else if (raise) player.anim.let(raise);
    if (fresh) { if (move && !saddled) player.anim.perform(move); }
    else if (stage < 0 && this.stage >= 0 && player.anim.move?.startsWith('charge')) player.anim.perform(null);
    // Yay, tuş bırakılana dek gerili kalır; araya giren irkilme bitince yeniden gerilir.
    if (stage >= 0 && combat.weapon === 'bow') { if (player.anim.act === null || (this.stage < 0 && player.anim.act !== 'bow_draw')) player.anim.play('bow_draw', true); } else player.anim.let('bow_draw');
    this.stage = stage;
    this.busy -= dt; this.vista -= dt; this.bound -= dt;
    this.lock.update(dt, input.down('aim')); const { foe } = this.lock;
    const loading = this.weighty, aiming = (input.down('aim') && !foe) || (loading && combat.weapon === 'bow');
    player.rig.aiming = aiming;
    player.rig.vast = this.vista > 0;
    player.pace = this.busy > 0 || this.bound > 0 && player.motion.mode === 'ride' ? this.pace : loading ? (combat.weapon === 'staff' ? CAST.staff : CHARGE.pace) : aiming ? AIM.pace : foe ? LOCK.pace : 1;
    player.bind = this.bound > 0 ? this.tie : loading && (combat.loading!.key !== 'attack' || combat.weapon !== 'bow') ? (combat.loading!.key === 'attack' ? BOUND.heavy : 1) : 0;
    player.face = this.busy > 0 ? Math.atan2(player.position.x - this.aim.x, player.position.z - this.aim.z) : foe ? Math.atan2(player.position.x - foe.position.x, player.position.z - foe.position.z) : aiming || loading ? player.rig.yaw : null;
  }
  /** Dolu mühür basılı tutulunca kalan manayı da yakıp açılır. */
  private holdSeal(dt: number, held: boolean): void {
    const { vitals, allowed } = this.host;
    if (!held) this.spent = false;
    const ready = held && !this.spent && vitals.grand >= 1 && allowed(spellKey(vitals.weapon, null));
    this.charge = ready ? Math.min(1, this.charge + dt / GRAND.hold) : 0;
    if (this.charge < 1) return;
    this.combat.recharge(sealId(vitals.weapon));
    this.spent = this.sealing = true;
    this.charge = 0;
  }
  /** Çıkan büyüye beden uyar: hareket, hamle, yavaşlama ve geniş kadraj. */
  private gesture(id: string, cast: SpellCast): void {
    const { player, vitals } = this.host, row = ROWS[id];
    if (!row?.weapon) return;
    this.aim.copy(cast.target);
    const heavy = isHeld(id) ? HELD_MOVES[row.weapon] : HEAVY_MOVES[id], blow = !row.element && !(id in SEALS), grand = id in SEALS;
    if (heavy && !player.mount.riding) player.anim.perform(heavy); else if (heavy) player.anim.play(SADDLE_BLOWS[row.weapon]!); else player.anim.play(BLOW_MOVES[id] ?? (grand ? 'cast_heavy' : CASTS[row.weapon]));
    this.busy = handBusy(row); const hold = airHold(id, row); if (hold > 0) { this.bound = hold * (this.host.tether ?? BOUND.story); this.tie = blow ? BOUND.heavy : 1; }
    this.pace = row.weapon === 'sword' ? AIM.sword : row.weapon === 'staff' ? CAST.staff : !blow && row.impactAt > CAST.heavyFrom ? CAST.pace : AIM.pace;
    if (row.impactAt > CAST.vistaFrom) this.vista = row.impactAt + CAST.vista;
    if (id === 'bow-plunge') player.motion.push(-cast.dir.x * CHARGE.hopBack, CHARGE.hopUp, -cast.dir.z * CHARGE.hopBack);
    else if (blow && row.weapon === 'sword' && !(id in PLUNGES)) this.lunge(row, id in CHARGED);
    if (blow) return;
    vitals.stir();
    if (grand) vitals.grand = 0; else vitals.charge(GRAND.perCast);
    const key = spellKey(row.weapon, row.element);
    this.used[key] = (this.used[key] ?? 0) + 1;
  }
  /** Kılıç hedefe atılır; yakında kimse yoksa kısa bir adımdır. */
  private lunge(row: Row, strong: boolean): void {
    const { player, ctx } = this.host;
    if (!player.motion.grounded || player.mount.carrying) return;
    way.subVectors(this.aim, player.position).setY(0);
    const gap = Math.min(1, way.length() - LUNGE.stop);
    if (gap <= LUNGE.least) return;
    const near = (['enemy', 'neutral'] as const).some((team) => ctx.combat.query(player.position, row.range + LUNGE.reach, team, around).length > 0), { speed, step } = strong ? CHARGE : LUNGE;
    way.normalize();
    player.motion.surge(way.x, way.z, (near ? speed : step) * gap);
  }
}
