/** Dalışın havası: asılı hazırlık, sonra bedeni saran ışık konisi. `cast.origin` canlıdır; bitince `cancel` söndürür. */
import * as THREE from 'three';
import type { Weapon } from '../../contracts';
import type { Act, Stage } from '../act';
import { TAU, arrow, motes, ramp } from '../kit';
import { charm } from './charms';
import { cone } from './cone';
import { embers, puff, spire } from './flourish';
import { orb } from './orb';
import { toneOf, type Rank } from './palette';
import { ribbonSpec, ribbons, type Ribbons } from './ribbon';
import { sigil } from './sigil';
import { UP } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();
/** Bir karede bundan çok inen beden düşüyor sayılır, m/s */
const FALLING = 6;
/** İz bırakmak için inilen yol, m */
const STEP = 0.6;
/** Bir karede en çok bu kadar iz: takılan karede havuz taşmasın */
const MOST_STEPS = 4;

/** Beden her `STEP` metre indikçe `trail` çağrılır; `drops` düşüş başlayınca bir kez. */
const descent = (a: Act, drops: () => void, trail: (n: number) => void): (dt: number) => boolean => {
  const { origin } = a.cast; let high = origin.y, falling = false, owed = 0, n = 0;
  return (dt) => {
    const sunk = high - origin.y; high = origin.y; if (!falling && dt > 0 && sunk / dt > FALLING) { falling = true; drops(); }
    if (falling) { owed = Math.min(STEP * MOST_STEPS, owed + sunk); for (; owed >= STEP; owed -= STEP) trail(n++); } return falling;
  };
};
const around = (s: number, r: number, out: THREE.Vector3): THREE.Vector3 => out.set(Math.cos(s) * r, 0, Math.sin(s) * r);

/** Işık konisinin boyu, ağzı (m), ucun ayaktan uzaklığı (m) ve açılma süresi (sn) */
interface Blaze { long: number; wide: number; ahead: number }
const OPEN = 0.12;
const COIL = ribbonSpec({ draw: 0.13, hold: 0.05, fade: 0.2, spin: 5 });
/** Bedeni saran iki büyük burgu: yarıçap (m), yükselme (m), en (m), ısı, mürekkep, aralık (sn) */
const COILS = [
  { r: 1.5, rise: 1.2, width: 0.36, heat: 1.1, ink: 0.5, gap: 0.22, turn: 1 },
  { r: 2.1, rise: 1.9, width: 0.62, heat: 0.55, ink: 1, gap: 0.26, turn: -1 },
] as const;
const GATHER = ribbonSpec({ draw: 0.18, hold: 0.02, fade: 0.2, heat: 0.7, ink: 0.4, spin: 3 });
/** Hedefte beliren halkanın yarıçapı; tam açıldığı yükseklik ve yeniden oturtulmadan kayabileceği yol, m */
const MARK = { radius: 4.6, high: 14, slip: 0.8 } as const;
/** Lambanın yeri (m) ve gücü: silahın savrulmadığı yanda durur, yoksa çelik ona değince ekran patlar */
const LAMP = { side: -1.1, ahead: 1.4, high: 1.3, ready: 6, fall: 18 } as const;
/** Yönün yumuşama hızı, 1/sn */
const STEER = 18;

