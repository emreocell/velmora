/** Kor Yağmuru: saplanan ok göğe işaret verir, gökte yanan bulut burulur; alev okları perde perde yağar, ardından dev ok iner ve yanan bir ok tarlası bırakır. */
import * as THREE from 'three';
import { billowSpec } from '../../../../fx/arcane/billow';
import { brushSpec } from '../../../../fx/arcane/brush';
import { tongueSpec } from '../../../../fx/tongues';
import type { Stage } from '../../../act';
import { MOTE, TAU, arrow, debris, motes, part, ramp, shock, tongues } from '../../../kit';
import { UP, billows, brushes, groundPaint } from '../../arcane-kit';
import { across, aim } from '../../bow';
import { loose } from '../loose';
import { COMET, COMET_FLIES, GREAT_LONG, emberCloud, greatArrow } from '../rain';
import { Strands, strandSpec } from '../strands';

const ARROW_FLIES = 0.09;
/** Ok saplandıktan sonra dev okun inişi, sn */
const FUSE = 1;
const GREAT_FLIES = 0.22;
const GREAT_FALL = 26;
/** Bulutun yeri: hedefin ardı ve üstü, m; göze doğru eğilir */
const CLOUD = { beyond: 19, high: 11, tilt: -0.3, spin: 0.5 } as const;
const PUFFS = 64;
/** Yağmurun başı ve sonu, saplanmadan sonra sn; saniyede düşen ok */
const RAIN = { from: 0.26, to: 1.9, rate: 84, wide: 7 } as const;
/** Kahramanın çevresi yağmursuz kalır, m */
const SAFE = 3.2;
/** Hedefin göze bakan önü de boş kalır: yarı en, m */
const CLEAR = 1.1;
/** Dev ok hedefin biraz ardına saplanır, m; saplı kalır, sonra ufalanır sn */
const GREAT_BEHIND = 1.7;
const STANDS = 1.7;
const CRUMBLES = 1.1;
const CHAR = 7.5;
const DROP = strandSpec({});
const LICK = tongueSpec({ drag: 2.5 });
const TRAIL = brushSpec({ fray: 0.8 });
const PUFF = billowSpec({});
const SOOT = billowSpec({ drag: 2.6 });
const ONE = new THREE.Vector3(1, 1, 1);
const DUSK = new THREE.Color('#ff9a78');
const spun = new THREE.Matrix4();
const ROCK = new THREE.Color('#4a2c30');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

