/** Göğün Hükmü: hedefin üstünde altın gözlü girdap açılır; kenarından inen sekiz şimşek sütunu hedefi kuşatır, bir an her şey susar, sonra göz bütün ışığını ortaya indirir. */
import * as THREE from 'three';
import { glintSpec } from '../../../fx/brush/glints';
import { LightTree, type LineShape } from '../../../fx/brush/light-tree';
import { Maelstrom } from '../../../fx/brush/maelstrom';
import { sashSpec } from '../../../fx/brush/sash';
import { BROODING, StormSky } from '../../../fx/brush/storm-sky';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp, under } from '../../kit';
import { airAround, burst, floatRocks, glints, golden, groundPaint, inky, violet } from '../brushes';
import { guardEye } from '../held/storm/eye-guard';

/** Sütunların ilk indiği an, inişler arası süre, susma, sn */
const CAGE = 2.05;
const BEAT = 0.12;
const HUSH = 3.2;
/** Çakma anları ve hasar payları. Saniyede üçü geçmez (ışığa duyarlılık sınırı). */
const FLASHES = [0, 0.13, 0.29] as const;
const SHARES = [0.7, 0.15, 0.15] as const;
const STANDS = 1.15;
const DIES = 1.75;
const REDRAW = 0.11;
const PILLARS = 8;
const RING = 8;
/** Girdabın yarıçapı, ortasının yükselişi, hedeften yüksekliği, kahramandan en az uzaklığı */
const SWIRL = { radius: 36, lift: 4, high: 11.5, away: 23 } as const;
const CASTER_CLEAR = 4.5;
const SOUND_SPEED = 343;
const EARTH = new THREE.Color('#5d4636');
const LIGHT = new THREE.Color(0.66, 0.52, 0.95);
const UP = new THREE.Vector3(0, 1, 0);

