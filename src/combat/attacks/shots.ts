/** Uzaktan temel saldırılar: asanın tebeşir burgusu ve yayın düz oku. Element yok; mühür ışığı, tahta, saman. */
import * as THREE from 'three';
import { strokeSpec } from '../../fx/strokes';
import { spell, type Act, type Stage } from '../act';
import { ATTACKS } from '../balance';
import { MOTE, TAU, arrow, motes, part, strokes } from '../kit';
import { across, aim, type Shot } from '../spells/bow';
import { flare, gilt, ink } from './strike';

const p = new THREE.Vector3();
const q = new THREE.Vector3();

/** Hedef uçuş sürerken siperin arkasına girdi: atış önündeki duvara gider. */
const wall = (a: Act, shot: Shot, at: THREE.Vector3, end: THREE.Vector3): void => { shot.way.subVectors(end, at).normalize(); end.copy(at).addScaledVector(shot.way, a.reach(at, shot.way, shot.length)); shot.unit = null; };

// --- Asa: havaya çizilip fırlatılan burgu; vurduğu yerde yarım kalmış küçük bir işaret açar ---

const TWIST_SPEED = 40;
/** Burgunun iki kıvrımı arasındaki yol, m */
const PITCH = 0.45;
const SWAY = 0.3;
const COIL = strokeSpec({ draw: 0.05, hold: 0.02, fade: 0.17, spin: 9, ink: gilt(0.5), edge: ink(1.2, 0.84, 0.42), glow: 0.25 });
const TRAIL = strokeSpec({ sweep: 0, draw: 0.02, hold: 0.03, fade: 0.24, ink: new THREE.Color('#5a3d52'), edge: gilt(0.5), glow: 0.05 });
const SIGN = strokeSpec({ draw: 0.08, hold: 0.06, fade: 0.26, ink: gilt(0.45), edge: ink(1.2, 0.86, 0.46), glow: 0.22 });

