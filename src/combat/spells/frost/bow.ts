/** Sessiz Buz: yayın kendisi buz yaprağından çizilir, ses kesilir; ok değdiği yerde donmuş göl ve dev nilüfer açar, hedef içinde asılı kalır. */
import * as THREE from 'three';
import type { Body } from '../../../core/combat';
import { brushSpec } from '../../../fx/arcane/brush';
import { petalSpec } from '../../../fx/arcane/petals';
import { sailSpec } from '../../../fx/arcane/sails';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, arrow, motes, part, ramp, shock } from '../../kit';
import { brushes, groundPaint, orbitStroke, petals, sails, whorl } from '../arcane-kit';
import { across, aim } from '../bow';
import { iceTall, isGiant, shackle } from './shackle';

const HOLD_SECONDS = 2.3;
const ARROW_FLIES = 0.12;
const LAKE_RADIUS = 7;
/** Nilüferin katları dıştan içe; boy ve en, hedefin boyunun katıdır */
const LOTUS = [
  { n: 9, gap: 0.55, form: { length: 1.8, width: 1.2, lean: 1.3, bend: -0.24, tip: -0.5, cup: 0.4, heat: 0.76, delay: 0, grow: 0.26 } },
  { n: 7, gap: 0.46, form: { length: 2, width: 1.35, lean: 0.92, bend: -0.28, tip: -0.3, cup: 0.5, heat: 0.8, delay: 0.05, grow: 0.28 } },
  { n: 6, gap: 0.38, form: { length: 2.4, width: 1.4, lean: 0.5, bend: -0.12, tip: 0.2, cup: 0.5, heat: 0.86, delay: 0.1, grow: 0.3 } },
] as const;
/** Okun geçip gittiği yerde açan küçük nilüferler: hedeften uzaklık ve yana kaçış m, boy katı */
const ECHOES = [{ beyond: 5, aside: 5.2, size: 0.8 }, { beyond: 9, aside: 10, size: 0.8 }, { beyond: 13, aside: 15, size: 0.8 }] as const;
/** Bundan dik yamaçta küçük nilüfer açmaz, m */
const ECHO_CLIMB = 6;
/** Yayın kolu: yarıçap m, üstündeki tüy sayısı, elden yana kaçıklığı m */
const LIMB = 1.15;
const QUILLS = 8;
const GRIP_ASIDE = 0.5;
const QUILL = petalSpec({ grow: 0.16, cup: 0.25 });
const BARB = petalSpec({ grow: 0.08, cup: 0.2 });
const THREAD = brushSpec({ fray: 0.4 });
const NEEDLE = sailSpec({ grow: 0.14, fade: 0.5 });
const p = new THREE.Vector3();