export const emberRain: Stage = (a) => {
  const shaft = arrow(a), cloud = a.take('ember-cloud', emberCloud), great = a.take('great-arrow', greatArrow), rain = a.take('comets', () => new Strands(170, 14, COMET)), brush = brushes(a, 'fire'), flames = tongues(a), dust = motes(a), rocks = debris(a), vapor = billows(a, 'storm'), soot = billows(a, 'smoke'), lid = new THREE.Matrix4(), burn = groundPaint(a, 'char', CHAR), wave = shock(a, 11, '#ffb45c', '#8a5a46'), sky = a.lamp('#ff7a32'), glow = a.lamp('#ff9a44'), release = loose(a, 'bow-fire', 2);
  const { rng } = a, hit = a.num.impactAt, burst = hit + FUSE, shot = aim(a), stuck = shot.to.clone(), hold = new THREE.Vector3(), base = shot.to.clone(), foot = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3(); across(shot.way, side, top); base.y = a.ground(base.x, base.z); a.end = 5.6; let drops = 0, sparks = 0;
  /** Yağmurun yönü: sağdan ve öteden eğik iner */
  const slant = new THREE.Vector3().addScaledVector(a.right, -0.4).addScaledVector(a.dir, -0.6).addScaledVector(UP, -1).normalize(), away = slant.clone().negate();
  const around = (r: number, out: THREE.Vector3): number => { const s = rng.range(0, TAU); out.set(base.x + Math.cos(s) * r, 0, base.z + Math.sin(s) * r); out.y = a.ground(out.x, out.z); return s; };
  const stroke = (from: THREE.Vector3, to: THREE.Vector3, bow: number): void => { TRAIL.a.copy(from); TRAIL.d.copy(to); for (const [v, k] of [[TRAIL.b, 0.33], [TRAIL.c, 0.66]] as const) v.lerpVectors(from, to, k).addScaledVector(side, rng.range(-bow, bow)).addScaledVector(top, rng.range(-bow, bow) * 0.6); };
  const land = (delay: number): void => { // bir okun düştüğü yer: kısa alev ve kor
    for (let i = 0; i < 2; i++) { const s = rng.range(0, TAU); flames.add(Object.assign(LICK, { x: p.x, y: p.y + 0.05, z: p.z, vx: Math.cos(s) * 1.5, vy: rng.range(1, 3), vz: Math.sin(s) * 1.5, dx: Math.cos(s) * 0.4, dy: 1, dz: Math.sin(s) * 0.4, length: rng.range(0.5, 1.2), width: rng.range(0.14, 0.3), delay, life: rng.range(0.3, 0.55), curl: rng.range(-1, 1), heat: rng.range(0.8, 1.1) })); }
    for (let i = 0; i < a.count(4); i++) { const s = rng.range(0, TAU); MOTE.ember.size = rng.range(0.05, 0.11); dust.fling(MOTE.ember, p.x, p.y + 0.1, p.z, Math.cos(s) * 3, rng.range(2, 5), Math.sin(s) * 3, rng.range(0.4, 0.9), delay); }
    MOTE.dust.roll = delay * 90; dust.fling(MOTE.dust, p.x, p.y + 0.15, p.z, rng.range(-1, 1), 0.8, rng.range(-1, 1), 0.7, delay);
  };
  a.at(0, () => { a.sound('bow_draw'); a.sound('bow_fire_cast', a.origin, 1, 0.12); shaft.tint('#ff4a1c'); shaft.object.visible = true; a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -1, 0.3); });
  a.at(hit - ARROW_FLIES, () => { a.sound('bow_loose'); for (let i = 0; i < 5; i++) { stroke(shot.from, shot.to, i ? 0.45 : 0); brush.add(Object.assign(TRAIL, { width: i ? 0.14 : 0.42, delay: i * 0.012, draw: ARROW_FLIES, hold: 0.05, fade: 0.3 + i * 0.08, heat: 1, lift: 0 })); } });
  a.at(hit, () => {
    if (shot.unit && !a.sees(shot.from, shot.unit)) shot.unit = null; if (shot.unit) { hold.subVectors(stuck, shot.unit.position); a.hurt(shot.unit, 0.2, shot.way.x, shot.way.z, 1); } a.sound('bow_fire_hit', shot.to); a.ctx.cameraFx.shake(0.14, 0.14); a.impact(shot.to); a.ctx.atmosphere.impulse(base.x, base.z, 10, -1.1, 0.8);
    cloud.object.position.copy(base).addScaledVector(a.dir, CLOUD.beyond).y += CLOUD.high; cloud.object.quaternion.setFromAxisAngle(a.right, CLOUD.tilt); q.copy(cloud.object.position); lid.compose(q, cloud.object.quaternion, ONE);
    const n = a.count(PUFFS); for (let i = 0; i < n; i++) { // gözün çevresine dizilen kor bulutları; içten aydınlanır
      const k = Math.sqrt(rng.next()), s = i * 2.4, r = 6.5 + 8.5 * k; vapor.add(Object.assign(PUFF, { x: Math.cos(s) * r, y: rng.range(1.6, 3.8) - 1.2 * k, z: Math.sin(s) * r, vx: 0, vy: 0, vz: 0, size: 0.8, endSize: rng.range(2.1, 3.6) * (1.15 - 0.35 * k), delay: 0.12 + 0.45 * k + rng.range(0, 0.1), life: RAIN.to + rng.range(0.8, 1.6), rise: 0, stretch: rng.range(1.2, 1.7), heat: rng.range(0.7, 1.15) }));
    }
    for (let i = 0; i < 5; i++) { stroke(stuck, q, i ? 1.6 : 0.2); brush.add(Object.assign(TRAIL, { width: i ? 0.18 : 0.5, delay: i * 0.03, draw: 0.2, hold: 0.06, fade: 0.35, heat: 1.05, lift: 0.6 })); } // göğe çıkan işaret
    for (let i = 0; i < a.count(26); i++) dust.fling(MOTE.ember, stuck.x, stuck.y, stuck.z, rng.range(-2, 2), rng.range(5, 13), rng.range(-2, 2), rng.range(0.5, 1.2));
  });
  a.at(burst - GREAT_FLIES, () => { base.set(stuck.x, a.ground(stuck.x, stuck.z), stuck.z); foot.copy(base).addScaledVector(a.dir, GREAT_BEHIND); foot.y = a.ground(foot.x, foot.z); great.object.quaternion.setFromUnitVectors(UP, away); burn.place(a.ctx.terrain, base.x, base.z, a.cast.seed); wave.place(a.ctx.terrain, base, a.cast.seed); a.ctx.audio.duck(0.45, 0.25); });
  a.at(burst, () => {
    a.sound('bow_fire_hit', base, 1, 0, 0.7); a.sound('staff_fire_hit', base, 0.7, 0.03, 0.9); a.ctx.cameraFx.shake(0.6, 0.55); a.ctx.cameraFx.punch(6, 0.35); a.ctx.atmosphere.impulse(base.x, base.z, 17, 2.3, 1);
    a.mark({ kind: 'scorch', x: base.x, z: base.z, radius: 5, strength: 1 }); a.mark({ kind: 'crater', x: foot.x, z: foot.z, radius: 1.8, strength: 0.8 }); a.blast(base, a.num.radius, 0.8);
    for (let i = 0; i < 9; i++) { const s = rng.range(0, TAU); q.copy(foot).addScaledVector(away, rng.range(9, 16)); p.set(foot.x + Math.cos(s) * 0.8, foot.y + 0.3, foot.z + Math.sin(s) * 0.8); stroke(q, p, 0.7); brush.add(Object.assign(TRAIL, { width: rng.range(0.2, 0.7), delay: 0, draw: 0.04, hold: 0.05, fade: rng.range(0.25, 0.55), heat: rng.range(0.8, 1.1), lift: 1 })); }
    for (let i = 0; i < a.count(80); i++) { // yere yatan alev tacı; göze bakan yan boştur
      const s = around(rng.range(0.6, 1.8), p), v = rng.range(6, 15), front = -(Math.cos(s) * a.dir.x + Math.sin(s) * a.dir.z); if (front > 0.45) continue; q.set(Math.cos(s), rng.range(0.1, 1), Math.sin(s)).normalize();
      flames.add(Object.assign(LICK, { x: p.x, y: p.y + 0.1, z: p.z, vx: q.x * v, vy: q.y * v * 0.6, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(1.1, 2.6), width: rng.range(0.14, 0.4), delay: rng.range(0, 0.08), life: rng.range(0.35, 0.75), curl: rng.range(-1.1, 1.1), heat: rng.range(0.75, 1.1) }));
    }
    for (let i = 0; i < a.count(60); i++) { // okun geldiği yöne geri fışkıran sütun
      const v = rng.range(5, 15); q.copy(away).addScaledVector(a.right, rng.range(-0.75, 0.75)).addScaledVector(a.dir, rng.range(-0.2, 0.7)).normalize(); flames.add(Object.assign(LICK, { x: foot.x + rng.range(-0.9, 0.9), y: foot.y + 0.1, z: foot.z + rng.range(-0.9, 0.9), vx: q.x * v, vy: q.y * v, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(1.8, 4.2), width: rng.range(0.2, 0.6), delay: rng.range(0, 0.16), life: rng.range(0.4, 0.95), curl: rng.range(-1.3, 1.3), heat: rng.range(0.7, 1.1) }));
    }
    for (let i = 0; i < a.count(16); i++) { const s = around(rng.range(0.6, 2), p); if (Math.cos(s) * a.dir.x + Math.sin(s) * a.dir.z < -0.1) continue; const v = rng.range(4, 10); soot.add(Object.assign(SOOT, { x: p.x, y: p.y + 0.6, z: p.z, vx: Math.cos(s) * v, vy: rng.range(2, 7), vz: Math.sin(s) * v, size: 0.5, endSize: rng.range(1, 2.1), delay: rng.range(0.02, 0.14), life: rng.range(1.1, 2.1), rise: 0.8, stretch: 1.1, heat: rng.range(0.5, 0.9) })); }
    for (let i = 0; i < a.count(130); i++) { const s = around(rng.range(0.3, 2), p), v = rng.range(3, 12), m = i % 4 ? MOTE.ember : MOTE.ash; m.roll = s; if (i % 4) m.size = rng.range(0.05, 0.16); dust.fling(m, p.x, p.y + 0.3, p.z, Math.cos(s) * v, rng.range(3, 12), Math.sin(s) * v, rng.range(0.9, 2.8), rng.range(0, 0.2)); }
    for (let i = 0; i < a.count(30); i++) { const s = around(1, p), v = rng.range(6, 13); MOTE.dust.roll = s; dust.fling(MOTE.dust, p.x, p.y + 0.3, p.z, Math.cos(s) * v, rng.range(0.4, 1.4), Math.sin(s) * v, rng.range(0.6, 1.2)); }
    for (let i = 0; i < a.count(20); i++) { const s = around(0.8, p); rocks.throw(a.ctx.terrain, p.x, p.y + 0.3, p.z, Math.cos(s) * rng.range(3, 8), rng.range(4, 9), Math.sin(s) * rng.range(3, 8), rng.range(0.05, 0.18), ROCK, rng); }
  });
  a.at(burst + STANDS, () => { for (let i = 0; i < a.count(90); i++) { p.copy(foot).addScaledVector(away, rng.range(0.5, GREAT_LONG)); const m = i % 3 ? MOTE.ember : MOTE.ash; m.roll = i; if (i % 3) m.size = rng.range(0.05, 0.14); dust.fling(m, p.x + rng.range(-0.4, 0.4), p.y, p.z + rng.range(-0.4, 0.4), rng.range(-1, 1), rng.range(0.3, 2.4), rng.range(-1, 1), rng.range(1, 2.2), rng.range(0, CRUMBLES * 0.8)); } });
  return (t, dt) => {
    release(t, dt); const age = t - burst, since = t - hit, drop = part(t, burst - GREAT_FLIES, burst), flown = part(t, hit - ARROW_FLIES, hit), shut = ramp(t, hit + RAIN.to, hit + RAIN.to + 1.3);
    if (since >= 0 && age < 0 && shot.unit) { stuck.copy(shot.unit.position).add(hold); if (drop <= 0) base.set(stuck.x, a.ground(stuck.x, stuck.z), stuck.z); }
    if (since < 0) p.copy(shot.from).addScaledVector(shot.way, 0.35 + (shot.length - 0.35) * flown); else p.copy(stuck).addScaledVector(shot.way, 0.2); shaft.aim(p, shot.way); shaft.heat = 0.9; if (age >= 0) shaft.object.visible = false;
    cloud.grow = since < 0 ? 0 : 1 - (1 - part(since, 0.1, 0.75)) ** 2; cloud.phase = since < 0 ? 0 : ramp(since, 0.2, 0.9) * (1 - shut); cloud.flash = age < 0 ? drop : Math.exp(-age * 5); cloud.gone = shut; cloud.power = 1 - 0.4 * shut;
    if (since > 0) { vapor.frame.copy(lid).multiply(spun.makeRotationY(since * CLOUD.spin)); vapor.flash.set(cloud.object.position.x, cloud.object.position.y - 3, cloud.object.position.z, 8 * cloud.phase + 6 * shut + 5 * cloud.flash * (1 - shut)); soot.flash.set(foot.x, foot.y + 1, foot.z, age < 0 ? 0 : 2.2 * Math.exp(-age * 2.4)); }
    great.grow = drop > 0 ? 1 : 0; great.object.position.copy(foot).addScaledVector(away, GREAT_FALL * (1 - drop) - 0.9 * (age < 0 ? 0 : 1 - Math.exp(-age * 30))); great.gone = part(age, STANDS, STANDS + CRUMBLES); great.flash = age < 0 ? 1 : Math.exp(-age * 4); great.phase = age < 0 ? 1 : 1 - part(age, 0, STANDS);
    if (since > RAIN.from && since < RAIN.to) for (drops += dt * RAIN.rate * (0.45 + 0.55 * a.rate) * (age < 0 ? 1.25 : 0.7); drops >= 1; drops--) {
      around(RAIN.wide * Math.sqrt(rng.next()), p); const x = p.x - base.x, z = p.z - base.z, ahead = x * a.dir.x + z * a.dir.z; if (Math.hypot(p.x - a.origin.x, p.z - a.origin.z) < SAFE || (ahead < 0.8 && Math.abs(x * a.right.x + z * a.right.z) < CLEAR)) continue;
      DROP.root.copy(p); DROP.way.copy(slant); DROP.way.x += rng.range(-0.05, 0.05); DROP.way.z += rng.range(-0.05, 0.05); DROP.way.normalize(); rain.add(Object.assign(DROP, { length: rng.range(1.4, 2), width: rng.range(0.38, 0.62), life: COMET_FLIES + rng.range(1.1, 1.9), fade: rng.range(0.6, 1), heat: rng.range(0.9, 1.15) }), rng.next()); land(COMET_FLIES);
    }
    if (age > 0 && age < STANDS) for (sparks += dt * 40 * a.rate; sparks >= 1; sparks--) { // dev okun gövdesini yalayan alev
      p.copy(foot).addScaledVector(away, rng.range(0.4, GREAT_LONG * 0.95)); flames.add(Object.assign(LICK, { x: p.x, y: p.y, z: p.z, vx: 0, vy: rng.range(1, 3), vz: 0, dx: rng.range(-0.5, 0.5), dy: 1, dz: rng.range(-0.5, 0.5), length: rng.range(0.6, 1.5), width: rng.range(0.14, 0.34), delay: 0, life: rng.range(0.3, 0.6), curl: rng.range(-1, 1), heat: rng.range(0.7, 1.05) * (1 - 0.3 * age / STANDS) }));
    }
    wave.update(age); burn.grow = age < 0 ? 0 : 1 - Math.exp(-age * 8); burn.glow = age < 0 ? 0 : 1.1 * Math.exp(-age * 0.6); burn.fade = 1 - ramp(t, 4.5, a.end);
    a.dim(0.72 * ramp(t, 0.1, hit + 0.5) * (1 - shut)); a.tint(DUSK, 0.45 * ramp(since, 0.1, 0.8) * (1 - shut)); sky.position.copy(cloud.object.position).y -= 2; sky.intensity = since < 0 ? 0 : 130 * cloud.phase + 120 * cloud.flash * (1 - shut);
    glow.position.copy(foot).addScaledVector(a.dir, 1).y += 2.4; glow.intensity = age < 0 ? 40 * ramp(since, 0.3, 0.8) : (70 + 320 * Math.exp(-age * 4)) * (1 - ramp(age, STANDS * 0.7, STANDS + CRUMBLES));
  };
};
