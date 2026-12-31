/** Bir oyuncunun sunucudaki hesabı: mana, bekleme, atışlar, yer geçmişi ve kaçınmalar. Bildirilen her şey buradan geçer. */
import { CHASE, ELEMENTS, MANA, REACTION_REST, REACTION_WINDOW, airHold, baseOf, carries } from '../combat/balance';
import type { Element, Weapon } from '../contracts';
import { FIELDS } from './arena/fields';
import { BURST, EYE, wallsOf, type Walls } from './arena/walls';
import { DODGE, HOLD_LEAST, LIMITS, ROWS, SWAP_REST, WIND_HUNT, isPlunge, isReaction, isTop, mostShare } from './balance';
import { MAX_LAG, MODES, type Cast, type Gear, type Pose, type Triple } from './protocol';
import { USUAL, kitOf, type Terms } from './terms';

/** Hoşgörü payları: ağ oynaması ve ara değerleme dürüst oyuncuyu cezalandırmasın. */
const SLACK = { time: 0.12, back: 0.45, ahead: 0.08, mana: 6, origin: 4.5, aim: 4, hit: 2.8, early: 0.1, share: 1.12, lift: 2 } as const;
/** Sahnenin son vuruşu, etki süresinden bu kadar sonra da gelebilir, sn. */
const TAIL = 3.5;
/** Vurulan için geriye bakılan yer geçmişi: ara değerleme ve iki yolun gecikmesi, sn. */
const REWIND = 0.6, PLUNGE_HISTORY = 1.6;
/** Sipere giren bu kadar sonra güvendedir: geç gelen vuruş duvarın ardını bulmaz, sn. */
const SIGHT = 0.4;
const KEEP = Math.max(...Object.values(ROWS).filter(r => r.weapon === 'staff' && r.element).map(r => r.duration)) + TAIL + MAX_LAG + SLACK.back;
/** Yerdeki izden doğan tepkimede ötekinin yaşı, sn. */
const GROUND_MEMORY = 20;
/** Büyük Mühür raundun bu anından sonra ve bir kez açılır, sn. */
export const SEAL_FROM = 25;
/** Koşu, uçuş ve büyüyle kayma dahil en yüksek hız, m/s; büyüyle ışınlanma ayrıca tanınır. */
const TOP_SPEED = 42, BLINK = 17;
/** Büyüye bağlı uçan beden: eski hızın sönerken aldığı yol (sn), bağlı hız (m/s), kaçış başına ve her durumda tanınan pay (m). */
const LEASH = { fade: 0.3, pace: 7, dodge: 5, slack: 3 } as const;
/** Uçuş kapalıyken zıplayan bedenin sınırları: en yüksek yer (m), ayağın yerden kesildiği yükseklik (m) ve en uzun hava süresi (sn). */
const LEAP = { high: 4.5, off: 0.6, seconds: 2.2, plunge: 1.4 } as const;
/** Peş peşe gelen değişimlerden en çok bu kadarı birden kabul edilir: hat takılınca dürüst olanlar yığılır. */
const SWAPS = 3;
const RIDE = MODES.indexOf('ride');
/** Bulutun yüzünden bu kadar aşağısı düşmektir (m); taşınan yeniden sayılmaz (sn). */
const FALL = { sunk: 0.4, every: 3.2 } as const;
/** Yerde kendi elementinden başka kalan izler: yıldırım yakar ve yarar, ateş yarar; silah yarar; tepkime yanık, buz ve cam bırakır. */
const STAINS: Record<Element, readonly Element[]> = { fire: ['wind'], frost: [], wind: [], storm: ['fire', 'wind'] }, SCARS: readonly Element[] = ['wind'], REMAINS: readonly Element[] = ['fire', 'frost', 'storm'];

export interface Shot { cast: Cast; at: number; late: number; spent: number; hits: number }
/** Kalabalıkta bir vuruş: payın düşüldüğü kese ve çemberin kovaladığı beden (`null` kimse; verilmezse vurulanın kendisi). */
export interface Among { purse: { spent: number }; prey?: Judge | null }
const flat = (a: Triple, b: Triple): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** Noktanın yerdeki çizgiye uzaklığı. */
const offLine = (p: Triple, from: Triple, to: Triple): number => {
  const x = to[0] - from[0], z = to[2] - from[2], len = x * x + z * z, k = len > 0 ? Math.min(1, Math.max(0, ((p[0] - from[0]) * x + (p[2] - from[2]) * z) / len)) : 0;
  return Math.hypot(p[0] - from[0] - x * k, p[2] - from[2] - z * k);
};