const silentIce: Stage = (a) => {
  const shaft = arrow(a), brush = brushes(a, 'ice'), lotus = petals(a, 'ice'), shoal = sails(a), dust = motes(a), lake = groundPaint(a, 'lake', LAKE_RADIUS), ring = shock(a, 9, '#8fd0ff', '#6f8ab4'), glow = a.lamp('#8cc4ff'), cool = a.lamp('#7fb8ff');
  const { rng } = a, hit = a.num.impactAt, breaks = hit + HOLD_SECONDS, shot = aim(a), base = shot.to.clone(), still = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3(); across(shot.way, side, top); a.end = 6; base.y = a.ground(base.x, base.z);
  const belly = shot.way.clone().multiplyScalar(0.5).addScaledVector(side, 0.86), grip = shot.from.clone().addScaledVector(shot.way, 0.35).addScaledVector(side, GRIP_ASIDE); // yayın karnı yana döner: arkadan da yay okunur
  const giant = isGiant(shot.unit), tall = iceTall(shot.unit), rim = giant ? shot.unit!.radius : 0, facing = Math.atan2(a.dir.z, a.dir.x); let frozen = false;
  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_frost_cast', a.origin, 1, 0.1); shaft.tint('#a6dcff'); shaft.object.visible = true; lake.place(a.ctx.terrain, base.x, base.z, a.cast.seed); ring.place(a.ctx.terrain, base, a.cast.seed); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -0.9, 0.4);
    for (const turn of [1, -1]) {
      for (let i = 0; i < 3; i++) { // yayın kolları: ucu geri kıvrılan kaligrafi S'i
        const w = i * 0.1; THREAD.a.copy(grip).addScaledVector(top, -turn * 0.12); THREAD.b.copy(grip).addScaledVector(top, turn * 0.55).addScaledVector(belly, 0.24 - w); THREAD.c.copy(grip).addScaledVector(top, turn * (1.2 + w)).addScaledVector(belly, 0.12 - w); THREAD.d.copy(grip).addScaledVector(top, turn * (1.55 - w)).addScaledVector(belly, -1.05 - w * 2);
        brush.add(Object.assign(THREAD, { width: i ? 0.12 : 0.34, delay: i * 0.03, draw: 0.2, hold: 0.5, fade: 0.5, heat: i ? 0.8 : 0.98 }));
      }
      for (let i = 0; i < QUILLS; i++) { // kolların üstünde dışa açılan buz tüyleri
        const k = (i + 0.4) / QUILLS, s = k * 1.2; QUILL.root.copy(grip).addScaledVector(top, turn * Math.sin(s) * LIMB * 1.2).addScaledVector(belly, (Math.cos(s) - 1) * LIMB + 0.12); QUILL.up.copy(top).multiplyScalar(turn * Math.cos(s)).addScaledVector(belly, -Math.sin(s)); QUILL.out.copy(belly).multiplyScalar(Math.cos(s)).addScaledVector(top, turn * Math.sin(s));
        lotus.add(Object.assign(QUILL, { length: 0.8 - 0.25 * k, width: 0.42, lean: rng.range(0.25, 0.6), bend: rng.range(0.1, 0.4), tip: -0.3, delay: 0.05 + k * 0.14, stay: 0.45, fade: 0.4, heat: 0.78 }));
      }
    }
    for (let i = 0; i < a.count(7); i++) orbitStroke(brush, p.copy(a.origin).addScaledVector(a.right, -0.35).setY(a.origin.y + rng.range(0.7, 1.5)), facing + rng.range(-2.9, -1.9), rng.range(1, 1.9), rng.range(0.8, 1.15), rng.range(1.2, 1.75), -0.6, rng.range(1.4, 2.6), rng.range(-0.3, 0.3), { width: rng.range(0.05, 0.15), delay: i * 0.04, draw: 0.22, hold: 0.14, fade: 0.5, heat: 0.9 }); // nefesin çizdiği hilaller yalnız sol yanda
    for (let i = 0; i < a.count(46); i++) { const s = rng.range(0, TAU), r = rng.range(0.6, 2.4); MOTE.flake.size = rng.range(0.04, 0.1); dust.fling(MOTE.flake, grip.x + Math.cos(s) * r, a.origin.y + rng.range(0.1, 2.4), grip.z + Math.sin(s) * r, -Math.cos(s) * r * 2, rng.range(-0.2, 0.8), -Math.sin(s) * r * 2, rng.range(0.4, 0.9), rng.range(0, 0.25)); }
  });
  a.at(hit - ARROW_FLIES, () => {
    a.ctx.audio.duck(0.85, 0.9); a.sound('bow_loose', a.origin, 0.5); const far = ECHOES.at(-1)!;
    for (let i = 0; i < 6; i++) { // okun ardında kalan soğuk iz; ilk ikisi hedefi delip uzaktaki çiçeklere kıvrılır
      THREAD.a.copy(i === 1 ? shot.to : shot.from); THREAD.d.copy(shot.to); if (i === 1) { a.spot(far.beyond, far.aside, THREAD.d, base); THREAD.d.y += 1; } for (const [v, k] of [[THREAD.b, 0.33], [THREAD.c, 0.66]] as const) v.lerpVectors(THREAD.a, THREAD.d, k).addScaledVector(side, i > 1 ? rng.range(-0.35, 0.35) : 0).addScaledVector(top, i > 1 ? rng.range(-0.25, 0.3) : 0);
      brush.add(Object.assign(THREAD, { width: i > 1 ? 0.16 : 0.62, delay: i === 1 ? ARROW_FLIES : i * 0.01, draw: ARROW_FLIES * (i === 1 ? 3 : 1), hold: i > 1 ? 0.15 : 0.45, fade: 0.6 + i * 0.08, heat: i > 1 ? 0.8 : 1.2 }));
    }
    const n = a.count(26); for (let i = 0; i < n; i++) { // iz üstünde ok tüyü gibi açılan kırağı
      const k = (i + rng.next()) / n, s = rng.range(0, TAU); BARB.root.copy(shot.from).addScaledVector(shot.way, k * shot.length); BARB.up.copy(shot.way).negate(); BARB.out.copy(side).multiplyScalar(Math.cos(s)).addScaledVector(top, Math.sin(s));
      lotus.add(Object.assign(BARB, { length: rng.range(0.5, 1.2), width: rng.range(0.14, 0.26), lean: rng.range(0.25, 0.6), bend: 0.3, tip: 0, delay: k * ARROW_FLIES, stay: rng.range(0.15, 0.4), fade: 0.35, heat: 1 }));
      MOTE.flake.size = rng.range(0.04, 0.1); dust.fling(MOTE.flake, BARB.root.x, BARB.root.y, BARB.root.z, rng.range(-0.6, 0.6), rng.range(-0.3, 0.6), rng.range(-0.6, 0.6), rng.range(0.8, 1.8), k * ARROW_FLIES);
    }
  });
  a.at(hit, () => {
    const turn = rng.range(0, TAU);
    if (giant) shackle(a, lotus, shot.unit!, HOLD_SECONDS); else LOTUS.forEach((l, i) => whorl(a, lotus, base, l.n, turn + i * 0.45, l.gap * tall, { ...l.form, length: l.form.length * tall, width: l.form.width * tall, stay: HOLD_SECONDS - l.form.delay - l.form.grow, fade: 0.55 }, 0.12, 1));
    ECHOES.forEach((e, j) => { a.spot(e.beyond, e.aside, p, base); if (Math.abs(p.y - base.y) > ECHO_CLIMB) return; for (const l of LOTUS.slice(j ? 1 : 0)) whorl(a, lotus, p, l.n - 1, turn + j, l.gap * tall * e.size, { ...l.form, length: l.form.length * tall * e.size, width: l.form.width * tall * e.size, delay: 0.14 + j * 0.1 + l.form.delay, stay: 1.5 - j * 0.12, fade: 0.6 }, 0.14, 0.7); });
    for (let i = 0; i < a.count(26); i++) { // gölün kıyısında dışa bakan buz dikenleri
      const s = rng.range(0, TAU), r = rim + tall * rng.range(1.7, 2.6); NEEDLE.root.set(base.x + Math.cos(s) * r, 0, base.z + Math.sin(s) * r); NEEDLE.root.y = a.ground(NEEDLE.root.x, NEEDLE.root.z) - 0.1; NEEDLE.along.set(Math.cos(s), 0, Math.sin(s)); const high = rng.range(0.25, 0.7);
      shoal.add(Object.assign(NEEDLE, { high, width: high * rng.range(0.4, 0.7), hook: rng.range(0.5, 1.4), belly: 0.1, lean: rng.range(-0.3, 0.3), delay: 0.04 * r, stay: HOLD_SECONDS + rng.range(-0.2, 0.7) }));
    }
    for (let i = 0; i < a.count(12); i++) orbitStroke(brush, p.copy(base).setY(base.y + rng.range(0.3, tall * 1.6)), rng.range(0, TAU), i % 3 ? rng.range(-0.25, 0.25) : rng.range(0.8, 2.2), rim + tall * rng.range(0.9, 1.6), rim + tall * rng.range(1.8, 2.5), 0, rng.range(0.9, 2), rng.range(-0.2, 1.4), { width: rng.range(0.08, 0.26), delay: rng.range(0, 0.5), draw: 0.24, hold: 0.1, fade: 0.6, heat: 0.85 });
    for (let i = 0; i < a.count(90); i++) { const s = rng.range(0, TAU), up = i % 2, v = up ? rng.range(0.6, 2.4) : 0; MOTE.flake.size = rng.range(0.06, 0.16); const r = up ? rim + tall : rng.range(0.6, 5); dust.fling(MOTE.flake, base.x + Math.cos(s) * r, base.y + rng.range(0.4, 4), base.z + Math.sin(s) * r, Math.cos(s) * v, up ? rng.range(2, 6) : rng.range(-0.15, 0.1), Math.sin(s) * v, rng.range(1.2, 2.6), rng.range(0, 0.3)); } // yarısı fışkırır, yarısı havada asılı kalır
    if (shot.unit) { still.copy(shot.unit.position); frozen = !(shot.unit as Body).steered; } a.sound('bow_frost_hit', base); a.ctx.cameraFx.punch(-3, 0.5); a.ctx.cameraFx.desaturate(0.12, 0.35); a.ctx.atmosphere.impulse(base.x, base.z, 10, 1.5, 0.7); a.impact(base, { kind: 'frost', x: base.x, z: base.z, radius: 3, strength: 0.95 }); a.blast(base, a.num.radius, 0.7);
  });
  a.at(breaks, () => {
    frozen = false; a.sound('sword_frost_hit', base, 0.7); a.ctx.cameraFx.shake(0.18, 0.2);
    for (let i = 0; i < a.count(110); i++) { const s = rng.range(0, TAU), r = rim + tall * rng.range(0.3, 1.5), v = rng.range(1, 5), m = i % 3 ? MOTE.chip : MOTE.flake; m.size = i % 3 ? rng.range(0.08, 0.28) : rng.range(0.05, 0.13); m.roll = s * 5; dust.fling(m, base.x + Math.cos(s) * r, base.y + rng.range(0.2, tall * 1.7), base.z + Math.sin(s) * r, Math.cos(s) * v, rng.range(0, 4), Math.sin(s) * v, rng.range(0.7, 1.8), rng.range(0, 0.25)); }
    for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU); MOTE.rime.roll = s * 4; dust.fling(MOTE.rime, base.x, base.y + 0.4, base.z, Math.cos(s) * 4, 0.4, Math.sin(s) * 4, rng.range(0.7, 1.3)); }
    a.blast(base, a.num.radius, 0.3);
  });
  return (t) => {
    const age = t - hit, fly = part(t, hit - ARROW_FLIES, hit); p.copy(shot.from).addScaledVector(shot.way, 0.35 + (shot.length - 0.35) * fly); shaft.aim(p, shot.way); shaft.heat = 0.9; if (age > 0) shaft.object.visible = false;
    if (frozen && shot.unit?.alive) shot.unit.position.copy(still);
    lake.grow = age < 0 ? 0 : 1 - Math.exp(-age * 5); lake.glow = age < 0 ? 0 : 0.16 + 0.5 * Math.exp(-age * 3); lake.fade = 1 - ramp(t, 4.8, a.end); ring.update(age); lotus.flash = age < 0 ? 0 : 0.4 * Math.exp(-age * 7) + 0.5 * Math.exp(-Math.abs(t - breaks) * 12); shoal.flash = lotus.flash * 0.6;
    a.dim(0.3 * ramp(t, 0, 0.35) * (1 - ramp(t, breaks, breaks + 0.6)));
    glow.position.copy(base).setY(base.y + tall * 0.35); glow.intensity = age < 0 ? 0 : 9 * (1 - ramp(t, breaks, breaks + 0.4)) + 60 * Math.exp(-age * 6); a.spot(0.9, 0.8, cool.position); cool.position.y += 1.5; cool.intensity = 9 * ramp(t, 0.05, 0.3) * (1 - ramp(t, 0.8, 1.5));
  };
};

export const BOW_FROST = spell('bow-frost', SPELLS['bow-frost'], { tr: 'Sessiz Buz', en: 'Silent Ice' }, silentIce);
