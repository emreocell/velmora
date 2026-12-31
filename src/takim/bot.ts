/** Sunucunun robotu: sahnesiz bir beden. Yürür, nişan alır, atar ve kaçar; oyuncuyla aynı iletileri aynı hakeme söyler, ayrıcalığı yoktur. */
import { CHASE, SEALS, SPELLS } from '../combat/balance';
import type { Element, Rng, Weapon } from '../contracts';
import { FIELDS, type Field, type Spot } from '../duel/arena/fields';
import { Guide } from '../duel/arena/guide';
import { ROWS } from '../duel/balance';
import { SEAL_FROM } from '../duel/judge';
import { ELEMENTS, MODES, OUTFITS, WEAPONS, type Gear, type Pose, type Triple } from '../duel/protocol';
import { SEAL } from './balance';
import { hunts } from './judge';
import type { ClientMsg } from './protocol';
import { sideOf, type Kind } from './rules';
import type { TeamArena } from './spots';

/** Robotun odadan gördüğü ve odaya söylediği. */
export interface Eyes {
  /** Ayaktaki koltuğun yeri; yoksa null. */ pose(seat: number): Pose | null;
  /** Kendi manası. */ mana(): number;
  readonly people: number;
  /** Söz kabul edildiyse doğru. */ say(m: ClientMsg): boolean;
}
/** Atılmış, daha inmemiş vuruş; kovalayan çember burada da avının altında yürür. */
interface Falling { n: number; id: string; from: Triple; aim: Triple; prey: number; landing: number; next: number; left: number }

/** Düşünme aralığı ve hedef değiştirme arası, sn. */
const THINK = 1 / 20, CHOOSE = 1.2;
/** Yürüyüş: hız (m/s), hıza varma payı ve dönüş (1/sn), düşüş hızı (m/s), kenar payı ve dostla ara (m). */
const WALK = { speed: 6.2, ease: 9, turn: 8, fall: 12, rim: 1.5, apart: 1.8 };
/** Silahın rahat aralığı (m) ve düz vuruşlar arası (sn). */
const APART: Record<Weapon, number> = { sword: 1.9, staff: 10, bow: 13 }, BEAT: Record<Weapon, number> = { sword: 0.42, staff: 0.7, bow: 1.15 };
/** Kılıcı çekme ve bırakma aralığı (m), silahta en az kalış (sn). */
const TRADE = { near: 3.2, far: 7, stay: 3 };
/** Büyüler arası, dolum ve mühür için ek bekleme, sn; güçlü kademenin payı. */
const SPELL = { least: 2, most: 4.6, wind: 0.35, held: 0.75, strong: 0.25, seal: 20 };
/** Nişan hatası: uzaklığın payı ve en azı, m. */
const MISS = { per: 0.055, least: 0.35 };
/** Kaçış: sezme payı, inişten önceki pay (sn), hız (m/s), süre (sn). */
const DODGE = { reflex: 0.35, early: 0.14, speed: 19, seconds: 0.2 };
const SIDE = { least: 0.9, most: 2.4 };
/** Çok vuruşlu etkinin vuruş sayısı; gövdenin payı ve tek kişiyi vuran atışın sınır yarıçapı, m. */
const PULSES = 3, BODY = 0.45, SINGLE = 1.7;
/** Ustalığı dolu büyünün gücü (`combat/mastery` `mightOf(4)`; o dosya sunucuda yüklenemez, eşitliği sınama tutar). */
export const MIGHT = 1.08 ** 3;
/** Robotun atış sayacı oyuncununkilerle karışmaz: aynı koltukta ikisi sırayla oturur. */
const FIRST_SHOT = 5e8;
const GROUND = MODES.indexOf('ground');
const SWINGS = ['sword-1', 'sword-2', 'sword-3'] as const;

export class Bot {
  private readonly field: Field;
  private readonly guide: Guide;
  private readonly p: Triple = [0, 0, 0];
  private vx = 0; private vz = 0; private yaw = 0;
  private at = 0;
  private target = -1; private chooseAt = 0; private clear = true;
  private side = 1; private sideAt = 0;
  private weapon: Weapon; private tradeAt = 0;
  private beatAt = 0; private swing = 0; private spellAt = 0; private sealAt = 0;
  private winding: { id: string; until: number } | null = null;
  private dodgeAt = Infinity; private dashUntil = 0;
  private act = ''; private an = 0; private shots = 0;
  private readonly cools: Record<Element, number> = { fire: 0, frost: 0, wind: 0, storm: 0 };
  private readonly falling: Falling[] = [];
  readonly gear: Gear;
  private readonly seat: number;
  private readonly kind: Kind;
  private readonly rng: Rng;