export class Judge {
  gear: Gear;
  mana: number = MANA.max;
  readonly shots = new Map<number, Shot>();
  private readonly cools = new Map<string, number>();
  private readonly casts: { element: Element; t: number }[] = [];
  /** Her elementin izini yerde en son bıraktığı an. */ private readonly stains = new Map<Element, number>();
  private readonly path: Pose[] = [];
  private readonly dodges: { t: number; seconds: number }[] = [];
  private manaAt = 0;
  private lastCast = -Infinity;
  private lastTop = -Infinity;
  private lastPlunge = -Infinity;
  /** Eldeki silahın geçmişi; sonuncusu eldekidir. */ private readonly arms: { weapon: Weapon; t: number }[] = [];
  private swaps: number = SWAPS;
  private swapAt = 0;
  /** Bedeni taşıyan son büyü ve süren bağ. */ private lastCarry = -Infinity;
  private leash: { from: Triple; t: number; until: number; speed: number } | null = null;
  /** Ayağın yerden kesildiği an. */ private offAt = Infinity;
  /** Buluta son düşüş. */ private fellAt = -Infinity;
  private readonly terms: Terms;
  private readonly walls: Walls;
  private readonly kit: readonly Weapon[];
  private began = 0;
  private sealed = false;
  /** Son kabul edilen atışın sırası; eskisi bir daha sayılmaz. */ private topShot = -1;
  constructor(gear: Gear, terms: Terms = USUAL) { this.gear = gear; this.terms = terms; this.walls = wallsOf(terms.arena); this.kit = kitOf(gear, terms); this.arms.push({ weapon: gear.weapon, t: -Infinity }); }

  get pose(): Pose | null { return this.path.at(-1) ?? null; }
  /** O andaki ya da hemen önceki yer. */
  poseAt(t: number): Pose | null { let i = this.path.length - 1; while (i > 0 && this.path[i]!.t > t) i--; return this.path[i] ?? null; }
  /** Eldeki silah. */ get weapon(): Weapon { return this.arms.at(-1)!.weapon; }

  /** Raunt ya da duraklamadan sonra dövüş başlar. */
  begin(now: number, fresh: boolean): void {
    this.manaAt = now; this.shots.clear(); this.dodges.length = 0; this.path.length = 0; this.leash = null; this.offAt = Infinity;
    if (!fresh) return;
    this.mana = MANA.max; this.cools.clear(); this.casts.length = 0; this.stains.clear(); this.began = now; this.sealed = false;
    this.lastCast = this.lastTop = this.lastPlunge = this.lastCarry = -Infinity; this.arms.length = 0; this.arms.push({ weapon: this.gear.weapon, t: -Infinity }); this.swaps = SWAPS;
  }
  /** İstemcinin söylediği an, dürüst bir ağın izin verdiği aralığa çekilir. */
  when(t: number, now: number): number { return Math.min(now + SLACK.ahead, Math.max(now - SLACK.back, t)); }

  /** Yer bildirimi; olmayacak hızda bir sıçrama kabul edilmez. */
  place(p: Pose, now: number): boolean {
    const t = this.when(p.t, now), last = this.pose; if (last && t <= last.t) return false;
    if (last) { const most = TOP_SPEED * (t - last.t) + (this.lastCarry > t - 1 ? BLINK : 0) + SLACK.lift; if (flat(p.p, last.p) > most) return false; }
    if (!this.reachable(p, t)) return false;
    this.path.push({ ...p, t }); while (this.path.length > 1 && this.path[0]!.t < t - KEEP) this.path.shift();
    return true;
  }

  /** Son bildirilen yer bulutun içinde mi: her düşüş bir kez sayılır. */
  fell(): boolean {
    const { pose } = this, cloud = FIELDS[this.terms.arena].sky?.cloud; if (cloud === undefined || !pose || pose.mode === RIDE || pose.p[1] > cloud - FALL.sunk || pose.t - this.fellAt < FALL.every) return false;
    this.fellAt = pose.t; return true;
  }

