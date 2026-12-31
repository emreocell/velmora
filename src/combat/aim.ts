/** Nişan: işaretin üstündeki ya da yakınındaki düşman, yoksa işaretin gösterdiği yer. Dalışta altındaki çevre. */
import * as THREE from 'three';
import type { Combatant, GameContext, SpellCast } from '../contracts';
import type { HuntCast } from './act';
import { PLUNGE, type Row } from './balance';
import { BURST, halt, seen } from './cover';

/** Kılıçta fazladan menzil (m) ve kilit açısı (kosinüs) */
const LUNGE = 1.4;
const SWORD_LOCK = 0.3;
const LEAST_GAP = 1.5;
const CHEST = 1.35;
/** Eyerdeki kahraman bu kadar yüksektedir, m. */
interface Raised extends Combatant { readonly raised?: number }
/** Dalışta bakışın önündeki hedef bu kadar metre yakın sayılır; aranan yer en çok bu kadar öne kayar, m */
const GAZE = 4;
const AHEAD = 6;
const TEAMS = ['enemy', 'neutral'] as const;
const eye = new THREE.Vector3();
const look = new THREE.Vector3();
const spot = new THREE.Vector3();
const way = new THREE.Vector3();
const chest = new THREE.Vector3();
const point = new THREE.Vector3();
const found: Combatant[] = [];

/** Bakış çizgisinin gövdeye açıklığı (gövde kenarına uzaklık / yol); üstündeyse 0. `at`: gövdenin çizgiye en yakın yeri. */
const gapTo = (u: Combatant, from: THREE.Vector3, at: THREE.Vector3): number => {
  at.copy(u.position); at.y += u.height * 0.5; const along = at.sub(from).dot(look); if (along <= 0) return Infinity;
  const y = from.y + look.y * along, low = u.position.y, foot = THREE.MathUtils.clamp(y, low, low + u.height), off = Math.hypot(from.x + look.x * along - u.position.x, y - foot, from.z + look.z * along - u.position.z);
  at.set(u.position.x, THREE.MathUtils.clamp(y, low + u.height * 0.2, low + u.height * 0.92), u.position.z); return Math.max(0, off - u.radius) / along;
};

/** Kilidin genişliği (açının tanjantı): nişan alırken dar, belden atarken geniş. Üst üste binen hedefte yakın olan öne geçer. */
const LOCK = { steady: 0.09, hip: 0.24, near: 0.0006 };

/**
 * `cast`ı kahramanın yerine ve işaretin gösterdiği yere göre doldurur; hedef menzille sınırlıdır.
 * Uçan atışta hedef havadaki gerçek noktadır; yere inen büyüde ve kılıçta toprağa iner. `steady`: oyuncu nişan alıyor.
 */