  constructor(seat: number, arena: TeamArena, kind: Kind, rng: Rng, gear: Gear = botGear(rng)) { this.seat = seat; this.kind = kind; this.rng = rng; this.gear = gear; this.weapon = gear.weapon; this.field = FIELDS[arena]; this.guide = new Guide(this.field); }

  /** Doğuş ya da bir oyuncunun bıraktığı bedeni devralma; `weapon` o an elde olandır. */
  rise(spot: Spot, now: number, weapon: Weapon = this.gear.weapon): void {
    const { p, rng } = this; p[0] = spot.x; p[2] = spot.z; p[1] = this.guide.walls.floor(p[0], p[2], 0); this.yaw = spot.yaw; this.vx = this.vz = 0; this.at = now; this.weapon = weapon; this.target = -1; this.falling.length = 0; this.winding = null; this.dodgeAt = Infinity; this.dashUntil = 0;
    this.chooseAt = 0; this.tradeAt = now + TRADE.stay; this.beatAt = now + rng.range(0.4, 1.2); this.spellAt = now + rng.range(0.8, SPELL.most); this.sealAt = now + SEAL_FROM + rng.range(2, SPELL.seal); for (const e of ELEMENTS) this.cools[e] = 0;
  }
  /** Üstüne gelen büyü: bazen sezer. */
  warned(id: string, t: number): void { const row = ROWS[id]!; if (row.element && this.rng.next() < DODGE.reflex) this.dodgeAt = t + Math.max(0, row.impactAt - DODGE.early); }

  step(now: number, eyes: Eyes): void {
    const dt = now - this.at; if (dt < THINK) return; this.at = now; const step = Math.min(dt, THINK * 2);
    this.land(now, step, eyes); this.choose(now, eyes);
    const foe = this.target < 0 ? null : eyes.pose(this.target);
    this.move(now, step, foe, eyes); if (foe) this.fight(now, foe, eyes);
    const { p, yaw, act, an, winding } = this;
    eyes.say({ k: 'pose', t: now, p: [p[0], p[1], p[2]], v: [this.vx, 0, this.vz], r: [yaw, 0, 0], mode: GROUND, f: Number(now < this.dashUntil), act, an, load: winding ? ROWS[winding.id]!.element ?? '' : '', lt: winding ? Math.max(0, SPELL.wind - (winding.until - now)) : 0 });
  }

