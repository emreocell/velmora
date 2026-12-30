/** Buzun bedeni tutuşu: insan boyundakini çiçek sarar; devde yalnız ayağa, dize ve kaideye ince yapraklar tutunur, gövde ve yüz açık kalır. */
import * as THREE from 'three';
import type { Combatant } from '../../../contracts';
import type { Body } from '../../../core/combat';
import type { Petals } from '../../../fx/arcane/petals';
import type { Act } from '../../act';
import { TAU } from '../../kit';
import { whorl } from '../arcane-kit';

/** Bundan uzunu devdir; çiçek, dalga ve blok en çok `most` boyundaki bedene göre büyür, m */
const TALL = { least: 1.5, most: 2.4, giant: 4 } as const;
/** Ayağın önünde bırakılan açıklık, m */
const AHEAD = 0.8;
/** Ayağın yerden bu kadar yükseği hâlâ yere basar; ayağı bilinmeyenin çevresinde açılan küme sayısı, yarıçap payı ve açıklığı */
const STANDS = 2;
const RING = { n: 6, share: 0.8, gap: 0.6 } as const;
/** `hug`: bedenin kalınlığına eklenen açıklık, `grow`: kalın bacakta yaprağın uzaması */
const FOOT = { n: 8, hug: 0.15, grow: 0.7, form: { length: 1.15, width: 0.5, lean: 0.5, bend: 0.25, tip: -0.5, cup: 0.45, heat: 0.9 } } as const;
const KNEE = { n: 5, hug: 0, grow: 0.35, form: { length: 0.8, width: 0.28, lean: 0.35, bend: 0.4, tip: -0.3, cup: 0.4, heat: 0.95 } } as const;
const spots: THREE.Vector4[] = [];
const at = new THREE.Vector3();

export const isGiant = (u: Combatant | null): boolean => (u?.height ?? 0) > TALL.giant;
/** Buzun göreceği boy, m */
export const iceTall = (u: Combatant | null, least: number = TALL.least): number => THREE.MathUtils.clamp(u?.height ?? 1.8, least, TALL.most);

/** Bedenin buz tutacak yerleri `spots`a yazılır, sayısı döner. */
const seats = (a: Act, u: Combatant): number => {
  const known = (u as Body).joints?.(spots) ?? 0; if (known) return known;
  for (let i = 0; i < RING.n; i++) { const s = (i / RING.n) * TAU, r = u.radius * RING.share, x = u.position.x + Math.cos(s) * r, z = u.position.z + Math.sin(s) * r; (spots[i] ??= new THREE.Vector4()).set(x, a.ground(x, z), z, RING.gap); }
  return RING.n;
};
/** Devin `from`a en yakın ayağının `from`a bakan yüzü. */
export const footOf = (a: Act, u: Combatant, from: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 => {
  let best = Infinity, thick = u.radius; out.copy(u.position);
  for (let n = seats(a, u), i = 0; i < n; i++) { const { x, y, z, w } = spots[i]!, floor = a.ground(x, z), far = Math.hypot(x - from.x, z - from.z); if (y - floor < STANDS && far < best) { best = far; thick = w; out.set(x, floor, z); } }
  const gap = Math.hypot(from.x - out.x, from.z - out.z) || 1, on = Math.min(1, (thick + AHEAD) / gap); out.x += (from.x - out.x) * on; out.z += (from.z - out.z) * on; out.y = a.ground(out.x, out.z);
  return out;
};
/** Devin ayaklarını ve dizlerini `stay` saniye tutar. */
export const shackle = (a: Act, lotus: Petals, u: Combatant, stay: number): void => {
  for (let n = seats(a, u), i = 0; i < n; i++) {
    const { x, y, z, w } = spots[i]!, floor = a.ground(x, z), low = y - floor < STANDS, { n: leaves, hug, grow, form } = low ? FOOT : KNEE, size = 1 + grow * (w - 0.5);
    whorl(a, lotus, at.set(x, low ? floor : y, z), leaves, a.rng.range(0, TAU), w + hug, { ...form, length: form.length * size, width: form.width * size, delay: i * 0.03, grow: 0.24, stay, fade: 0.5 }, 0.25, 0.4);
  }
};