  /** Bağlıyken kaçamaz; uçuşun kapalı olduğu odada uçamaz ve havada asılı kalamaz. */
  private reachable(p: Pose, t: number): boolean {
    const { leash } = this;
    if (leash && t > leash.until) this.leash = null;
    else if (leash) { const fled = this.dodges.filter((d) => d.t > leash.t - SLACK.time).length; if (flat(p.p, leash.from) > leash.speed * LEASH.fade + LEASH.pace * (t - leash.t) + LEASH.dodge * fled + LEASH.slack) return false; }
    if (this.terms.fly) return true;
    const high = p.p[1] - this.walls.floor(p.p[0], p.p[2], p.p[1]), off = high > LEAP.off; if (!off) this.offAt = Infinity; else if (this.offAt === Infinity) this.offAt = t;
    return p.mode !== RIDE && high <= LEAP.high && t - this.offAt <= LEAP.seconds;
  }

  /** Silah değişimi: maça getirilenlerden biri ve insan hızında. */
  swap(weapon: Weapon, t: number, now: number): boolean {
    this.swaps = Math.min(SWAPS, this.swaps + (now - this.swapAt) / (SWAP_REST - SLACK.time / 2)); this.swapAt = now;
    if (!this.kit.includes(weapon) || weapon === this.weapon || this.swaps < 1) return false;
    this.swaps--; this.arms.push({ weapon, t: this.when(t, now) }); if (this.arms.length > SWAPS + 1) this.arms.shift(); return true;
  }
  /** O sıralarda bu silah elde miydi; değişimin iki yanında küçük bir pay vardır. */
  private wielded(weapon: Weapon, t: number): boolean { return this.arms.some((a, i) => a.weapon === weapon && t >= a.t - SLACK.time && t <= (this.arms[i + 1]?.t ?? Infinity) + SLACK.time); }

  dodge(t: number, roll: boolean, now: number): void {
    const at = this.when(t, now), last = this.dodges.at(-1); if (last && at - last.t < DODGE.every - SLACK.time) return;
    this.dodges.push({ t: at, seconds: roll ? DODGE.roll : DODGE.seconds }); if (this.dodges.length > 8) this.dodges.shift();
  }
  /** Asa kaçıştan etkilenmez. Öteki silahların bozulan atışı artık vuramaz. */
  drop(n: number, t: number, now: number): boolean {
    const shot = this.shots.get(n), row = shot && ROWS[shot.cast.id]!; if (!row || row.weapon === 'staff' || shot.hits || this.when(t, now) > shot.cast.t + row.impactAt + SLACK.time) return false;
    this.mana = Math.min(MANA.max, this.mana + row.mana); return this.shots.delete(n);
  }
  /** O anda bu oyuncunun ekranında kaçınma sürüyor muydu. */
  dodged(t: number): boolean { return this.dodges.some((d) => t >= d.t - 0.02 && t <= d.t + d.seconds + 0.04); }

