/** Köz: ateş indiği yerde yanmayı sürdürür. Son biçimde közün ortasında altın yapraklı bir ateş çiçeği açar, çevresini mor kuşaklar dolanır. */
import * as THREE from 'three';
import { petalSpec } from '../../../fx/arcane/petals';
import { sashSpec } from '../../../fx/brush/sash';
import { tongueSpec } from '../../../fx/tongues';
import type { Stage } from '../../act';
import { MOTE, TAU, motes, ramp, tongues } from '../../kit';
import { GOLDEN, brushes, groundPaint, petals, plume, sigil, whorl } from '../arcane-kit';
import { golden, violet } from '../brushes';
import { hubOf, wideOf } from './common';

const BURNS = { usual: 3.8, last: 6 } as const;
/** Köz bu aralıkla yakar, sn */
const BITE = 0.5;
const OUT = 1.2;
const CHAR = 7;
/** Boyanın kenarı açıklığın bu katına uzanır */
const SPILL = 1.35;
const TONGUES = 230;
const LICKS = 46;
/** Çiçeğin katları dıştan içe; boylar açıklığın katıdır */
const BLOOM = [
  { n: 11, gap: 0.34, turn: 0, form: { length: 0.62, width: 0.22, lean: 1.15, bend: -0.5, tip: -0.5, cup: 0.45, heat: 0.78, delay: 0, grow: 0.34 } },
  { n: 8, gap: 0.2, turn: 0.4, form: { length: 0.7, width: 0.22, lean: 0.7, bend: -0.4, tip: -0.4, cup: 0.5, heat: 0.98, delay: 0.1, grow: 0.36 } },
  { n: 6, gap: 0.09, turn: 0.9, form: { length: 0.72, width: 0.18, lean: 0.28, bend: -0.2, tip: 0.3, cup: 0.5, heat: 1.2, delay: 0.2, grow: 0.38 } },
] as const;
const FLAME = tongueSpec({ drag: 1.6 });
const LEAF = petalSpec({ grow: 0.16, cup: 0.4 });
const RING = sashSpec({ face: -0.3, draw: 0.5, hold: 0.1, fade: 0.7, dry: 0.45, wobble: 0.14, heat: 0.9 });
const p = new THREE.Vector3();

