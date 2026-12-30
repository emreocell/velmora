/** Kış Bahçesi: kırağı yayılır, hedefin çevresinde buzdan bir katedral örülür, gül penceresi açılır; vuruşta hepsi bir ağızdan çınlar, sonra tepeden çatlar. */
import * as THREE from 'three';
import { spireSpec } from '../../../fx/arcane/spires';
import { tracerySpec } from '../../../fx/arcane/tracery';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, motes, ramp, shock } from '../../kit';
import { aurora, brushes, groundPaint, orbitStroke, sigil, spires, tracery } from '../arcane-kit';

const WALL_RADIUS = 10.8;
/** Ortadan yana kemerler: yarım açıklık ve üzengi yüksekliği, m */
const BAYS = [{ half: 4.4, spring: 8.6 }, { half: 3, spring: 7.2 }, { half: 2.4, spring: 5.6 }, { half: 2, spring: 4.2 }] as const;
/** Kemerin duvar yayında tuttuğu yarım açı */
const EDGE = BAYS.map((b) => Math.asin(b.half / WALL_RADIUS));
const BUILD_STARTS = 0.22;
const CRACKS = 4.1;
const END = 7.5;
/** Asanın ucu: ileri, sağa, yukarı (m) */
const TIP_AT = [0.6, 0.55, 2.05] as const;
const COLUMN = spireSpec({});
const THORN = spireSpec({ needle: 0.1, hue: 0.25, grow: 0.16 });
const WINDOW = tracerySpec({});
const p = new THREE.Vector3();
const q = new THREE.Vector3();