  /** Atış kurallara uyuyorsa hesaba işlenir; dönen değer iletilecek atıştır. Dolu mühür kalan manayı yakıp açılır, yetmesi gerekmez. */
  cast(c: Cast, now: number, ...others: (Judge | undefined)[]): Shot | null {
    const row = ROWS[c.id]!, t = this.when(c.t, now), key = baseOf(c.id), here = this.pose, lift = this.terms.fly ? SLACK.lift : LEAP.plunge, reaction = isReaction(c.id), seal = c.id.endsWith('-seal');
    if (c.n <= this.topShot) return null;
    this.pour(t);
    if (!reaction && !this.wielded(row.weapon!, t)) return null;
    if (t < (this.cools.get(key) ?? -Infinity) - SLACK.time || (!seal && this.mana + SLACK.mana < row.mana)) return null;
    if (!here || (!reaction && Math.hypot(c.o[0] - here.p[0], c.o[1] - here.p[1], c.o[2] - here.p[2]) > SLACK.origin + (t - here.t) * TOP_SPEED)) return null;
    if (flat(c.o, c.a) > row.range + SLACK.aim + (reaction ? 100 : 0)) return null;
    if (reaction && !this.met(c.id, t, others)) return null;
    if (isTop(c.id) && (t - this.lastTop < this.topRest(row.element!) - SLACK.time || t - this.lastCast < HOLD_LEAST[2] - 0.62)) return null;
    if (isPlunge(c.id) && (t - this.lastPlunge < LIMITS.plungeRest - 1 || !this.path.some((p) => p.t >= here.t - PLUNGE_HISTORY && (p.p[1] - here.p[1] > lift || p.p[1] - this.walls.floor(p.p[0], p.p[2], p.p[1]) > lift)))) return null;
    if (seal) { if (this.sealed || t - this.began < SEAL_FROM - SLACK.time) return null; this.sealed = true; }
    this.mana = Math.max(0, this.mana - row.mana);
    this.topShot = c.n; this.cools.set(key, t + (reaction ? REACTION_REST : row.cooldown));
    if (carries(c.id)) { this.lastCarry = t; this.leash = null; } else if (!reaction && here.mode === RIDE) this.tie(airHold(c.id, row), here, t);
    if (!reaction) { this.lastCast = t; if (isTop(c.id)) this.lastTop = t; if (isPlunge(c.id)) this.lastPlunge = t; if (row.element) { this.casts.push({ element: row.element, t }); if (this.casts.length > 16) this.casts.shift(); } }
    for (const e of reaction ? REMAINS : row.element ? STAINS[row.element] : SCARS) this.stains.set(e, t);
    const shot: Shot = { cast: { ...c, t }, at: now, late: 0, spent: 0, hits: 0 };
    this.shots.set(c.n, shot);
    for (const [n, s] of this.shots) if (t - s.cast.t > ROWS[s.cast.id]!.duration + TAIL + 1) this.shots.delete(n);
    return shot;
  }
  private tie(seconds: number, here: Pose, t: number): void {
    if (seconds <= 0) return; let i = this.path.length - 1; while (i > 0 && this.path[i]!.t > here.t - SLACK.time) i--;
    const before = this.path[i]!, gap = here.t - before.t;
    this.leash = { from: here.p, t: here.t, until: t + seconds, speed: gap > 0 ? Math.min(TOP_SPEED, flat(here.p, before.p) / gap) : TOP_SPEED };
  }
  /** Baş elementin ikinci kademesi daha sık gelir. */
  topRest(element: Element): number { return topRest(this.gear, element); }

  /** Vuruş bildirimi olabilir mi: an, pay ve vurulanın o sıralardaki yeri. Sayılan payı verir, olmazsa 0. */
  claim(n: number, share: number, at: number, rival: Judge, now: number, among?: Among): number {
    const shot = this.shots.get(n); if (!shot) return 0;
    const purse = among?.purse ?? shot, prey = among?.prey === undefined ? rival : among.prey;
    const { cast } = shot, row = ROWS[cast.id]!, t = this.when(at, now), most = mostShare(cast.id) * SLACK.share, left = most - purse.spent;
    if (left <= 0.005 || t < cast.t + row.impactAt - SLACK.early || t > cast.t + row.duration + TAIL) return 0;
    if (!this.touches(cast, rival.path, t, prey && prey.path)) return 0;
    const counted = Math.min(left, share); purse.spent += counted; shot.hits++;
    if (!row.element && row.weapon) { this.pour(t); this.mana = Math.min(MANA.max, this.mana + MANA.perHit); }
    return counted;
  }

  private touches(cast: Cast, path: Pose[], t: number, hunted: Pose[] | null): boolean {
    const { id, o, a } = cast;
    const row = ROWS[id]!, wide = row.radius * (isPlunge(id) ? 1.6 : 1) + SLACK.hit;
    if (row.weapon === 'staff' && row.element) return this.circle(cast, path, t, wide, hunted);
    const mine = this.pose, eyes = this.eyes(cast);
    return path.some(({ p, t: at }) => at > t - (this.walls.bare ? REWIND : SIGHT) && eyes.some((e) => this.walls.sees(e, p)) && (flat(p, a) <= wide || offLine(p, o, a) <= Math.min(wide, 6)
      || (row.weapon === 'sword' && !!mine && flat(p, mine.p) <= row.range + SLACK.hit)));
  }