export const aimAt = (ctx: GameContext, num: Row, hero: Combatant, cast: SpellCast, steady = false, prey: Combatant | null = null): SpellCast => {
  const { origin, target } = cast, sword = num.weapon === 'sword', flies = num.weapon === 'bow' || (num.weapon === 'staff' && num.mana === 0); origin.copy(hero.position); origin.y += (hero as Raised).raised ?? 0; ctx.camera.getWorldPosition(eye); ctx.camera.getWorldDirection(look);
  chest.copy(origin).setY(origin.y + CHEST); if (!sword) eye.addScaledVector(look, Math.max(0, way.subVectors(chest, eye).dot(look))); // kamerayla kahraman arasında kalan şey hedef değildir
  const reach = sword ? num.range + LUNGE : num.range, far = reach + eye.distanceTo(origin); let best = sword ? -SWORD_LOCK : steady ? LOCK.steady : LOCK.hip, unit: Combatant | null = prey?.alive && prey.position.distanceTo(origin) - prey.radius < reach && seen(ctx, chest, prey) ? prey : null; if (unit) point.copy(unit.position).setY(unit.position.y + unit.height * 0.55);
  if (!unit) for (const team of TEAMS) for (const u of ctx.combat.query(origin, reach, team, found)) {
    let k: number; if (sword) { way.copy(u.position).sub(origin).setY(0); spot.copy(look).setY(0).normalize(); k = -way.normalize().dot(spot); } else { const gap = gapTo(u, eye, way); k = gap + LOCK.near * way.distanceTo(eye); if (gap > (steady ? LOCK.steady : LOCK.hip)) continue; }
    if (k < best) { if (!sword) spot.copy(way); if (!seen(ctx, chest, u)) continue; best = k; unit = u; if (!sword) point.copy(spot); }
  }
  found.length = 0;
  (cast as HuntCast).prey = unit; if (unit) target.copy(flies ? point : unit.position); else {
    const land = ctx.terrain.raycast(eye, look, far, spot), free = Math.min(land ? land.distanceTo(eye) : far, ctx.solids.raycast(eye, look, far, 0.1)); target.copy(eye).addScaledVector(look, free);
  }
  if (flies) {
    way.subVectors(target, chest); if (way.length() < LEAST_GAP) way.copy(look).setLength(LEAST_GAP); target.copy(chest).add(way.clampLength(0, num.range)); halt(ctx, chest, target);
    if (way.setY(0).lengthSq() < 1e-4) way.copy(look).setY(0); cast.dir.copy(way).normalize(); return cast;
  }
  way.subVectors(target, origin).setY(0); if (way.dot(look) < 0 || way.length() < LEAST_GAP) way.copy(look).setY(0).setLength(Math.max(LEAST_GAP, way.length())); // çok yakına bakınca ileriyi al
  const gap = Math.min(num.range, way.length()); way.setLength(gap); target.set(origin.x + way.x, target.y, origin.z + way.z); spot.copy(target).setY((sword ? origin.y : target.y) + BURST); if (halt(ctx, chest, spot)) { target.x = spot.x; target.z = spot.z; } if (!unit || !sword) target.y = ctx.terrain.heightAt(target.x, target.z);
  cast.dir.copy(way).normalize(); return cast;
};

/** Bakışa en yakın düşman; `turn` ile `from`un sağındaki (1) ya da solundaki (-1). `wide`: bakıştan açıklığın tanjantı. */
export const gazedAt = (ctx: GameContext, hero: THREE.Vector3, reach: number, wide: number, turn?: { from: Combatant; side: number }): Combatant | null => {
  ctx.camera.getWorldPosition(eye); ctx.camera.getWorldDirection(look); if (turn) look.copy(turn.from.position).setY(turn.from.position.y + turn.from.height * 0.5).sub(eye).normalize();
  let best = Infinity, unit: Combatant | null = null;
  for (const team of TEAMS) for (const u of ctx.combat.query(hero, reach, team, found)) {
    if (!u.alive || u === turn?.from) continue; const gap = gapTo(u, eye, way), score = gap + LOCK.near * 8 * u.position.distanceTo(hero); if (gap > wide || score >= best) continue;
    if (turn && (look.x * (u.position.z - eye.z) - look.z * (u.position.x - eye.x)) * turn.side <= 0) continue; best = score; unit = u;
  }
  found.length = 0; return unit;
};

/** Gerili ok işaretin gösterdiği yere bakar, yatay değil. */
export const pointAt = (ctx: GameContext, num: Row, hero: Combatant, cast: SpellCast, steady = false, prey: Combatant | null = null): SpellCast => { aimAt(ctx, num, hero, cast, steady, prey); cast.dir.copy(cast.target).sub(chest).normalize(); return cast; };

/** Ayağın altında ne varsa, m: toprak, su ya da katı. */
export const heightOver = ({ terrain, solids }: GameContext, { x, y, z }: THREE.Vector3): number => y - Math.max(terrain.heightAt(x, z), terrain.waterAt(x, z), solids.topAt(x, z, y));

/** Dalışın yöneleceği düşman: kahramanın altındaki çevrede en yakın, bakışa yakın olan önce. */
export const preyBelow = (ctx: GameContext, hero: THREE.Vector3): Combatant | null => {
  const high = heightOver(ctx, hero); ctx.camera.getWorldDirection(look).setY(0).normalize(); spot.copy(hero).addScaledVector(look, Math.min(AHEAD, high * 0.5)); spot.y -= high;
  let best = Infinity, prey: Combatant | null = null;
  for (const team of TEAMS) for (const u of ctx.combat.query(spot, PLUNGE.seek, team, found)) { way.subVectors(u.position, hero).setY(0); const far = way.length(), score = far - GAZE * (far > 0 ? way.dot(look) / far : 1); if (score < best) { best = score; prey = u; } }
  found.length = 0; return prey;
};