const twist: Stage = (a) => {
  const brush = strokes(a), dust = motes(a), glow = a.lamp('#ffb48c'), { rng, num } = a, shot = aim(a), side = new THREE.Vector3(), top = new THREE.Vector3(), at = shot.from.clone(), last = shot.from.clone(), goal = shot.to.clone(); across(shot.way, side, top);
  if (!shot.unit) { const free = a.reach(shot.from, shot.way, Math.min(num.range, shot.length + 2)); goal.copy(shot.from).addScaledVector(shot.way, free); }
  const flies = Math.max(0.05, shot.from.distanceTo(goal) / TWIST_SPEED), lands = num.impactAt + flies, bow = rng.range(-1, 1) * SWAY; a.end = lands + 0.9; let count = 0;
  a.at(0, () => { a.sound('staff_shot'); for (let i = 0; i < 2; i++) { SIGN.center.copy(shot.from); SIGN.x.copy(side); SIGN.y.copy(top); brush.add(Object.assign(SIGN, { r0: 0.42, r1: 0.12 + i * 0.16, from: i * 2.6, sweep: 3.6, width: 0.05, delay: 0, draw: num.impactAt, hold: 0, fade: 0.07 })); } });
  a.at(lands, () => {
    a.impact(goal); const met = a.blast(goal) > 0; a.ctx.atmosphere.impulse(goal.x, goal.z, 3, 0.9, 0.4);
    if (met) { a.sound('staff_hit', goal, 1, 0, rng.range(0.96, 1.06)); a.kick(shot.way, 0.012, 0.22); a.ctx.cameraFx.shake(0.08, 0.1); flare(a, { brush, dust }, goal, shot.way, 0.6); } else a.sound('seal_chalk', goal, 0.5, 0, 1.5); // boşta tebeşir ufalanır
    for (let i = 0; i < (met ? 3 : 1); i++) { SIGN.center.copy(goal); SIGN.x.copy(side); SIGN.y.copy(top); brush.add(Object.assign(SIGN, { r0: 0.3 + i * 0.3, r1: 0.42 + i * 0.34, from: i * 2.2 + bow, sweep: i % 2 ? -4.1 : 3.5, width: 0.09 - i * 0.02, delay: i * 0.018, draw: 0.08, hold: 0.06, fade: 0.26 })); }
    for (let i = 0; i < (met ? 5 : 2); i++) { const s = (i / 5) * TAU + bow; q.copy(side).multiplyScalar(Math.cos(s)).addScaledVector(top, Math.sin(s)); TRAIL.center.copy(goal).addScaledVector(q, 0.35); TRAIL.x.copy(q); TRAIL.y.copy(top); brush.add(Object.assign(TRAIL, { r0: rng.range(0.6, 1.3), r1: 0.04, width: 0.05, draw: 0.05 })); }
    for (let i = 0; i < a.count(12); i++) { MOTE.dust.roll = i; MOTE.dust.alpha = 0.3; dust.fling(MOTE.dust, goal.x, goal.y, goal.z, rng.range(-2, 2), rng.range(-0.5, 2), rng.range(-2, 2), rng.range(0.4, 0.8)); } MOTE.dust.alpha = 0.45;
  });
  return (t) => {
    const k = part(t, num.impactAt, lands), age = t - lands; glow.intensity = t < num.impactAt ? 0 : age < 0 ? 9 : 34 * Math.exp(-age * 16); if (age >= 0) { glow.position.copy(goal); return; }
    if (shot.unit) { if (a.sees(at, shot.unit)) goal.copy(shot.unit.position).setY(shot.unit.position.y + shot.unit.height * 0.6); else wall(a, shot, at, goal); } const far = k * flies * TWIST_SPEED;
    for (; count * PITCH < far; count++) { // yol, zamandan değil uzaklıktan ölçülür
      const s = (count * PITCH) / (flies * TWIST_SPEED); at.lerpVectors(shot.from, goal, s).addScaledVector(side, Math.sin(s * Math.PI) * bow * 3).addScaledVector(top, Math.sin(s * Math.PI) * 0.35);
      COIL.center.copy(at); COIL.x.copy(side); COIL.y.copy(top); brush.add(Object.assign(COIL, { r0: 0.2, r1: 0.05, from: count * 1.9, sweep: 4.4, rise: -PITCH * 1.6, width: 0.075 }));
      q.subVectors(at, last); const len = q.length(); if (len > 1e-3) { TRAIL.center.copy(last); TRAIL.x.copy(q).divideScalar(len); TRAIL.y.copy(top); brush.add(Object.assign(TRAIL, { r0: len * 1.6, r1: 0, width: 0.08, draw: 0.02 })); } last.copy(at);
    }
    glow.position.copy(at);
  };
};

// --- Yay: tek düz çizgi; ok saplandığı yerde kalır ---

const ARROW_SPEED = 115;
const STUCK_SECONDS = 3;
const THREAD = strokeSpec({ sweep: 0, r1: 0, hold: 0.02, fade: 0.2, ink: new THREE.Color('#7d6258'), edge: ink(0.6, 0.44, 0.25), glow: 0 });
const SPLINTER = strokeSpec({ sweep: 0, draw: 0.04, hold: 0.02, fade: 0.16, ink: new THREE.Color('#8a5a30'), edge: ink(1.1, 0.76, 0.38), glow: 0.15 });