  /** Atışın bedeni gördüğü yerler: atıldığı el, kılıçta şimdiki yer ve duvarın berisindeyse patladığı nokta. */
  private eyes({ id, o, a }: Cast): Triple[] {
    const hand: Triple = [o[0], o[1] + EYE, o[2]], out = [hand], mine = this.pose; if (this.walls.bare) return out;
    if (ROWS[id]!.weapon === 'sword' && mine) out.push([mine.p[0], mine.p[1] + EYE, mine.p[2]]);
    if (this.walls.open(hand, a[0], a[1] + BURST, a[2]) === 1) out.push([a[0], a[1] + BURST, a[2]]); return out;
  }
  /** Atanın gördüğü yolu yeniden yürütür. İnişten sonra yankılar aynı merkezde kalır. `hunted` kovalanan, `victim` vurulan bedenin yoludur; düelloda ikisi birdir. */
  private circle(cast: Cast, victim: Pose[], t: number, wide: number, hunted: Pose[] | null): boolean {
    const path = hunted ?? victim, row = ROWS[cast.id]!, lag = cast.lag ?? 0, start = cast.t - lag, landing = start + row.impactAt;
    let end = landing, x = cast.a[0], z = cast.a[2], at = start, dx = 0, dz = 0, lost = !hunted;
    let i = 0; while (i + 1 < path.length && path[i + 1]!.t <= start) i++;
    const first = path[i]; if (!first) return false;
    const { walls } = this, hand: Triple = [cast.o[0], cast.o[1] + EYE, cast.o[2]], clear = walls.open(hand, x, cast.a[1] + BURST, z); x = hand[0] + (x - hand[0]) * clear; z = hand[2] + (z - hand[2]) * clear;
    if (cast.free && hunted) {
      dx = x - first.p[0]; dz = z - first.p[2];
      lost = Math.hypot(dx, dz) > wide;
    }
    for (let j = 0; i < path.length; i++) {
      const sample = path[i]!, p = sample.p;
      if (sample.t > t - lag) break;
      if (!lost && at < end) {
        const u = p[0] + dx - x, v = p[2] + dz - z, far = Math.hypot(u, v);
        const until = Math.max(at, Math.min(sample.t, end));
        if (far > CHASE.lose) lost = true;
        else if (far > 0) {
          const step = Math.min(1, CHASE.pace * (until - at) / far), k = step * walls.glide(x, z, x + u * step, z + v * step);
          x += u * k; z += v * k;
        }
        at = until;
        if (at === landing && row.element === 'wind' && Math.hypot(p[0] - x, p[2] - z) > row.radius) end = start + WIND_HUNT;
      }
      while (j + 1 < victim.length && victim[j + 1]!.t <= sample.t) j++;
      const q = victim === path ? p : victim[j]?.p; if (!q) return false;
      if (sample.t > t - (walls.bare ? REWIND : SIGHT) && Math.hypot(q[0] - x, q[2] - z) <= wide && walls.sees([x, walls.ground(x, z) + BURST, z], q)) return true;
    }
    return false;
  }
  /** Son elementi atan getirir; ötekinin izi yerde kalmıştır ve başkasının da olabilir. */
  private met(id: string, t: number, others: readonly (Judge | undefined)[]): boolean {
    const [a, b] = id.split('-') as [Element, Element], late = (last: Element, first: Element): boolean => this.age(last, t) < REACTION_WINDOW + TAIL && Math.min(this.trace(first, t), ...others.map((o) => o?.trace(first, t) ?? Infinity)) < GROUND_MEMORY;
    return ELEMENTS.includes(a) && ELEMENTS.includes(b) && (late(a, b) || late(b, a));
  }
  private age(e: Element, t: number): number { return Math.min(Infinity, ...this.casts.filter((c) => c.element === e).map((c) => t - c.t)); }
  /** Element yerde ne zamandır duruyor olabilir. */
  private trace(e: Element, t: number): number { return Math.min(this.age(e, t), t - (this.stains.get(e) ?? -Infinity)); }
  private pour(t: number): void { if (t <= this.manaAt) return; this.mana = Math.min(MANA.max, this.mana + (t - this.manaAt) * MANA.perSecond); this.manaAt = t; }
}

/** İkinci kademenin beklemesi: baş elementte kısa, ötekilerde yarı katı uzun. İstemci de bunu kullanır. */
export const topRest = (gear: Gear, element: Element): number => LIMITS.topRest * (gear.element === element ? 1 : 1.5);
