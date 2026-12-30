/** Yükleme: tuş basılı kaldıkça sürer, `cancel` söndürür. `cast` canlıdır; oyuncu yürür ve dönerse boya da gelir. */
import * as THREE from 'three';
import type { Combatant, Element, GameContext, SpellInstance } from '../../contracts';
import { strokeSpec, type StrokeSpec } from '../../fx/strokes';
import type { Weapon } from '../../contracts';
import { Act, type Frame, type Stage } from '../act';
import { CHARGED, HOLD } from '../balance';
import { loadOf } from '../hold';
import { TAU, arrow, part } from '../kit';
import { across } from '../spells/bow';
import { aura, type AuraLook, type TierUp } from './aura';
import { charm } from './charms';
import type { Rank } from './palette';
import { ribbonSpec, ribbons } from './ribbon';
import { UP, ink, paint } from './strike';

/** Işık oku elle ucun doğrultusundadır: yaydaki gerçek okun üstüne oturur. */
const along = new THREE.Vector3();
const side = new THREE.Vector3();
const top = new THREE.Vector3();

/** Kademe dolunca: ses ve küçük kamera vuruşu. */
const TIER_SOUND = ['charge_ready', 'charge_full'] as const;
export const tierUp = (a: Act): TierUp => (tier, at) => { a.sound(TIER_SOUND[tier], at, 0.8); a.ctx.cameraFx.punch(tier ? -2.4 : -1.4, 0.18); a.ctx.cameraFx.shake(tier ? 0.12 : 0.06, 0.12); };
/** Süs öne çıktıkça ortak kuşaklar seyrelir */
const DRESS: Record<Rank, AuraLook> = { 1: { stones: true, sparse: 1, ground: 1, snug: 1, glare: 1 }, 2: { stones: true, sparse: 1.25, ground: 1, snug: 0.96, glare: 1 }, 3: { stones: false, sparse: 1.5, ground: 1, snug: 0.94, glare: 0.95 }, 4: { stones: false, sparse: 1.8, ground: 0.6, snug: 0.94, glare: 0.9 } };
const [FIRST, SECOND] = HOLD.tiers.sword.map((t) => t - HOLD.from) as [number, number];

/** Kademenin süsü dolumla büyür: 0 yeni basıldı, 2 tam dolu. */
const adorn = (a: Act, weapon: Weapon, rank: Rank, tiers: readonly [number, number], frame: Frame): Frame => { const wear = charm(a, weapon, rank), read = loadOf(a, tiers); return (t, dt) => { frame(t, dt); const { tier, share } = read(t); wear(t, dt, Math.max(tier, share * 2)); }; };

const whet = (rank: Rank): Stage => (a) => { const { frame } = aura(a, 'sword', [FIRST, SECOND], tierUp(a), DRESS[rank]); a.at(0, () => a.sound('sword_swing', a.cast.origin, 0.35, 0, 0.6)); return adorn(a, 'sword', rank, [FIRST, SECOND], frame); };

/** Yıldızın uçuşa başladığı yer */
export const CROWN = { side: 0.3, ahead: 0.75, high: 1.95 } as const;
const kindle = (rank: Rank): Stage => (a) => { const { frame } = aura(a, 'staff', [FIRST, SECOND], tierUp(a), DRESS[rank]); a.at(0, () => a.sound('seal_chalk', a.cast.origin, 0.6)); return adorn(a, 'staff', rank, [FIRST, SECOND], frame); };

// --- Yay: gerilirken ışık oka dolanır, ikinci kademede okun boyunca burgu olur ---

const [DRAWN, WOUND] = HOLD.tiers.bow;
const COIL_GAP = 0.08;
const COIL = ribbonSpec({ draw: 0.16, hold: 0.03, fade: 0.2, heat: 0.9, ink: 0.2, belly: 0.5 });
const drawBow = (rank: Rank): Stage => (a) => {
  const shaft = arrow(a), belts = ribbons(a), { frame: base, grip } = aura(a, 'bow', [DRAWN, WOUND], tierUp(a), DRESS[rank]), frame = adorn(a, 'bow', rank, [DRAWN, WOUND], base), { rng, cast } = a; let next = 0.1;
  a.at(0, () => { a.sound('bow_draw', cast.origin); a.sound('bow_charge', cast.origin, 0.6, 0.12); shaft.tint('#ffe2a3'); shaft.object.visible = true; });
  return (t, dt) => {
    frame(t, dt);
    for (; next <= t; next += COIL_GAP) { const k = part(next, 0, WOUND); across(cast.dir, side, top); COIL.center.copy(grip.tip).addScaledVector(cast.dir, rng.range(-0.6, 0.3)); COIL.x.copy(side); COIL.y.copy(top); belts.add(Object.assign(COIL, { r0: 0.16 + 0.3 * k, r1: 0.06, from: rng.range(0, TAU), sweep: 4.8, rise: -0.6, width: 0.05 + 0.08 * k })); }
    shaft.aim(grip.tip, along.subVectors(grip.tip, grip.hand).normalize()); shaft.heat = 0.55 * part(t, 0, DRAWN) ** 2 + 0.35 * part(t, DRAWN, WOUND);
  };
};

export const forever = <T extends object>(row: T): T => ({ ...row, impactAt: Infinity, duration: Infinity });
export { whet, kindle, drawBow };

// --- Yüklü vuruşun hedefteki elemente bastığı damga ---

const BRAND_INK: Record<Element, StrokeSpec> = {
  fire: strokeSpec({ ink: new THREE.Color('#b8401c'), edge: ink(2.2, 0.95, 0.3) }), frost: strokeSpec({ ink: new THREE.Color('#3f6fa8'), edge: ink(1.1, 1.6, 2) }),
  wind: strokeSpec({ ink: new THREE.Color('#7d8a4e'), edge: ink(1.3, 1.35, 0.8) }), storm: strokeSpec({ ink: new THREE.Color('#5a3fae'), edge: ink(1.5, 1.1, 2.4) }),
};
const BRAND = { ...CHARGED['sword-arc'], impactAt: Infinity, duration: 0 } as const;
/** Hedefin çevresinde o elementin renginde iki sarmal kapanır: sıradaki tepkime güçlü olacak. */
export const castBrand = (ctx: GameContext, unit: Combatant, element: Element, seed: number): SpellInstance => new Act(ctx, { origin: unit.position, target: unit.position, dir: UP, seed, power: 1 }, `brand-${element}`, BRAND, (a) => {
  const { brush } = paint(a), look = BRAND_INK[element];
  a.at(0, () => {
    a.sound('seal_close', unit.position, 0.6, 0.06, 1.5); look.x.set(1, 0, 0); look.y.set(0, 0, 1);
    for (let i = 0; i < 3; i++) { look.center.copy(unit.position).setY(unit.position.y + unit.height * (0.25 + i * 0.25)); brush.add(Object.assign(look, { r0: unit.radius + 1, r1: unit.radius + 0.3, from: (i / 3) * TAU + a.rng.range(-0.3, 0.3), sweep: i % 2 ? -4.6 : 4.6, rise: 0.3, width: 0.12, delay: 0.05 + i * 0.05, draw: 0.2, hold: 0.12, fade: 0.36, glow: 0.3 })); }
  });
  return () => { brush.shift.subVectors(unit.position, a.origin); };
});