const loose: Stage = (a) => {
  const shaft = arrow(a), brush = strokes(a), dust = motes(a), { rng, num, cast } = a, shot = aim(a), side = new THREE.Vector3(), top = new THREE.Vector3(), end = shot.to.clone(), hold = new THREE.Vector3(), lead = shot.unit ? shot.to.clone().sub(shot.unit.position) : hold; across(shot.way, side, top);
  const most = Math.min(num.range, shot.length + 3), free = shot.unit ? 0 : a.reach(shot.from, shot.way, most), gone = !shot.unit && free >= most; if (!shot.unit) end.copy(shot.from).addScaledVector(shot.way, free);
  const length = shot.from.distanceTo(end), lands = num.impactAt + length / ARROW_SPEED, full = cast.power >= 1; a.end = lands + STUCK_SECONDS;
  a.at(0, () => {
    a.sound('bow_loose', a.origin, 0.6 + 0.4 * cast.power); shaft.tint('#ffe2a3'); shaft.object.visible = true;
    for (let i = 0; i < (full ? 3 : 1); i++) { THREAD.center.copy(shot.from).addScaledVector(side, (i - 1) * 0.07); THREAD.x.copy(shot.way); THREAD.y.copy(top); brush.add(Object.assign(THREAD, { r0: length, r1: i ? rng.range(-0.1, 0.1) : 0, width: i ? 0.025 : 0.06, draw: length / ARROW_SPEED, delay: i * 0.008 })); }
  });
  a.at(lands, () => {
    if (gone) { shaft.object.visible = false; return; } // göğe atılan ok görünmez olur, havada asılı kalmaz
    a.impact(end);
    if (shot.unit) { a.sound('bow_hit', end, 0.6 + 0.4 * cast.power, 0, 1.15 - 0.15 * cast.power); hold.subVectors(end, shot.unit.position); a.hurt(shot.unit, 1, shot.way.x, shot.way.z, num.push * cast.power); a.kick(shot.way, 0.018 * cast.power, 0.24); a.ctx.cameraFx.shake(0.12 * cast.power, 0.12); flare(a, { brush, dust }, end, shot.way, 0.5 + 0.5 * cast.power); } else a.sound('step_wood', end, 0.7, 0, 1.3);
    for (let i = 0; i < (shot.unit ? 5 : 2); i++) { const s = (i / 5) * TAU + rng.range(-0.3, 0.3); q.copy(side).multiplyScalar(Math.cos(s)).addScaledVector(top, Math.sin(s)).addScaledVector(shot.way, -0.8).normalize(); SPLINTER.center.copy(end).addScaledVector(q, 0.12); SPLINTER.x.copy(q); SPLINTER.y.copy(top); brush.add(Object.assign(SPLINTER, { r0: rng.range(0.4, 0.95) * cast.power, r1: 0.03, width: 0.045 })); }
    for (let i = 0; i < a.count(14); i++) { const v = rng.range(1, 5); MOTE.straw.roll = i; MOTE.straw.size = rng.range(0.12, 0.3); dust.fling(MOTE.straw, end.x, end.y, end.z, -shot.way.x * v + rng.range(-1.5, 1.5), rng.range(0, 3), -shot.way.z * v + rng.range(-1.5, 1.5), rng.range(0.4, 0.9)); } MOTE.straw.size = 0.4;
  });
  return (t) => { const age = t - lands; if (age < 0 && shot.unit && !a.sees(p.lerpVectors(shot.from, end, part(t, num.impactAt, lands)), shot.unit)) wall(a, shot, p, end); if (age < 0 && shot.unit) { q.copy(shot.unit.position).add(lead); end.copy(q); shot.way.subVectors(end, shot.from).normalize(); } if (age < 0) p.lerpVectors(shot.from, end, part(t, num.impactAt, lands)); else if (shot.unit) p.addVectors(shot.unit.position, hold); else p.copy(end); p.addScaledVector(shot.way, 0.12); shaft.aim(p, shot.way); shaft.heat = age < 0 ? 0.25 : 0.2 * Math.exp(-age * 8); };
};

export const STAFF_SHOT = spell('staff-shot', ATTACKS['staff-shot'], { tr: 'Asa', en: 'Staff' }, twist);
export const BOW_SHOT = spell('bow-shot', ATTACKS['bow-shot'], { tr: 'Yay', en: 'Bow' }, loose);
