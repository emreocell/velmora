/** Siper: yalnız istendiği arenada katılar büyüyü, oku ve nişanı keser. Hikâyede ve birlikte dövüşte kapalıdır. */
import { Vector3 } from 'three';
import type { Combatant, GameContext, SolidField } from '../contracts';

/** Kenardan sıyıran atış geçer: katılar bu kadar ince sayılır, m. */
const GRAZE = 0.12;
/** Yerdeki patlamanın siperin üstünden bakan yüksekliği ve yüzün önünde kaldığı pay, m. */
export const BURST = 0.6;
const FACE = 0.3;
/** Görülmesi yeten yerler: göğüs ve baş, boya oranla. */
const BODY = [0.55, 0.92] as const;
const raised = new WeakSet<SolidField>();
const way = new Vector3(), at = new Vector3();

export const raiseCover = (solids: SolidField, on: boolean): void => { if (on) raised.add(solids); else raised.delete(solids); };
/** `from`dan `to`ya giden yolun ilk katıya dek uzunluğu; yol açıksa sonsuz. */
const stop = (ctx: GameContext, from: Vector3, to: Vector3): number => { const len = way.subVectors(to, from).length(); if (len < GRAZE) return Infinity; const hit = ctx.solids.raycast(from, way.divideScalar(len), len, -GRAZE); return hit < len ? hit : Infinity; };

/** `from`dan bakınca bedenin göğsü ya da başı açıkta mı. */
export const seen = (ctx: GameContext, from: Vector3, { position: p, height }: Pick<Combatant, 'position' | 'height'>): boolean => !raised.has(ctx.solids) || BODY.some((k) => stop(ctx, from, at.set(p.x, p.y + height * k, p.z)) === Infinity);
/** Noktayı `from`dan bakınca önüne gelen ilk duvarın beri yüzüne çeker. */
export const halt = (ctx: GameContext, from: Vector3, to: Vector3): boolean => {
  if (!raised.has(ctx.solids)) return false; const hit = stop(ctx, from, to); if (hit === Infinity) return false;
  to.copy(from).addScaledVector(way, Math.max(0, hit - FACE)); return true;
};