export const embers = (last: boolean): Stage => (a) => {
  const flames = tongues(a), licks = petals(a, 'fire'), dust = motes(a), swoosh = brushes(a, 'fire'), soot = groundPaint(a, 'char', CHAR), glow = a.lamp('#ff8436'), seal = last ? sigil(a, 'fire', CHAR) : null, gold = last ? golden(a, 'near', 170) : null, dusk = last ? violet(a) : null;
  const { rng } = a, { at, grounded } = hubOf(a), wide = wideOf(a), burns = last ? BURNS.last : BURNS.usual, bites = Math.round(burns / BITE); a.end = burns + OUT + (last ? 2 : 0.4);
  /** Sıcaklık ortada toplanır; köz kenara doğru seyrelir. */
  const inside = (i: number, n: number): number => { const s = i * GOLDEN + rng.range(-0.3, 0.3), r = wide * Math.sqrt((i + rng.next()) / n) * 0.95; p.set(at.x + Math.cos(s) * r, at.y, at.z + Math.sin(s) * r); if (grounded) p.y = a.ground(p.x, p.z); return r / wide; };
  a.at(0, () => {
    soot.place(a.ctx.terrain, at.x, at.z, a.cast.seed); seal?.place(a.ctx.terrain, at.x, at.z, a.cast.seed); a.sound('sword_fire_hit', at, 0.45, 0, 0.7); if (grounded) a.mark({ kind: 'scorch', x: at.x, z: at.z, radius: wide * (last ? 1.15 : 0.9), strength: last ? 1 : 0.85 });
    const n = a.count(TONGUES); for (let i = 0; i < n; i++) {
      const far = inside(i, n), up = rng.range(1.2, 2.2); FLAME.x = p.x; FLAME.y = p.y + 0.02; FLAME.z = p.z;
      flames.add(Object.assign(FLAME, { vx: rng.range(-0.3, 0.3), vy: up, vz: rng.range(-0.3, 0.3), dx: rng.range(-0.25, 0.25), dy: 1, dz: rng.range(-0.25, 0.25), length: rng.range(0.6, 1.6) * (1.15 - far * 0.5), width: rng.range(0.2, 0.44), delay: rng.next() ** 1.2 * burns, life: rng.range(0.4, 0.85), curl: rng.range(-1, 1), heat: rng.range(0.8, 1.15) }));
    }
    const m = a.count(LICKS); for (let i = 0; i < m; i++) { // közden doğrulup eğilen iri diller
      inside((i * 7) % m, m); const s = rng.range(0, TAU); LEAF.root.copy(p).setY(p.y - 0.08); LEAF.out.set(Math.cos(s), 0, Math.sin(s));
      licks.add(Object.assign(LEAF, { length: rng.range(0.9, 2.1), width: rng.range(0.3, 0.55), lean: rng.range(0.1, 0.5), bend: rng.range(0.3, 0.8), tip: rng.range(-0.6, 0.4), delay: (i / m) * burns * 0.9, stay: rng.range(0.2, 0.5), fade: rng.range(0.3, 0.6), heat: rng.range(0.95, 1.2) }));
    }
    for (let i = 0; i < a.count(18); i++) { inside(i, 18); plume(a, swoosh, p.x, p.y + 0.1, p.z, rng.range(1.1, 2.4), rng.range(0.2, 0.5), { width: rng.range(0.06, 0.18), delay: rng.range(0.1, burns * 0.85), draw: 0.35, hold: 0.02, fade: 0.5, heat: rng.range(0.8, 1.05) }); }
    for (let i = 0; i < a.count(90); i++) { inside(i, 90); MOTE.ember.size = rng.range(0.03, 0.08); dust.fling(MOTE.ember, p.x, p.y + 0.1, p.z, rng.range(-0.5, 0.5), rng.range(0.6, 2.4), rng.range(-0.5, 0.5), rng.range(1, 2.4), rng.next() * burns); }
    if (!last) return;
    for (const l of BLOOM) whorl(a, licks, at, l.n, l.turn, l.gap * wide, { ...l.form, length: l.form.length * wide, width: l.form.width * wide, stay: burns * 0.42, fade: 0.9 }, 0.14, 0.5);
    for (let i = 0; i < a.count(16); i++) { // çiçeğin çevresinde ağır dönen altın ve mor kuşaklar
      const bright = i % 3 !== 2, r = wide * rng.range(0.7, 1.25), lean = rng.range(-0.18, 0.18), s = rng.range(0, TAU); RING.center.copy(at).setY(at.y + rng.range(0.2, wide * 0.55)); RING.x.set(Math.cos(s), lean, Math.sin(s)).normalize(); RING.y.set(-Math.sin(s), rng.range(-0.15, 0.15), Math.cos(s)).normalize();
      (bright ? gold! : dusk!).add(Object.assign(RING, { r0: r, r1: r * rng.range(0.8, 1.1), from: rng.range(0, TAU), sweep: rng.range(1.8, 3.8), rise: rng.range(-0.1, 0.9), width: bright ? rng.range(0.05, 0.16) : rng.range(0.16, 0.36), spin: 0.9, delay: 0.15 + (i / 16) * burns * 0.7, tone: rng.range(-0.3, 0.3), seed: rng.range(0, 9), floor: at.y - 0.2 }));
    }
  });
  for (let i = 1; i <= bites; i++) a.at(i * BITE, () => { a.blast(at, wide, 1 / bites, 0); });
  return (t) => {
    const heat = ramp(t, 0, 0.3) * (1 - ramp(t, burns - 0.8, burns + OUT)), beat = 0.86 + 0.14 * Math.sin(t * 9 + Math.sin(t * 5));
    if (grounded) { soot.grow = Math.min(1, (wide * SPILL) / CHAR) * ramp(t, 0, 0.35); soot.glow = heat * beat; soot.fade = 1 - ramp(t, a.end - 1.4, a.end); if (seal) { seal.draw = ramp(t, 0.05, 1); seal.power = heat * beat; } }
    glow.position.copy(at).setY(at.y + 1.1); glow.intensity = (last ? 26 : 16) * heat * beat;
  };
};
