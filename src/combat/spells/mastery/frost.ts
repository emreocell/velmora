/** Uzun don: ayaz değen düşman buz çiçeğinin içinde daha uzun kalır, yer göle döner. Son biçimde gölün kıyısında sivri bir taç yükselir, kar gökten değil yerden yağar. */
import * as THREE from 'three';
import type { Combatant } from '../../../contracts';
import type { Body } from '../../../core/combat';
import { spireSpec } from '../../../fx/arcane/spires';
import type { Stage } from '../../act';
import { MOTE, TAU, motes, ramp } from '../../kit';
import { brushes, groundPaint, orbitStroke, petals, sigil, spires, whorl } from '../arcane-kit';
import { iceTall, isGiant, shackle } from '../frost/shackle';
import { hubOf, wideOf } from './common';

/** Donmanın süresi ve sonunda buzun çözülmesi, sn */
const FROZEN = { usual: 2.8, last: 4 } as const;
const THAW = 1.3;
const LAKE = 7;
const SPILL = 1.3;
/** Buz çiçeği açan düşman sayısı */
const CASED = 4;
/** Bedeni saran yapraklar; boylar bedenin boyunun katıdır */
const CASE = [
  { n: 8, gap: 0.44, form: { length: 1.05, width: 0.44, lean: 0.8, bend: -0.3, tip: -0.5, cup: 0.45, heat: 0.85, delay: 0, grow: 0.26 } },
  { n: 6, gap: 0.36, form: { length: 1.5, width: 0.56, lean: 0.22, bend: -0.1, tip: 0.3, cup: 0.6, heat: 1, delay: 0.08, grow: 0.28 } },
] as const;
/** Kıyıdaki taç: kümeler, kümenin ortası uzun, yanları kısa */
const CROWN = { clumps: { usual: 7, last: 13 }, each: 5, tall: { usual: 1.3, last: 3.2 } } as const;
const THORN = spireSpec({ needle: 0.12, hue: 0.8, grow: 0.2, fade: 0.8 });
const p = new THREE.Vector3();