  /** En yakın ayaktaki rakip; elindeki hedef küçük farkla bırakılmaz. */
  private choose(now: number, eyes: Eyes): void {
    if (this.target >= 0 && !eyes.pose(this.target)) this.target = -1; if (this.target >= 0 && now < this.chooseAt) return;
    this.chooseAt = now + CHOOSE; let least = Infinity;
    for (let s = 1 - sideOf(this.seat); s < eyes.people; s += 2) { const q = eyes.pose(s)?.p; if (!q) continue; const far = Math.hypot(q[0] - this.p[0], q[2] - this.p[2]) - (s === this.target ? 3 : 0); if (far < least) { least = far; this.target = s; } }
  }
  private move(now: number, dt: number, foe: Pose | null, eyes: Eyes): void {
    const { p, field, guide, rng } = this;
    if (now > this.sideAt) { this.side = rng.next() < 0.5 ? -1 : 1; this.sideAt = now + rng.range(SIDE.least, SIDE.most); }
    if (now >= this.dodgeAt) { this.dodgeAt = Infinity; this.dashUntil = now + DODGE.seconds; eyes.say({ k: 'dodge', t: now, roll: false }); }
    const ring = this.kind === 'muhur', out = Math.hypot(p[0], p[2]), hold = ring && out > SEAL.radius * 0.7, gx = hold || !foe ? 0 : foe.p[0], gz = hold || !foe ? 0 : foe.p[2];
    let x = gx - p[0], z = gz - p[2]; const far = Math.hypot(x, z) || 1; x /= far; z /= far;
    const want = hold || !foe ? 0 : APART[this.weapon], ahead = hold || !foe ? Number(far > 2) : ring ? 0 : far > want + 1 || !this.clear ? 1 : far < want - 3 ? -0.8 : 0, across = hold ? 0.15 : 0.75;
    let wx = x * ahead - z * this.side * across, wz = z * ahead + x * this.side * across;
    if (ahead > 0 && field.solids.length) { const way = guide.toward(p, [gx, p[1], gz], now); if (way !== null) { wx = Math.cos(way); wz = Math.sin(way); } }
    for (let s = sideOf(this.seat); s < eyes.people; s += 2) { const q = s === this.seat ? null : eyes.pose(s)?.p; if (!q) continue; const u = p[0] - q[0], v = p[2] - q[2], near = Math.hypot(u, v); if (near < WALK.apart && near > 0) { wx += u / near; wz += v / near; } }
    const len = Math.hypot(wx, wz), dash = now < this.dashUntil, speed = dash ? DODGE.speed : WALK.speed * Math.min(1, len), k = dash ? 1 : Math.min(1, WALK.ease * dt); if (len > 0) { wx /= len; wz /= len; }
    if (dash && foe) { wx = -z * this.side; wz = x * this.side; }
    this.vx += (wx * speed - this.vx) * k; this.vz += (wz * speed - this.vz) * k;
    let nx = p[0] + this.vx * dt, nz = p[2] + this.vz * dt; const edge = field.radius - WALK.rim, away = Math.hypot(nx, nz); if (away > edge) { nx *= edge / away; nz *= edge / away; this.side = -this.side; this.sideAt = now + SIDE.least; }
    if (field.solids.length && !guide.free(p, Math.atan2(nz - p[2], nx - p[0]), Math.max(0.4, Math.hypot(nx - p[0], nz - p[2])))) { this.vx = this.vz = 0; this.side = -this.side; this.sideAt = now + SIDE.least; nx = p[0]; nz = p[2]; }
    p[0] = nx; p[2] = nz; p[1] = Math.max(guide.walls.floor(nx, nz, p[1]), p[1] - WALK.fall * dt);
    const to = foe ? Math.atan2(p[0] - foe.p[0], p[2] - foe.p[2]) : Math.atan2(-this.vx, -this.vz), turn = Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)); this.yaw += turn * Math.min(1, WALK.turn * dt);
  }

  private fight(now: number, foe: Pose, eyes: Eyes): void {
    const { p, rng } = this, d = Math.hypot(foe.p[0] - p[0], foe.p[2] - p[2]); this.clear = this.guide.sees(p, foe.p);
    if (this.winding) { if (now >= this.winding.until) { const { id } = this.winding; this.winding = null; this.throw(id, now, foe, eyes); this.spellAt = now + rng.range(SPELL.least, SPELL.most); } return; }
    if (now > this.tradeAt) { const near = this.weapon === 'sword', next = !near && d < TRADE.near ? 'sword' : near && d > TRADE.far ? (this.gear.weapon === 'sword' ? this.gear.spare : this.gear.weapon) : this.weapon; if (next !== this.weapon) { this.tradeAt = now + TRADE.stay; if (eyes.say({ k: 'swap', weapon: next, t: now })) this.weapon = next; return; } }
    if (!this.clear) return;
    const { weapon } = this; if (now > this.sealAt && d < SEALS[`${weapon}-seal`].range * 0.8) { this.sealAt = Infinity; this.throw(`${weapon}-seal`, now, foe, eyes); this.beatAt = now + 1.5; return; }
    if (now > this.spellAt) { const e = ELEMENTS[Math.floor(rng.next() * ELEMENTS.length)]!, base = `${weapon}-${e}` as const, strong = rng.next() < SPELL.strong, id = strong ? `${base}-1` : base; if (now > this.cools[e] && eyes.mana() > ROWS[id]!.mana && d < SPELLS[base].range * 0.9) { this.winding = { id, until: now + (strong ? SPELL.held : SPELL.wind) }; return; } this.spellAt = now + 0.4; }
    if (now < this.beatAt) return; this.beatAt = now + BEAT[weapon] * rng.range(0.9, 1.25);
    if (weapon === 'sword') { if (d < ROWS['sword-1']!.range + BODY) { this.throw(SWINGS[this.swing]!, now, foe, eyes); this.swing = (this.swing + 1) % SWINGS.length; } } else this.throw(`${weapon}-shot`, now, foe, eyes);
  }
  private throw(id: string, now: number, foe: Pose, eyes: Eyes): void {
    const { p, rng } = this, row = ROWS[id]!, d = Math.hypot(foe.p[0] - p[0], foe.p[2] - p[2]), circle = hunts(id), miss = circle ? 0 : Math.max(MISS.least, d * MISS.per), a = rng.range(0, Math.PI * 2), off = miss * Math.sqrt(rng.next()), lead = circle ? 0 : row.impactAt;
    const aim: Triple = [foe.p[0] + foe.v[0] * lead + Math.cos(a) * off, foe.p[1], foe.p[2] + foe.v[2] * lead + Math.sin(a) * off], x = aim[0] - p[0], y = aim[1] - p[1], z = aim[2] - p[2], len = Math.hypot(x, y, z) || 1, n = FIRST_SHOT + ++this.shots;
    if (!eyes.say({ k: 'cast', n, id, seed: Math.floor(rng.next() * 1e9), o: [p[0], p[1], p[2]], a: aim, d: [x / len, y / len, z / len], pw: row.element ? MIGHT : 1, t: now, ...(circle && { lag: 0 }) })) return;
    if (row.element) this.cools[row.element] = now + row.cooldown; this.act = row.weapon === 'bow' ? 'bow_release' : row.weapon === 'staff' ? (row.element ? 'cast_heavy' : 'cast_light') : `sword_${this.swing + 1}`; this.an++;
    const many = circle && (row.element === 'wind' || row.element === 'storm'), landing = now + row.impactAt; this.falling.push({ n, id, from: [p[0], p[1], p[2]], aim: [aim[0], aim[1], aim[2]], prey: circle ? this.target : -1, landing, next: landing, left: many ? PULSES : 1 });
  }
  /** İnen vuruşlar: robot da değdiğini kendisi ölçer, hakem yeniden bakar. */
  private land(now: number, dt: number, eyes: Eyes): void {
    for (let i = 0; i < this.falling.length; i++) {
      const f = this.falling[i]!, row = ROWS[f.id]!, q = f.prey < 0 ? undefined : eyes.pose(f.prey)?.p;
      if (q && now < f.landing + dt) { const x = q[0] - f.aim[0], z = q[2] - f.aim[2], far = Math.hypot(x, z), k = far > 0 ? Math.min(1, (CHASE.pace * dt) / far) : 0; f.aim[0] += x * k; f.aim[2] += z * k; f.aim[1] = q[1]; }
      if (now < f.next) continue;
      const total = f.id in SEALS || !hunts(f.id) || !(row.element === 'wind' || row.element === 'storm') ? 1 : PULSES; this.touch(f, 1 / total, now, eyes);
      if (--f.left > 0) f.next = now + (row.duration - row.impactAt) / PULSES; else this.falling.splice(i--, 1);
    }
  }
  private touch(f: Falling, share: number, now: number, eyes: Eyes): void {
    const row = ROWS[f.id]!, wide = row.radius + BODY, single = row.radius < SINGLE; let nearest = -1, least = Infinity;
    for (let s = 1 - sideOf(this.seat); s < eyes.people; s += 2) {
      const q = eyes.pose(s)?.p; if (!q) continue; const near = Math.hypot(q[0] - f.aim[0], q[2] - f.aim[2]), mine = Math.hypot(q[0] - this.p[0], q[2] - this.p[2]);
      if (!(row.weapon === 'sword' ? mine <= row.range + BODY : near <= wide || (single && offLine(q, f.from, f.aim) <= wide))) continue;
      if (!single && row.weapon !== 'sword') { eyes.say({ k: 'claim', n: f.n, seat: s, share, t: now }); continue; }
      if (mine < least) { least = mine; nearest = s; }
    }
    if (nearest >= 0) eyes.say({ k: 'claim', n: f.n, seat: nearest, share, t: now });
  }
}

/** Noktanın yerdeki çizgiye uzaklığı, m. */
function offLine(p: Triple, a: Triple, b: Triple): number {
  const x = b[0] - a[0], z = b[2] - a[2], len = x * x + z * z, k = len > 0 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * x + (p[2] - a[2]) * z) / len)) : 0; return Math.hypot(p[0] - a[0] - x * k, p[2] - a[2] - z * k);
}
const one = <T>(rng: Rng, list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]!;
export function botGear(rng: Rng): Gear { const weapon = one(rng, WEAPONS); return { weapon, spare: one(rng, WEAPONS.filter((w) => w !== weapon)), element: one(rng, ELEMENTS), outfit: one(rng, OUTFITS) }; }