/** Ortak ışık: hazırlıkta içe toplanan kuşaklar, düşüşte koni, burgular, ak uç ve hedefte açılan halka. */
const comet = (a: Act, belts: Ribbons, { long, wide, ahead }: Blaze, mark: number): ((t: number, dt: number, falling: boolean) => void) => {
  const tone = toneOf(a), light = cone(a), tip = orb(a, 'tip'), halo = orb(a, 'halo'), ring = sigil(a, 'chalk', MARK.radius), dust = motes(a), glow = a.lamp(tone.lamp), { rng, cast } = a, way = UP.clone().negate(), last = cast.origin.clone(), at = new THREE.Vector3(Infinity, 0, 0), next = COILS.map(() => 0); let since = -1, draw = 0;
  a.at(0, () => { for (let i = 0; i < 6; i++) { GATHER.center.copy(a.origin).setY(a.origin.y + 1 + rng.range(-0.3, 0.5)); GATHER.x.copy(a.right).addScaledVector(UP, rng.range(-0.4, 0.4)).normalize(); GATHER.y.copy(a.dir).addScaledVector(UP, rng.range(0, 0.7)).normalize(); belts.add(Object.assign(GATHER, { r0: rng.range(2, 2.8), r1: rng.range(0.7, 1), from: i * 2.4, sweep: rng.range(2.6, 4), width: rng.range(0.16, 0.45), delay: i * 0.015 })); } });
  return (t, dt, falling) => {
    belts.keep(); belts.shift.subVectors(cast.origin, a.origin); q.subVectors(cast.origin, last); last.copy(cast.origin); if (falling && since < 0) since = t;
    if (falling && q.lengthSq() > 1e-4) way.lerp(q.normalize(), 1 - Math.exp(-dt * STEER)).normalize();
    const open = falling ? ramp(t - since, 0, OPEN) : 0, flicker = 1 + 0.08 * Math.sin(t * 53) + 0.06 * Math.sin(t * 31), ready = 0.35 * ramp(t, 0, 0.15); p.copy(cast.origin).addScaledVector(way, ahead);
    light.show(p, q.copy(way).negate(), long * (0.35 + 0.65 * open) * flicker, wide * (0.4 + 0.6 * open), open); tip.show(p, 0.7 + 0.75 * open, (ready + open) * flicker, { spin: t * 4, pull: 0.5 });
    q.copy(cast.origin); q.y += 1; halo.show(q, 1.7 + 0.8 * open, ready + 0.35 * open, { pull: -1.1 }); glow.position.copy(cast.origin).addScaledVector(a.right, LAMP.side).addScaledVector(a.dir, LAMP.ahead); glow.position.y += LAMP.high; glow.intensity = LAMP.ready + LAMP.fall * open;
    if (falling) {
      COILS.forEach((c, i) => {
        if (t < next[i]!) return; next[i] = t + c.gap; COIL.center.copy(a.origin); COIL.center.y += 0.75; COIL.x.copy(a.right).addScaledVector(UP, c.turn * rng.range(0.15, 0.4)).normalize(); COIL.y.copy(a.dir).addScaledVector(UP, rng.range(0.7, 1.1)).normalize(); // ön yay ayağın altından geçer: beden açık kalır
         belts.add(Object.assign(COIL, { r0: c.r * 0.9, r1: c.r * rng.range(1.1, 1.35), from: -Math.PI / 2 + rng.range(-0.6, 0.6), sweep: c.turn * rng.range(4, 5.4), rise: c.rise, width: c.width, heat: c.heat, ink: c.ink }));
      });
      embers(a, dust, tone, p, 5, 3.4, 1.4, 0.4);
    }
    const { x, z } = cast.target, high = cast.origin.y - a.ground(x, z); if (Math.hypot(x - at.x, z - at.z) > MARK.slip) { at.set(x, 0, z); ring.place(a.ctx.terrain, x, z, cast.seed); }
    draw = Math.max(draw, falling ? 1 - ramp(high, 1, MARK.high) : 0.1 * ramp(t, 0, 0.2)); ring.show(0.25 + 0.75 * draw, mark * draw * flicker);
  };
};

/** Düşüş ışığına kademenin süsü eklenir; asılı hazırlıkta yarı açıktır. */
const clad = (a: Act, weapon: Weapon, rank: Rank, burn: ReturnType<typeof comet>): typeof burn => { const wear = charm(a, weapon, rank, true); return (t, dt, falling) => { burn(t, dt, falling); wear(t, dt, falling ? 2 : 1); }; };

// --- Kılıç: dar ve uzun, çeliğin ucunda toplanan koni ---

const STREAK = ribbonSpec({ sweep: 0, draw: 0.07, hold: 0.02, fade: 0.26, belly: 0.3 });
/** Bedenin geçtiği yerde havada asılı kalan ışık telleri. */
const streaks = (a: Act, trail: Ribbons, n: number, r: number): void => {
  const { rng, cast } = a; for (let i = 0; i < n; i++) { around(rng.range(0, TAU), r * rng.range(0.6, 1.2), q); STREAK.center.copy(cast.origin).add(q); STREAK.center.y += rng.range(-0.3, 0.8); STREAK.x.copy(UP).addScaledVector(q, 0.16).normalize(); STREAK.y.copy(q).normalize(); trail.add(Object.assign(STREAK, { r0: rng.range(1.4, 3.6), r1: rng.range(-0.1, 0.2), width: rng.range(0.05, 0.2), heat: rng.range(0.2, 1.1), ink: rng.range(0, 0.9) })); }
};
const swordFall = (rank: Rank): Stage => (a) => {
  const { cast } = a, belts = ribbons(a), trail = ribbons(a), burn = clad(a, 'sword', rank, comet(a, belts, { long: 6.4, wide: 2.5, ahead: 0.9 }, 0.55));
  a.at(0, () => a.sound('sword_swing', cast.origin, 0.5, 0, 0.62));
  const step = descent(a, () => { a.sound('sword_swing', cast.origin, 0.6, 0, 0.7); }, () => streaks(a, trail, 2, 1));
  return (t, dt) => burn(t, dt, step(dt));
};