export const longFrost = (last: boolean): Stage => (a) => {
  const ice = spires(a), lotus = petals(a, 'ice'), brush = brushes(a, 'ice'), dust = motes(a), lake = groundPaint(a, 'lake', LAKE), glow = a.lamp('#8cc8ff'), mark = last ? sigil(a, 'ice', LAKE) : null;
  const { rng } = a, { at, grounded } = hubOf(a), wide = wideOf(a), frozen = last ? FROZEN.last : FROZEN.usual, cased: Combatant[] = [], touched: Combatant[] = []; a.end = frozen + THAW + (last ? 1.6 : 0.5);
  const thorn = (s: number, r: number, lean: number, high: number, delay: number): void => { THORN.root.set(at.x + Math.cos(s) * r, 0, at.z + Math.sin(s) * r); THORN.root.y = a.ground(THORN.root.x, THORN.root.z) - 0.12; THORN.lean.set(Math.cos(s) * lean, 0, Math.sin(s) * lean); ice.add(Object.assign(THORN, { high, width: high * rng.range(0.13, 0.2) + 0.08, delay, stay: frozen - delay + rng.range(-0.1, 0.4) })); };
  a.at(0, () => {
    lake.place(a.ctx.terrain, at.x, at.z, a.cast.seed); mark?.place(a.ctx.terrain, at.x, at.z, a.cast.seed); a.sound('sword_frost_hit', at, 0.5, 0, 0.8); if (grounded) a.mark({ kind: 'frost', x: at.x, z: at.z, radius: wide * (last ? 1.2 : 0.95), strength: last ? 1 : 0.85 });
    a.touched = (u) => touched.push(u); a.blast(at, wide, 1); a.touched = null;
    for (const u of touched) { if (!u.alive) continue; (u as Body).freeze?.(frozen); if (cased.length < CASED) cased.push(u); }
    for (const u of cased) { if (isGiant(u)) { shackle(a, lotus, u, frozen); continue; } const tall = iceTall(u, 0); p.copy(u.position); for (const l of CASE) whorl(a, lotus, p, l.n, rng.range(0, TAU), Math.max(l.gap * tall, u.radius * 0.8), { ...l.form, length: l.form.length * tall, width: l.form.width * tall, stay: frozen - l.form.delay - l.form.grow, fade: 0.5 }, 0.14, 0.45); }
    if (!grounded) return;
    const clumps = last ? CROWN.clumps.last : CROWN.clumps.usual, tall = last ? CROWN.tall.last : CROWN.tall.usual, turn = rng.range(0, TAU);
    for (let i = 0; i < clumps; i++) {
      const s = turn + ((i + rng.range(-0.25, 0.25)) / clumps) * TAU, high = tall * (i % 3 ? rng.range(0.45, 0.7) : rng.range(0.85, 1.1));
      for (let j = 0; j < CROWN.each; j++) { const aside = j - (CROWN.each - 1) / 2; thorn(s + aside * 0.075 + rng.range(-0.02, 0.02), wide * rng.range(0.98, 1.12), 0.12 + Math.abs(aside) * 0.13, high * (1 - 0.3 * Math.abs(aside)), i * 0.02 + j * 0.03); }
    }
    for (let i = 0; i < a.count(9); i++) orbitStroke(brush, p.copy(at).setY(at.y + rng.range(0.15, 0.9)), rng.range(0, TAU), rng.range(-0.15, 0.15), wide * rng.range(0.5, 1), wide * rng.range(0.7, 1.15), rng.range(0, TAU), rng.range(0.9, 2.2), rng.range(-0.1, 0.4), { width: rng.range(0.06, 0.18), delay: rng.range(0, 0.6), draw: 0.35, hold: 0.15, fade: 0.7, heat: 0.85 });
    for (let i = 0; i < a.count(last ? 130 : 60); i++) { const s = rng.range(0, TAU), r = wide * Math.sqrt(rng.next()); MOTE.flake.size = rng.range(0.05, 0.13); dust.fling(MOTE.flake, at.x + Math.cos(s) * r, at.y + 0.1, at.z + Math.sin(s) * r, 0, last ? rng.range(1.2, 3) : rng.range(0.4, 1.2), 0, rng.range(1.4, 2.8), rng.next() * frozen * 0.7); }
  });
  a.at(frozen, () => {
    a.sound('sword_frost_hit', at, 0.45, 0, 1.2);
    for (const u of cased) for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), v = rng.range(1, 4), m = i % 3 ? MOTE.chip : MOTE.flake; m.size = i % 3 ? rng.range(0.07, 0.22) : 0.09; m.roll = s * 5; dust.fling(m, u.position.x + Math.cos(s) * u.radius, u.position.y + rng.range(0.2, u.height), u.position.z + Math.sin(s) * u.radius, Math.cos(s) * v, rng.range(0, 3), Math.sin(s) * v, rng.range(0.6, 1.5)); }
  });
  return (t) => {
    const cold = ramp(t, 0, 0.25) * (1 - ramp(t, frozen, frozen + THAW)); lotus.flash = 0.35 * Math.exp(-t * 6) + 0.4 * Math.exp(-Math.abs(t - frozen) * 10); glow.position.copy(at).setY(at.y + 1.2); glow.intensity = (last ? 18 : 10) * cold + 24 * Math.exp(-t * 6);
    if (!grounded) return;
    ice.flash = lotus.flash; lake.grow = Math.min(1, (wide * SPILL) / LAKE) * (1 - Math.exp(-t * 6)); lake.glow = 0.14 + 0.5 * Math.exp(-t * 3) + (last ? 0.22 * cold : 0); lake.fade = 1 - ramp(t, a.end - 1.2, a.end);
    if (mark) { mark.draw = ramp(t, 0.1, 0.9); mark.power = cold * 0.8; }
  };
};
