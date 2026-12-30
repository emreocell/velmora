/** Kendi sahnesi yazılmamış kademelerin ortak yolu: var olan büyü büyür, üstüne elementin dalgası biner. Üst yetenekte dalga çifttir. */
import * as THREE from 'three';
import type { Act, Stage } from '../../act';
import { HELD_TIERS, type HeldTier, type SpellId } from '../../balance';
import { ribbonSpec, ribbons } from '../../attacks/ribbon';
import { aim } from '../bow';
import { enlarge } from './enlarge';
import { loose } from './loose';
import { waves, type Wave } from './waves';

/** İkinci dalga birinciden bu kadar sonra ve daha geniş açılır */
const ECHO = 0.17;
const SPAN = { single: 0.95, first: 0.7, second: 1.08 } as const;
/** Etkisi `impactAt`ten sonra patlayan büyülerde dalganın gecikmesi, sn: iğnenin fitili, kuyunun bırakışı */
const LATE: Partial<Record<SpellId, number>> = { 'bow-fire': 1, 'staff-wind': 1.97 };
/** Yalnız önü tarayan büyüler; ötekiler çepeçevre açılır, rad */
const SPREAD: Partial<Record<SpellId, number>> = { 'sword-fire': 1.75 };
/** İnce oklarda dalga etki alanından geniştir, yoksa uzaktan seçilmez, m */
const LEAST = 3.2;
/** Üst okun dalgası daha da geniştir: uzaktadır, göze yaklaşmaz */
const FAR_LEAST = 5.4;

/** Dalganın merkezi: yakın büyüde büyücü, adımda yolun sonu, ötekilerde hedef. */
export const heart = (a: Act, id: SpellId): THREE.Vector3 => {
  if (id === 'sword-fire' || id === 'sword-wind') return a.origin.clone().setY(a.ground(a.origin.x, a.origin.z)); if (a.num.weapon === 'bow') return aim(a).to;
  if (id === 'sword-frost') { const chest = a.origin.clone(); chest.y += 0.9; return a.spot(Math.max(1.5, a.reach(chest, a.dir, a.num.range + 0.6) - 0.6), 0, new THREE.Vector3()); }
  if (a.num.weapon === 'staff') return a.target; const at = a.target.clone(); at.y = Math.max(a.ground(at.x, at.z), id === 'sword-storm' ? at.y : -Infinity); return at;
};
export const plan = (a: Act, id: SpellId, tier: HeldTier): Wave[] => {
  const center = heart(a, id), radius = Math.max(tier === 2 && a.num.weapon === 'bow' ? FAR_LEAST : LEAST, a.num.radius), at = a.num.impactAt + (LATE[id] ?? 0), spread = SPREAD[id] ?? Math.PI;
  return tier === 1 ? [{ at, center, radius: radius * SPAN.single, power: 0.6, spread }] : [{ at, center, radius: radius * SPAN.first, power: 0.7, spread }, { at: at + ECHO, center, radius: radius * SPAN.second, power: 1, spread }];
};

/** Okun ardında kalan kuşaklar: çizgi uzaktan da okunur. */
const TRAIL = ribbonSpec({ sweep: 0, draw: 0.1, hold: 0.06, fade: 0.5, ink: 0.4, heat: 0.95, belly: 0.75 });
const TRAILS = 5;
const comet = (a: Act, tier: HeldTier): void => {
  const belts = ribbons(a), shot = aim(a), { rng } = a, side = new THREE.Vector3().crossVectors(shot.way, a.right).normalize();
  a.at(Math.max(0, a.num.impactAt - 0.1), () => {
    for (let i = 0; i < TRAILS; i++) { TRAIL.center.copy(shot.from).addScaledVector(a.right, rng.range(-0.12, 0.12)).addScaledVector(side, rng.range(-0.12, 0.12)); TRAIL.x.copy(shot.way); TRAIL.y.copy(i % 2 ? side : a.right); belts.add(Object.assign(TRAIL, { r0: shot.length * (i ? rng.range(0.6, 1) : 1), r1: i ? rng.range(-0.5, 0.5) * tier : 0, width: (i ? rng.range(0.05, 0.14) : 0.26) * tier, delay: i * 0.012 })); }
  });
};

export const grand = (id: SpellId, tier: HeldTier, stage: Stage): Stage => (a) => {
  const base = enlarge(id, stage, HELD_TIERS[tier - 1]!.radius)(a), crest = waves(a, plan(a, id, tier)), release = loose(a, id, tier); if (a.num.weapon === 'bow') comet(a, tier);
  return (t, dt) => { base(t, dt); crest(t); release(t, dt); };
};