const HELIX = sashSpec({ face: -0.3, dry: 0.35, wrap: true, wobble: 0.12, flow: 0 });
const HOOP = sashSpec({ face: 1, dry: 0.4, wrap: true, wobble: 0.08 });
const BELT = sashSpec({ face: -0.35, flow: 1, dry: 0.35, wobble: 0.1 });
const FLAME = sashSpec({ draw: 0.14, hold: 0, fade: 0.24, dry: 0.25, heat: 1 });
const RAY: LineShape = { width: 1, end: 1, rough: 0.03, tone: 1 };
const SPARK = glintSpec({ ease: 0.25 });
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const verdict: Stage = (a) => {
  const swirl = a.take('maelstrom', () => new Maelstrom(SWIRL.radius, SWIRL.lift)), clouds = a.take('sky-brooding', () => new StormSky(BROODING)), cage = a.take('light-cage', () => new LightTree(2500)), spear = a.take('light-tree', () => new LightTree()), far = a.take('light-tree', () => new LightTree());
  const sky = violet(a), gold = golden(a, 'near', 170), rings = golden(a, 'rings', 90, 72), ink = inky(a), dust = motes(a), stars = glints(a), chunks = debris(a), rocks = floatRocks(a), halo = groundPaint(a, 'halo', 12, '#ffbe4a', 1.5), crack = groundPaint(a, 'star', 6, '#ffb03c', 1.6), glow = a.lamp('#ffc26a'), rim = a.lamp('#a77dff');
  const { rng, ctx } = a, hit = a.num.impactAt, hub = a.target, core = hub.clone(), base = new THREE.Vector3(), slid = new THREE.Vector3(), hero = a.origin, tip = a.spot(0.4, 0.5, new THREE.Vector3()), eye = new THREE.Vector3(), way = new THREE.Vector3(), side = new THREE.Vector3(), lean = new THREE.Vector3(); a.end = 9.5; guardEye(a); a.hunt();
  hub.y = a.ground(hub.x, hub.z); tip.y = hero.y + 2.1; let drawn = -1, flame = 0;
  const feet = Array.from({ length: PILLARS }, () => new THREE.Vector3()), tops = feet.map(() => new THREE.Vector3());
  /** Girdabın gözü ve sütunların yeri avla yürür; kafes inince ikisi de `core`da kalır, yalnız son çizgi avın üstüne düşer. */
  const seat = (): void => {
    core.copy(hub); a.spot(Math.max(0, SWIRL.away - core.distanceTo(hero)), 0, eye, core).y = Math.max(core.y, hero.y, eye.y) + SWIRL.high; swirl.object.position.copy(eye); rocks.center.copy(core); if (base.lengthSq()) sky.shift.copy(rings.shift.subVectors(core, base));
    feet.forEach((f, i) => { const s = ((i * 3) % PILLARS + 0.5) * (TAU / PILLARS); if (a.spot(Math.sin(s) * RING, Math.cos(s) * RING, f, core).distanceTo(hero) < CASTER_CLEAR) a.spot(Math.sin(s) * 3, Math.cos(s) * RING * 1.4, f, core); tops[i]!.set(eye.x + (f.x - core.x) * 1.25, eye.y + 1.2, eye.z + (f.z - core.z) * 1.25); });
  };
  const lay = under(core, () => halo.place(ctx.terrain, core.x, core.z, a.cast.seed)); seat();
  /** Kayan kuşak demetine dünya noktası */
  const onSlid = (v: THREE.Vector3): THREE.Vector3 => slid.copy(v).sub(rings.shift);
  /** Kalın gövde, kenarında iki ince tel, dibinde saçaklar */
  const pillar = (into: LightTree, top: THREE.Vector3, foot: THREE.Vector3, wide: number, from: number, to: number): void => {
    into.line(top, foot, Object.assign(RAY, { width: wide * 0.36, end: wide * 1.3, rough: 0.022, tone: 1, from, to }), rng); into.line(top, foot, Object.assign(RAY, { width: wide * 0.24, end: wide * 0.2, rough: 0.06, tone: 0.6 }), rng); into.line(top, foot, Object.assign(RAY, { width: wide * 0.2, end: wide * 0.3, rough: 0.05, tone: 0.1 }), rng);
    for (let k = 0; k < 6; k++) { const s = (k / 6) * TAU + rng.range(-0.4, 0.4), r = wide * rng.range(0.9, 2.1); p[0].copy(foot).setY(foot.y - 0.1); p[1].set(foot.x + Math.cos(s) * r, foot.y + wide * rng.range(0.5, 2.2), foot.z + Math.sin(s) * r); into.line(p[0], p[1], Object.assign(RAY, { width: wide * rng.range(0.3, 0.55), end: 0, rough: 0.05, tone: k % 3 ? 0 : 0.8, from: to }), rng); }
  };
  const redraw = (): void => { cage.begin(); tops.forEach((top, i) => pillar(cage, top, feet[i]!, 0.95, i / PILLARS, (i + 1) / PILLARS)); cage.commit(); spear.begin(); p[2].copy(eye).setY(eye.y + SWIRL.lift * 0.6); pillar(spear, p[2], hub, 2.1, 0, 1); spear.commit(); };
  /** Sütuna dolanan altın ve mürekkep kuşak */
  const wind = (top: THREE.Vector3, foot: THREE.Vector3, r: number, delay: number, hold: number): void => {
    way.subVectors(top, foot); const high = way.length(); way.divideScalar(high); side.crossVectors(way, a.dir).normalize(); lean.crossVectors(way, side); HELIX.center.copy(onSlid(foot)).addScaledVector(way, 0.4); HELIX.x.copy(side); HELIX.y.copy(lean);
    for (let k = 0; k < 2; k++) {
      const from = rng.range(0, TAU), sweep = rng.range(5, 8) * (k ? -1 : 1), o = { r0: r * 1.4, r1: r * 0.45, from, sweep, rise: high * rng.range(0.6, 0.9), delay: delay + k * 0.05, draw: 0.34, hold, fade: 0.6, spin: 1.5, seed: rng.range(0, 9) };
      HELIX.center.add(rings.shift); ink.add(Object.assign(HELIX, o, { width: r * 0.34, tone: 0, heat: 0.2 })); HELIX.center.sub(rings.shift); (k ? sky : rings).add(Object.assign(HELIX, o, { width: r * 0.26, from: from + 0.05, tone: k ? -0.2 : 0.8, heat: k ? -0.3 : 0.7 }));
    }
  };
  const splash = (at: THREE.Vector3, k: number): void => {
    burst(a, gold, at, { n: 9 * k, long: [0.8 * k, 2.2 * k], width: [0.08 * k, 0.24 * k], up: [0.2, 0.92], twist: 0.12, tone: 0.8, heat: 0.8, fade: 0.45 }); burst(a, sky, onSlid(at), { n: 5 * k, long: [1 * k, 2.6 * k], width: [0.12 * k, 0.3 * k], up: [0.1, 0.7], twist: 0.2, tone: -0.2, heat: -0.2, fade: 0.5 });
    for (let i = 0; i < a.count(6 * k); i++) { const s = rng.range(0, TAU), v = rng.range(2, 5) * k; chunks.throw(ctx.terrain, at.x + Math.cos(s) * 0.5, at.y + 0.2, at.z + Math.sin(s) * 0.5, Math.cos(s) * v, rng.range(3, 6) * Math.sqrt(k), Math.sin(s) * v, rng.range(0.07, 0.26), EARTH, rng); }
  };
  const sparkle = (n: number, at: THREE.Vector3, wide: number, up: number): void => { for (let i = 0; i < a.count(n); i++) { const s = rng.range(0, TAU), r = wide * Math.sqrt(rng.next()); SPARK.at.set(at.x + Math.cos(s) * r, at.y + rng.range(0.1, 2.4), at.z + Math.sin(s) * r); SPARK.velocity.set(Math.cos(s) * rng.range(0, 1.5), rng.range(0.3, up), Math.sin(s) * rng.range(0, 1.5)); stars.add(Object.assign(SPARK, { size: rng.range(0.06, 0.22), tall: rng.range(1.2, 2.2), life: rng.range(0.6, 1.9), delay: rng.range(0, 0.6) })); } };

  a.at(0, () => {
    a.sound('storm_gather'); ctx.cameraFx.shake(0.12, 0.25); ctx.cameraFx.punch(6, hit); ctx.atmosphere.impulse(hero.x, hero.z, 5, 0.8, 0.6);
    swirl.place(eye, a.cast.seed); clouds.open(way.subVectors(eye, hero).normalize(), a.cast.seed); airAround(a, gold, 16, 3, 1.3);
    for (let i = 0; i < 9; i++) { // kahramanı saran iki turluk büyük kuşak
      BELT.center.copy(hero).setY(hero.y + 0.3 + (i % 3) * 0.55); BELT.x.copy(a.right).addScaledVector(UP, 0.3).normalize(); BELT.y.copy(a.dir).addScaledVector(UP, 0.42).normalize(); const r = rng.range(1.7, 2.3);
      gold.add(Object.assign(BELT, { r0: r * 0.75, r1: r, from: rng.range(0, TAU), sweep: rng.range(5, 8), rise: rng.range(0.7, 1.5), width: i % 3 ? 0.07 : 0.15, delay: 0.1 + i * 0.42, draw: 0.6, hold: 0.05, fade: 0.6, spin: 1.4, seed: rng.range(0, 9), tone: 0.8, heat: 0.7 }));
    }
    for (let i = 0; i < a.count(60); i++) { const s = rng.range(0, TAU), r = rng.range(3, 16); MOTE.straw.roll = s; dust.fling(MOTE.straw, hub.x + Math.cos(s) * r, hub.y + 0.4, hub.z + Math.sin(s) * r, (-Math.cos(s) - Math.sin(s)) * 2.4, rng.range(1.5, 4.5), (-Math.sin(s) + Math.cos(s)) * 2.4, rng.range(1.6, 2.8), rng.range(0.4, 1.8)); }
  });
  a.at(0.8, () => ctx.atmosphere.impulse(hub.x, hub.z, 30, -1, HUSH - 0.8));
  a.at(1.2, () => { // yerde dönen eş merkezli halkalar
    base.copy(core); for (let i = 0; i < 12; i++) { const r = 2.4 + i * 0.75, violet_ = i > 6; HOOP.center.copy(base).setY(hub.y + 0.22 + 0.03 * i); HOOP.x.copy(a.right); HOOP.y.copy(a.dir); (violet_ ? sky : rings).add(Object.assign(HOOP, { r0: r, r1: r * rng.range(0.97, 1.06), from: rng.range(0, TAU), sweep: rng.range(3.4, 5.8), width: rng.range(0.25, 0.8), delay: i * 0.09, draw: 0.6, hold: 2.6, fade: 1, spin: 0.9 - i * 0.05, seed: rng.range(0, 9), tone: violet_ ? -0.25 : 0.8, heat: violet_ ? -0.3 : 0.5 })); }
    for (let i = 0; i < a.count(18); i++) rocks.add({ angle: rng.range(0, TAU), r0: rng.range(2.5, 9), dr: 0.4, y: rng.range(0.1, 0.6), climb: rng.range(0.6, 2.6), speed: rng.range(0.15, 0.5), size: rng.range(0.14, 0.42), life: 3, turn: rng.range(0.6, 2), bob: 0.1, delay: rng.range(0, 0.6) }, EARTH);
  });
  feet.forEach((f, i) => a.at(CAGE + i * BEAT + BEAT * 0.8, () => { splash(f, 1); wind(tops[i]!, f, 0.8, 0, 1.4); ctx.cameraFx.shake(0.16, 0.14); a.sound('sword_storm_hit', f, 0.3); ctx.atmosphere.impulse(f.x, f.z, 4, 1.2, 0.4); }));
  a.at(CAGE, () => { seat(); lay(); redraw(); });
  a.at(2.2, () => ctx.audio.duck(0.45, HUSH - 2.2));
  a.at(HUSH, () => { a.sound('storm_hush'); ctx.audio.duck(0, hit - HUSH); ctx.cameraFx.desaturate(0.7, hit - HUSH); });
  FLASHES.forEach((d, i) => a.at(hit + d, () => { if (i) { redraw(); a.blast(hub, a.num.radius, SHARES[i]!); splash(feet[(i * 3) % PILLARS]!, 1.3); } }));
  a.at(hit, () => {
    crack.place(ctx.terrain, hub.x, hub.z, a.cast.seed); a.sound('bolt_strike', hub); a.sound('staff_storm_hit', hub); a.sound('thunder_far', hub, 1, ctx.camera.position.distanceTo(hub) / SOUND_SPEED); ctx.atmosphere.flash = Math.max(ctx.atmosphere.flash, 0.4);
    ctx.cameraFx.shake(1, 0.8); ctx.cameraFx.punch(9, 0.5); ctx.cameraFx.slowmo(0.3, 0.09); ctx.atmosphere.impulse(hub.x, hub.z, 60, 3, 1.5);
    a.impact(hub, { kind: 'scorch', x: hub.x, z: hub.z, radius: 9, strength: 0.8 }, { kind: 'glass', x: hub.x, z: hub.z, radius: 3.3, strength: 1 }, { kind: 'crater', x: hub.x, z: hub.z, radius: 4, strength: 1 }); for (const f of feet) a.mark({ kind: 'scorch', x: f.x, z: f.z, radius: 1.6, strength: 0.8 });
    redraw(); splash(hub, 2.6); for (const f of feet) splash(f, 1.2); wind(p[2].copy(eye), hub, 1.9, 0, 0.9); sparkle(90, hub, 10, 5); a.blast(hub, a.num.radius, SHARES[0], a.num.push);
    for (let i = 0; i < a.count(46); i++) { const s = rng.range(0, TAU), v = rng.range(5, 13), m = i % 2 ? MOTE.dust : MOTE.ember; m.roll = s; dust.fling(m, hub.x + Math.cos(s) * 2, hub.y + 0.3, hub.z + Math.sin(s) * 2, Math.cos(s) * v, rng.range(0.6, 5), Math.sin(s) * v, rng.range(0.9, 2.4), rng.range(0, 0.2)); }
  });
  a.at(hit + STANDS, () => { a.sound('rain_start', hub, 0.7); rocks.release((q, vx, vz, size) => chunks.throw(ctx.terrain, q.x, q.y, q.z, vx, 0, vz, size, EARTH, rng)); sparkle(70, hub, 11, 1.6);
    for (let i = 0; i < a.count(220); i++) { const s = rng.range(0, TAU), r = 18 * Math.sqrt(rng.next()), x = hub.x + Math.cos(s) * r, z = hub.z + Math.sin(s) * r; MOTE.sleet.floor = a.ground(x, z); dust.fling(MOTE.sleet, x, MOTE.sleet.floor + 11, z, 1.4, -17, 0.6, 0.66, rng.range(0, 3.2)); } // son damlalar
  });
  for (let i = 0; i < 7; i++) a.at(0.9 + i * 0.55 + (i % 3) * 0.12, () => { // ufukta ince mor yıldırım
    const s = rng.range(-0.75, 0.75), r = 210; p[0].copy(hero).addScaledVector(a.dir, Math.cos(s) * r).addScaledVector(a.right, Math.sin(s) * r); p[1].copy(p[0]); p[0].y = hero.y + rng.range(46, 70); p[1].y = a.ground(p[1].x, p[1].z); far.begin(); p[1].x += rng.range(-9, 9);
    far.line(p[0], p[1], Object.assign(RAY, { width: 0.9, end: 0.3, rough: 0.09, tone: 1, from: 0, to: 1 }), rng); for (let k = 0; k < 3; k++) { p[2].lerpVectors(p[0], p[1], rng.range(0.3, 0.7)); p[3].copy(p[2]).addScaledVector(a.right, rng.range(-22, 22)); p[3].y -= rng.range(8, 20); far.line(p[2], p[3], Object.assign(RAY, { width: 0.5, end: 0, rough: 0.12, from: 0.4, to: 1 }), rng); } far.commit(); drawn = 0;
  });
  return (t, dt) => {
    if (t < CAGE) { seat(); lay(); } const age = t - hit, calm = 1 - ramp(age, 2.2, 4.4), stand = 1 - ramp(age, STANDS, DIES); let near = 9; for (const d of FLASHES) if (age >= d) near = age - d;
    if (drawn >= 0) { drawn += dt; far.reveal = 1; far.fade = 1 - ramp(drawn, 0.1, 0.42); far.power = 0.9 * (0.6 + 0.4 * Math.cos(drawn * 60)); }
    if (age > 0.4 && age < DIES && Math.floor(age / REDRAW) !== Math.floor((age - dt) / REDRAW)) redraw();
    const hush = ramp(t, HUSH - 0.12, HUSH) * (age < 0 ? 1 : 0), beat = Math.exp(-near * 9);
    cage.reveal = part(t, CAGE, CAGE + PILLARS * BEAT); cage.power = age < 0 ? 0.72 - 0.35 * hush : 0.66 + 0.4 * beat; cage.wide = age < 0 ? 0.8 - 0.6 * hush : (0.85 + 0.35 * beat) * (1 - 0.5 * ramp(age, STANDS, DIES)); cage.fade = stand;
    spear.reveal = part(age, -0.05, 0.02); spear.power = 0.74 + 0.45 * beat; spear.wide = (0.85 + 0.35 * beat) * (1 - 0.55 * ramp(age, STANDS, DIES)); spear.fade = stand;
    swirl.grow = ramp(t, 0.35, 2.3); swirl.eye = ramp(t, 1.5, 2.7) * (1 + 0.25 * beat); swirl.fade = calm; swirl.heat = 0.5 * ramp(t, 1.6, HUSH) * (1 - hush) + (age < 0 ? 0 : 0.35 * stand + 0.7 * beat);
    clouds.grow = 0.04 + ramp(t, 0.1, 1.8); clouds.fade = ramp(t, 0.1, 0.5) * calm; clouds.pulse = (drawn >= 0 ? 0.5 * Math.exp(-drawn * 6) : 0) + (age < 0 ? 0 : 0.8 * beat);
    halo.grow = ramp(t, 1.1, 2.4); halo.glow = 0.75 * ramp(t, 1.2, 2.2) * (1 - 0.7 * hush) + (age < 0 ? 0 : 0.8 * beat); halo.fade = 1 - ramp(age, 1.8, 4);
    crack.grow = part(age, 0, 0.2); crack.glow = 1.6 * Math.exp(-Math.max(0, age) * 0.55) * ramp(age, 0, 0.03); crack.fade = 1 - ramp(age, 4.4, a.end - hit);
    const world = ramp(t, 0.1, 1.5) * calm; a.dim(Math.min(0.95, 0.84 * world + 0.1 * hush)); a.tint(LIGHT, world);
    if (t < hit + 0.8) for (flame += dt * 34 * a.rate; flame >= 1; flame--) { p[0].copy(tip).setY(tip.y - 0.15); const s = rng.range(0, TAU), r = rng.range(0.1, 0.34); p[1].set(tip.x + Math.cos(s) * r, tip.y + 0.12, tip.z + Math.sin(s) * r); p[2].set(tip.x + Math.cos(s + 0.6) * r * 1.2, tip.y + 0.32, tip.z + Math.sin(s + 0.6) * r * 1.2); p[3].set(tip.x + Math.cos(s + 1) * r * 0.7, tip.y + rng.range(0.5, 0.95), tip.z + Math.sin(s + 1) * r * 0.7); gold.curve(Object.assign(FLAME, { width: rng.range(0.08, 0.2), seed: rng.range(0, 9), tone: rng.next() }), ...p); }
    glow.position.copy(tip); glow.intensity = 17 * ramp(t, 0, 0.6) * (1 - 0.6 * hush) * (1 - ramp(age, 0.8, 1.6)) + (age < 0 ? 0 : 24 * beat); rim.position.copy(hub).setY(hub.y + 4); rim.intensity = 90 * cage.reveal * stand * (1 - 0.8 * hush) + (age < 0 ? 0 : 420 * beat + 60 * stand);
  };
};
export const STAFF_STORM = spell('staff-storm', SPELLS['staff-storm'], { tr: 'Göğün Hükmü', en: 'Verdict of the Sky' }, verdict);