const winterGarden: Stage = (a) => {
  const wall = spires(a), lace = tracery(a), sky = aurora(a), brush = brushes(a, 'ice'), dust = motes(a), lake = groundPaint(a, 'lake', 12), seal = sigil(a, 'ice', 7), ring = shock(a, 15, '#8fd0ff', '#6f8fc0'), glow = a.lamp('#8fcfff'), hand = a.lamp('#8fd6ff');
  const { rng, target } = a, hit = a.num.impactAt, hub = target, base = target.clone(), facing = Math.atan2(a.dir.z, a.dir.x); base.y = hub.y = a.ground(hub.x, hub.z); a.end = END; a.hunt();
  const onWall = (s: number, r: number, out: THREE.Vector3): THREE.Vector3 => { out.set(base.x + Math.cos(facing + s) * r, 0, base.z + Math.sin(facing + s) * r); out.y = a.ground(out.x, out.z); return out; };
  const cluster = (s: number, high: number, delay: number): void => { // bir ana sütun, çevresinde kısalan kardeşler, dibinde dikenler
    const n = a.count(6);
    for (let i = 0; i <= n; i++) { const k = i / n; onWall(s + (i ? rng.range(-0.075, 0.075) : 0), WALL_RADIUS + (i ? rng.range(-0.9, 0.5) : 0), COLUMN.root); COLUMN.root.y -= 0.3; COLUMN.lean.set(rng.range(-0.012, 0.012), 0, rng.range(-0.012, 0.012)); wall.add(Object.assign(COLUMN, { high: high * (1 - 0.62 * k) * rng.range(0.92, 1.08), width: (0.95 - 0.35 * k) * (0.5 + high * 0.045), needle: rng.range(0.45, 0.65), hue: rng.range(0.4, 1), delay: delay + k * 0.16, grow: 0.34, stay: CRACKS - delay - 0.5 + rng.range(-0.15, 0.35), fade: 0.8 })); }
    for (let i = 0; i < a.count(9); i++) { onWall(s + rng.range(-0.16, 0.16), WALL_RADIUS + rng.range(-1.7, 0.6), THORN.root); THORN.lean.set(rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4)); THORN.root.y -= 0.15; wall.add(Object.assign(THORN, { high: rng.range(1, 3.4), width: rng.range(0.35, 0.75), delay: delay + rng.range(0, 0.25), stay: CRACKS - delay + rng.range(-0.3, 0.4), fade: 0.5 })); }
  };
  const window = (s: number, bay: (typeof BAYS)[number], delay: number): void => {
    onWall(s, WALL_RADIUS * Math.cos(Math.asin(bay.half / WALL_RADIUS)), WINDOW.root); WINDOW.root.y += bay.spring; WINDOW.along.set(Math.cos(facing + s + Math.PI / 2), 0, Math.sin(facing + s + Math.PI / 2));
    lace.add(Object.assign(WINDOW, { half: bay.half, flake: false, spin: 0, glow: 1, delay, grow: 0.5, stay: CRACKS - delay - 0.6 + rng.range(-0.1, 0.2), fade: 0.7 }));
  };
  a.at(0, () => {
    a.sound('staff_frost_cast'); lake.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); seal.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); sky.place(hub, facing, 3.5, WALL_RADIUS + 1.6, 13);
    a.spot(TIP_AT[0], TIP_AT[1], WINDOW.root); WINDOW.root.y += TIP_AT[2]; WINDOW.along.copy(a.right); lace.add(Object.assign(WINDOW, { half: 0.52, flake: true, spin: 0.7, delay: 0.04, grow: 0.3, stay: hit + 0.5, fade: 0.5, glow: 1.6 }));
    for (let i = 0; i < a.count(9); i++) orbitStroke(brush, WINDOW.root, rng.range(0, TAU), rng.range(-0.5, 0.5), rng.range(1.1, 1.9), rng.range(0.5, 1.2), 0, rng.range(1.6, 3), 0, { width: rng.range(0.05, 0.16), delay: rng.range(0, 0.7), draw: 0.3, hold: 0.15, fade: 0.5 }); // asanın ucuna sarılan teller
    let s = -EDGE[0]!;
    BAYS.forEach((bay, i) => { // iki yandan ortaya örülür
      const edge = EDGE[i]!, delay = BUILD_STARTS + (BAYS.length - 1 - i) * 0.17, high = bay.spring + bay.half * 2.05; s += edge; window(s, bay, delay + 0.12); if (i) window(-s, bay, delay + 0.12); s += edge; cluster(s, high, delay); cluster(-s, high, delay);
    });
    for (let i = 0; i < a.count(12); i++) { // göğün iki yanında kıvrılan geniş ak sarmallar; orta açık kalır
      const side = i % 2 ? 1 : -1, r = rng.range(4, 7.5); a.spot(rng.range(8, 13), side * rng.range(7, 10), p); p.y += rng.range(5, 9); orbitStroke(brush, p, Math.atan2(a.right.z * side, a.right.x * side), Math.PI / 2 + rng.range(-0.7, 0.5), r, r * rng.range(0.55, 0.9), rng.range(-1.5, -0.7), rng.range(2.4, 3.8), 0, { width: rng.range(0.25, 1.1), delay: rng.range(0.1, 0.8), draw: 0.7, hold: 0.9, fade: 1, fray: 1.2 });
    }
    for (let i = 0; i < a.count(80); i++) { const s = rng.range(0, TAU), r = 9 * Math.sqrt(rng.next()); MOTE.flake.size = rng.range(0.05, 0.15); dust.fling(MOTE.flake, hub.x + Math.cos(s) * r, hub.y + rng.range(0.1, 0.6), hub.z + Math.sin(s) * r, 0, rng.range(0.5, 2.6), 0, rng.range(1.2, 2.8), r * 0.1); }
  });
  a.at(hit, () => {
    ring.place(a.ctx.terrain, hub, a.cast.seed); a.sound('staff_frost_hit', hub); a.ctx.cameraFx.shake(0.32, 0.4); a.ctx.cameraFx.punch(3, 0.3); a.ctx.atmosphere.impulse(hub.x, hub.z, 12, 1.1, 1);
    for (let i = 0; i < a.count(46); i++) { const s = rng.range(0, TAU), r = rng.range(1.5, 7); p.set(Math.cos(s), 0, Math.sin(s)); THORN.root.set(hub.x + p.x * r, 0, hub.z + p.z * r); THORN.root.y = a.ground(THORN.root.x, THORN.root.z) - 0.1; THORN.lean.copy(p).multiplyScalar(rng.range(0.2, 0.7)); wall.add(Object.assign(THORN, { high: rng.range(0.8, 2.3), width: rng.range(0.25, 0.55), delay: r * 0.025, stay: rng.range(1.2, 2.4), fade: 0.5 })); } // zeminden hep birden diken
    for (let i = 0; i < a.count(14); i++) orbitStroke(brush, p.copy(hub).setY(hub.y + rng.range(0.4, 2)), rng.range(0, TAU), rng.range(-0.12, 0.2), rng.range(3, 6), rng.range(8, 12), 0, rng.range(1, 2.4), rng.range(0, 1.4), { width: rng.range(0.2, 0.7), delay: rng.range(0, 0.25), draw: 0.24, hold: 0.1, fade: 0.6 });
    for (let i = 0; i < a.count(110); i++) { const s = rng.range(0, TAU), v = rng.range(3, 11), m = i % 4 ? MOTE.flake : MOTE.chip; m.roll = s; if (m === MOTE.flake) m.size = rng.range(0.05, 0.15); dust.fling(m, hub.x + Math.cos(s) * 2, hub.y + rng.range(0.4, 5), hub.z + Math.sin(s) * 2, Math.cos(s) * v, rng.range(1, 6), Math.sin(s) * v, rng.range(1.4, 3.4)); }
    a.impact(hub, { kind: 'frost', x: hub.x, z: hub.z, radius: a.num.radius, strength: 1 }); a.blast(hub);
  });
  a.at(CRACKS, () => { // tepeden çatlayıp yağar
    a.ctx.cameraFx.shake(0.14, 0.5);
    for (let i = 0; i < a.count(150); i++) { const m = i % 3 ? MOTE.flake : MOTE.chip; onWall(rng.range(-1.7, 1.7), WALL_RADIUS + rng.range(-1, 0.6), p); m.size = m === MOTE.chip ? rng.range(0.1, 0.36) : rng.range(0.05, 0.16); m.roll = i; q.copy(base).sub(p).setY(0).normalize(); dust.fling(m, p.x, p.y + rng.range(1, 10), p.z, q.x * rng.range(-1, 2), rng.range(-1, 1.5), q.z * rng.range(-1, 2), rng.range(1, 2.6), rng.range(0, 0.7)); }
  });
  return (t) => {
    const age = t - hit, chime = age < 0 ? 0 : Math.exp(-age * 4), gone = ramp(t, CRACKS, CRACKS + 1); wall.flash = lace.flash = chime + 0.5 * Math.exp(-Math.abs(t - CRACKS) * 9); lake.grow = ramp(t, 0.02, 1.25); lake.glow = 0.4 * ramp(t, 0, 0.6) * (1 - gone) + chime * 0.8; lake.fade = 1 - ramp(t, 5.8, END);
    seal.draw = ramp(t, 0.05, hit); seal.power = ramp(t, 0.05, 0.3) * (1 - ramp(age, 0.6, 1.6)); ring.update(age); sky.power = 0.9 * ramp(t, 0.5, hit + 0.2) * (1 - gone);
    a.dim(0.8 * ramp(t, 0, 0.5) * (1 - gone)); glow.position.copy(hub).setY(hub.y + 3.5); glow.intensity = 90 * ramp(t, 0.3, hit) * (1 - gone) + 260 * chime; a.spot(TIP_AT[0], TIP_AT[1], hand.position); hand.position.y += TIP_AT[2]; hand.intensity = 10 * ramp(t, 0.05, 0.35) * (1 - ramp(age, 0.5, 1));
  };
};

export const STAFF_FROST = spell('staff-frost', SPELLS['staff-frost'], { tr: 'Kış Bahçesi', en: 'Winter Garden' }, winterGarden);