// --- Asa: geniş koni, hedefte açılan tebeşir mührü ---

const HALO = ribbonSpec({ draw: 0.12, hold: 0.06, fade: 0.4, heat: 0.9, ink: 0.3, flat: 0.4, spin: 1.5 });
/** Halkaların arası (adım) ve yarıçapları, m */
const HALO_GAP = 4;
const HALO_SIZES = [1.9, 1.35] as const;
const staffFall = (rank: Rank): Stage => (a) => {
  const { rng, cast } = a, belts = ribbons(a), trail = ribbons(a), burn = clad(a, 'staff', rank, comet(a, belts, { long: 5.4, wide: 3.1, ahead: 0.8 }, 1.1));
  a.at(0, () => a.sound('seal_chalk', cast.origin, 0.9, 0, 0.9));
  const step = descent(a, () => { a.sound('seal_chalk', cast.origin, 0.6, 0, 0.7); }, (n) => {
    streaks(a, trail, 1, 1.2); if (n % HALO_GAP) return; // halkalar havada asılı kalır: beden kendi mühürlerinin içinden düşer
    HALO_SIZES.forEach((size, i) => { HALO.center.copy(cast.origin); HALO.x.copy(a.right).addScaledVector(UP, rng.range(-0.08, 0.08)); HALO.y.copy(a.dir).addScaledVector(UP, rng.range(-0.08, 0.08)); trail.add(Object.assign(HALO, { r0: size * 0.95, r1: size * 1.08, from: rng.range(0, TAU), sweep: (i ? -1 : 1) * rng.range(4.6, 5.8), width: 0.2 - 0.08 * i, delay: i * 0.03 })); });
  });
  return (t, dt) => burn(t, dt, step(dt));
};

// --- Yay: altına ışıklı ok yağdırır ---

/** Bir okun yağdığı çember, m */
const RAIN = 3.4;
const DART = ribbonSpec({ sweep: 0, draw: 0.05, hold: 0.02, fade: 0.2, belly: 0.75 });
/** Okun iki katı: alev kını, ak öz */
const DARTS = [{ width: 0.24, heat: 0.5, ink: 0.6 }, { width: 0.09, heat: 2, ink: 0 }] as const;
const bowFall = (rank: Rank): Stage => (a) => {
  const { rng, cast } = a, belts = ribbons(a), trail = ribbons(a), dust = motes(a), tone = toneOf(a), shaft = arrow(a), burn = clad(a, 'bow', rank, comet(a, belts, { long: 5.6, wide: 2.4, ahead: 0.8 }, 0.55)), down = new THREE.Vector3(), ground = new THREE.Vector3(); let shots = 0;
  a.at(0, () => { a.sound('bow_draw', cast.origin, 1, 0, 1.4); shaft.tint('#ffe2a3'); shaft.object.visible = true; });
  const loose = (): void => {
    around(shots * 2.39996, RAIN * Math.sqrt(rng.range(0.1, 1)), q); p.copy(cast.origin).addScaledVector(q, 0.16).setY(cast.origin.y + 0.5); ground.copy(cast.origin).add(q); ground.y = a.ground(ground.x, ground.z); down.subVectors(ground, p); const len = down.length(); if (len < 1) return; down.divideScalar(len);
    for (const look of DARTS) { DART.center.copy(p); DART.x.copy(down); DART.y.copy(a.right); trail.add(Object.assign(DART, look, { r0: len, r1: 0 })); }
    spire(a, trail, ground, q.normalize(), { tall: 0.9, lean: rng.range(0, 0.6), wide: 0.22, heat: 1.1, ink: 0.3, delay: 0.05 }); embers(a, dust, tone, ground, 6, 4, 1); if (shots % 3 === 0) puff(a, dust, ground, 2, 0.1, 1.6);
    if (shots++ % 2 === 0) { a.sound('bow_loose', cast.origin, 0.45, 0, rng.range(1.1, 1.3)); a.sound('step_wood', ground, 0.4, 0.06, rng.range(1.1, 1.4)); }
  };
  const step = descent(a, () => undefined, (n) => { if (n % 2 === 0) streaks(a, trail, 1, 0.9); loose(); });
  return (t, dt) => { burn(t, dt, step(dt)); shaft.aim(p.copy(cast.origin).setY(cast.origin.y + 0.35), q.copy(UP).negate().addScaledVector(a.dir, 0.1).normalize()); shaft.heat = 0.6 * ramp(t, 0, 0.25); };
};

export { swordFall, staffFall, bowFall };
