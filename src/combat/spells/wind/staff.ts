/** Gök Kuyusu: hava asaya toplanır, yerden göğe boya kuşaklı hortum kalkar, tepesinden ejderha başı çıkar; yükü kaldırır, ansızın bırakır. */
import * as THREE from 'three';
import type { Combatant } from '../../../contracts';
import type { Body } from '../../../core/combat';
import { JADE, Sashes, sashSpec, type SashSpec } from '../../../fx/brush/sash';
import { paintWyrm } from '../../../fx/brush/wyrm';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, debris, motes, part, ramp, under } from '../../kit';
import { airAround, amber, burst, floatRocks, groundPaint, jade, jadeFunnel } from '../brushes';

const UP = new THREE.Vector3(0, 1, 0);
const RISES = 0.4;
const LET_GO = 2.35;
const DROP = 0.42;
const LIFT = 4.6;
/** Bundan geniş olan kalkmaz, m */
const HEAVY = 1.5;
const TICKS = 4;
const TALL = 17;
const FOOT = 1.1;
const MOUTH = 6.4;
const EARTH = [new THREE.Color('#a8977c'), new THREE.Color('#bdac8c'), new THREE.Color('#8f8273')] as const;
/** Hortumun yarıçapı, h metre yükseklikte */
const girth = (h: number): number => FOOT + (MOUTH - FOOT) * Math.min(1.2, h / TALL) ** 1.25;

const COIL = sashSpec({ face: -0.82, flow: 1, wrap: true, dry: 0.3, open: 1.15 });
const HALO = sashSpec({ face: -0.35, flow: 1, wrap: true, dry: 0.4, wobble: 0.35 });
const TRAIL = sashSpec({ face: -0.45, dry: 0.22, wobble: 0.18, wrap: true });
const PULL = sashSpec({ draw: 0.22, hold: -0.05, fade: 0.2, flow: 1, dry: 0.4, heat: 1.2 });

const WYRM_SIZE = 2.6;
const WYRM_BORN = 0.62;
const WYRM_TURN = 1.3;
/** Başın yandan ve bakana yakın göründüğü açı */
const WYRM_SHOWS = -0.9;
/** Başın çember yarıçapı, ilk ve son yüksekliği */
const WYRM_PATH = { radius: 8.8, low: 4.2, high: 8.4 } as const;
interface Lifted { unit: Combatant; angle: number; radius: number; high: number }

const skyWell: Stage = (a) => {
  const coil = jade(a), gold = amber(a), head = a.take('wyrm', () => new Sashes(JADE, 140, 20)), body = a.take('wyrm-body', () => new Sashes(JADE, 12, 72)), mist = jadeFunnel(a), dust = motes(a), rocks = floatRocks(a), fallen = debris(a), scour = groundPaint(a, 'swirl', 8.5, '#ffd27a'), glow = a.lamp('#ffd58a'), { rng, target } = a, hit = a.num.impactAt;
  const hub = target, base = new THREE.Vector3(), held: Lifted[] = [], tip = new THREE.Vector3(), start = WYRM_SHOWS - WYRM_TURN * 0.9, way = new THREE.Vector3(), side = new THREE.Vector3(), basis = new THREE.Matrix4(), top = new THREE.Vector3(); let spill = 0;
  hub.y = a.ground(hub.x, hub.z); a.spot(0.9, 0.45, tip).y = a.origin.y + 2.05; a.end = 5.6; a.hunt(LET_GO + DROP); const lay = under(hub, () => scour.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed));
  const put = (into: Sashes, spec: SashSpec, o: Partial<SashSpec>): void => { const { x, y } = spec; x.set(a.right.x, x.y, a.right.z); y.set(a.dir.x, y.y, a.dir.z); into.add(Object.assign(spec, { floor: hub.y - 0.1, seed: rng.range(0, 9) }, o)); };
  const tilt = (s: SashSpec, most: number): void => { const n = rng.range(0, TAU), k = rng.range(0, most); s.x.y = Math.cos(n) * k; s.y.y = Math.sin(n) * k; };
  const wind = (delay: number, t0 = false): void => { // hortumun gövdesi: dipte dar, tepede geniş ve uzun
    const h = TALL * rng.next() ** 1.5 * 0.86, rise = rng.range(1.6, 5) * (0.5 + h / TALL), k = h / TALL, loose_ = rng.range(0.55, 1.3); COIL.center.copy(hub).setY(hub.y + h); tilt(COIL, 0.3);
    put(coil, COIL, { r0: girth(h) * loose_ * 0.9, r1: girth(h + rise) * loose_ * rng.range(0.9, 1.25), from: rng.range(0, TAU), sweep: rng.range(4, 6.6), rise, width: rng.range(0.35, 1.1) + 2.4 * k * rng.next(), delay, draw: t0 ? 0.24 : rng.range(0.4, 0.6), hold: t0 ? 0.1 : -0.12, fade: rng.range(0.5, 0.75), spin: rng.range(3, 4.4) - 1.6 * k, tone: rng.next() < 0.24 ? 0.85 : rng.next() * 0.3, heat: rng.range(0.35, 0.9) });
  };
  const ring = (delay: number): void => { // gövdeden taşan geniş savruluş
    const h = rng.range(0.8, 11); HALO.center.copy(hub).setY(hub.y + h); tilt(HALO, 0.35);
    put(coil, HALO, { r0: girth(h) * 1.1, r1: girth(h) * rng.range(1.5, 2) + 1, from: rng.range(0, TAU), sweep: rng.range(2.4, 4), rise: rng.range(-0.4, 1.8), width: rng.range(0.4, 1.1), delay, draw: 0.5, hold: -0.12, fade: 0.65, spin: 1.5, tone: rng.next() * 0.9, heat: rng.range(0.5, 1) });
  };
  const loose = (n: number, delay: number, tall: number): void => {
    for (let i = 0; i < n; i++) {
      const s = rng.range(0, TAU), late = delay + rng.range(0, 0.3), r = rng.range(1.2, 5), m = i % 5 < 3 ? MOTE.leaf : i % 5 === 3 ? MOTE.straw : MOTE.dust;
      if (m === MOTE.leaf) { m.size = rng.range(0.14, 0.34); m.spin = rng.range(-7, 7); m.color.setHSL(rng.range(0.09, 0.26), rng.range(0.45, 0.7), rng.range(0.32, 0.55)); }
      dust.orbit(m, hub.x, hub.y + rng.range(0.1, 1), hub.z, s, r, rng.range(0.4, 3), rng.range(1, tall), rng.range(3, 6), rng.range(1, 2), late);
    }
  };
  a.at(0, () => {
    a.sound('staff_wind_cast'); a.ctx.atmosphere.impulse(hub.x, hub.z, 17, -1.6, 1.2); mist.shape(TALL, FOOT * 0.7, MOUTH * 0.86, 0.5);
    airAround(a, coil, 14, 0.7, 1.1); loose(a.count(36), 0.05, 2);
    for (let i = 0; i < 8; i++) { // ışık asanın ucuna sarılır
      PULL.center.copy(tip); put(gold, PULL, { r0: rng.range(1, 1.7), r1: 0.12, from: rng.range(0, TAU), sweep: rng.range(2.4, 4), rise: rng.range(-0.4, 0.4), width: rng.range(0.06, 0.16), delay: i * 0.05, spin: 5, floor: -1e4 }); }
  });
  a.at(0.14, () => { for (let i = 0; i < a.count(9); i++) { // yerdeki hava kuyunun ağzına akar
    HALO.center.copy(hub).setY(hub.y + rng.range(0.15, 0.6)); put(coil, HALO, { r0: rng.range(5, 9), r1: 0.8, from: rng.range(0, TAU), sweep: rng.range(1.6, 3), rise: rng.range(0.1, 0.8), width: rng.range(0.25, 0.7), delay: rng.range(0, 0.25), draw: 0.28, hold: -0.06, fade: 0.3, spin: 2, wobble: 0.1, face: -0.2 }); } });
  a.at(RISES, () => {
    for (let i = 0; i < a.count(34); i++) wind(rng.range(0, 0.2), true); for (let k = 0; k < 5; k++) loose(a.count(40), k * 0.34, 8);
    for (let i = 0; i < 20; i++) { const big = i < 5; rocks.center.copy(hub); rocks.add({ angle: rng.range(0, TAU), r0: rng.range(1.5, 2.6), dr: big ? rng.range(3.4, 5.4) : rng.range(1.4, 5), y: 0, climb: big ? rng.range(2, 6) : rng.range(1.4, 8.5), speed: big ? rng.range(0.7, 1.1) : rng.range(1.1, 2.2), size: big ? rng.range(0.42, 0.8) : rng.range(0.1, 0.3), life: 6, turn: rng.range(0, 6), bob: 0.2, delay: rng.range(0, 0.5) }, EARTH[i % 3]!); }
  });
  a.at(WYRM_BORN, () => {
    base.copy(hub); paintWyrm(head, WYRM_SIZE, rng, { draw: 0.16, hold: LET_GO - WYRM_BORN - 0.15, fade: 0.5 });
    for (let i = 0; i < 7; i++) { // gövde: başın ardından dönen kuşak demeti
      const lag = 0.1 + i * 0.02, len = rng.range(2.2, 3.7), drop = rng.range(3.4, 4.4) + i * 0.25; TRAIL.center.copy(hub).setY(hub.y + WYRM_PATH.low - drop);
      put(body, TRAIL, { r0: WYRM_PATH.radius * rng.range(0.6, 0.85), r1: WYRM_PATH.radius + (i - 3) * 0.13, from: start - len - lag, sweep: len, rise: drop + (i - 3) * 0.14 - 0.5, open: 0.8, width: i < 3 ? rng.range(1.2, 1.7) : rng.range(0.3, 0.7), draw: 0.25, hold: LET_GO - WYRM_BORN - 0.2, fade: 0.6, spin: WYRM_TURN, tone: [0.1, 0, 0.9, 0.2, 0.95, 0, 0.5][i]!, heat: 0.7, delay: i * 0.02 });
    }
  });
  a.at(hit, () => {
    a.sound('staff_wind_hit', hub); a.ctx.cameraFx.shake(0.45, 0.5); a.ctx.cameraFx.punch(6, 0.5); a.ctx.atmosphere.impulse(hub.x, hub.z, 22, 2, 0.5); a.impact(hub);
    burst(a, gold, hub, { n: 44, long: [2, 7.5], width: [0.18, 0.75], up: [0.08, 0.92], twist: 0.5, heat: 0.95, fade: 0.5 }); burst(a, coil, hub, { n: 14, long: [4, 7.5], width: [0.5, 1.3], up: [0.02, 0.3], twist: 0.9, tone: 0.1, heat: 0.8, fade: 0.6 });
    MOTE.dust.alpha = 0.5; for (let i = 0; i < a.count(46); i++) { const s = rng.range(0, TAU), v = rng.range(5, 14); MOTE.dust.roll = s; dust.fling(MOTE.dust, hub.x + Math.cos(s), hub.y + 0.35, hub.z + Math.sin(s), Math.cos(s) * v, rng.range(0.4, 2.4), Math.sin(s) * v, rng.range(0.8, 1.7), rng.range(0, 0.12)); }
    for (const team of ['enemy', 'neutral'] as const) for (const unit of a.ctx.combat.query(hub, a.num.radius, team, [])) if (unit.radius <= HEAVY) { if (a.hunting(unit)) a.hunt(hit); held.push({ unit, angle: Math.atan2(unit.position.z - hub.z, unit.position.x - hub.x), radius: Math.hypot(unit.position.z - hub.z, unit.position.x - hub.x), high: rng.range(0.75, 1.15) }); }
  });
  a.at(hit + 0.4, () => a.ctx.atmosphere.impulse(hub.x, hub.z, 19, -1.6, LET_GO - hit - 0.2));
  for (let i = 0; i < TICKS; i++) a.at(hit + 0.05 + i * 0.36, () => { a.blast(hub, a.num.radius, 0.13, 0); burst(a, gold, hub, { n: 14, long: [1.6, 4.4], width: [0.14, 0.5], up: [0.1, 0.8], twist: 0.7, heat: 0.8 }); });
  a.at(LET_GO, () => { // sessiz an: hortum çözülür, yük havada durur
    for (let i = 0; i < a.count(16); i++) { const h = rng.range(1, 13); HALO.center.copy(hub).setY(hub.y + h); put(coil, HALO, { r0: girth(h), r1: girth(h) * 2 + 3, from: rng.range(0, TAU), sweep: rng.range(1.2, 2.4), rise: rng.range(-1.5, 1), width: rng.range(0.3, 1.2), delay: rng.range(0, 0.2), draw: 0.4, hold: 0, fade: 0.9, spin: 0.7, flow: 0, dry: 0.6 }); }
    for (let i = 0; i < a.count(46); i++) { const s = rng.range(0, TAU), v = rng.range(4, 12); MOTE.leaf.size = rng.range(0.16, 0.36); MOTE.leaf.roll = s; dust.fling(MOTE.leaf, hub.x + Math.cos(s) * 2, hub.y + rng.range(2, 9), hub.z + Math.sin(s) * 2, Math.cos(s) * v, rng.range(0, 3), Math.sin(s) * v, rng.range(1.6, 2.6)); }
    rocks.release((p, vx, vz, size) => fallen.throw(a.ctx.terrain, p.x, p.y, p.z, vx, 1, vz, size, EARTH[1], rng));
  });
  a.at(LET_GO + DROP, () => {
    a.ctx.cameraFx.shake(0.5, 0.45); a.ctx.atmosphere.impulse(hub.x, hub.z, 20, 1.8, 1); a.sound('staff_hit', hub);
    burst(a, coil, hub, { n: 16, long: [4, 8], width: [0.4, 1.1], up: [0.02, 0.22], twist: 0.6, tone: 0.2, heat: 0.7, fade: 0.8 });
    for (const h of held) for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU), v = rng.range(2, 7); dust.fling(MOTE.dust, h.unit.position.x, hub.y + 0.3, h.unit.position.z, Math.cos(s) * v, rng.range(0.4, 2), Math.sin(s) * v, rng.range(0.6, 1.3)); }
    a.blast(hub, a.num.radius, 0.48); for (let i = 0; i < 4; i++) { const s = i * 1.6 + rng.range(-0.3, 0.3); a.mark({ kind: 'cut', x: hub.x + Math.cos(s) * 3, z: hub.z + Math.sin(s) * 3, radius: 1.8, strength: 0.8, angle: s + 1.9 }); }
  });
  return (t, dt) => {
    if (t < LET_GO) { lay(); rocks.center.copy(hub); mist.object.position.copy(hub); } if (t > WYRM_BORN) { body.shift.x = hub.x - base.x; body.shift.z = hub.z - base.z; }
    if (t > RISES + 0.2 && t < LET_GO - 0.25) for (spill += dt * 80 * a.rate; spill >= 1; spill--) if (rng.next() < 0.86) wind(0); else ring(0);
    coil.sway = 0.9; mist.grow = ramp(t, RISES, hit + 0.15); mist.fade = 0.8 * (1 - ramp(t, LET_GO - 0.15, LET_GO + 0.35));
    const s = start + WYRM_TURN * Math.max(0, t - WYRM_BORN), c = Math.cos(s), n = Math.sin(s), climb = (WYRM_PATH.high - WYRM_PATH.low) * ramp(t, WYRM_BORN, LET_GO + 0.4); // baş ve gövde birlikte yükselir
    body.shift.y = climb; head.object.position.copy(hub).addScaledVector(a.right, c * WYRM_PATH.radius).addScaledVector(a.dir, n * WYRM_PATH.radius); head.object.position.y += WYRM_PATH.low + climb;
    way.copy(a.right).multiplyScalar(-n).addScaledVector(a.dir, c); way.y = 0.22 + 0.12 * Math.sin(t * 5); way.normalize(); side.crossVectors(way, UP).normalize(); top.crossVectors(side, way); head.object.quaternion.setFromRotationMatrix(basis.makeBasis(way, top, side));
    scour.grow = ramp(t, 0.2, hit + 0.25); scour.glow = 0.9 * ramp(t, RISES, hit) * (1 - ramp(t, LET_GO, LET_GO + 1)); scour.fade = 1 - ramp(t, 4.2, a.end); a.dim(0.22 * ramp(t, 0, RISES) * (1 - ramp(t, LET_GO, LET_GO + 0.6)));
    glow.position.copy(t < RISES ? tip : hub); if (t >= RISES) glow.position.y += 2.6; glow.intensity = t < RISES ? 30 * ramp(t, 0, RISES) : (60 + 260 * Math.exp(-Math.max(0, t - hit) * 5)) * ramp(t, RISES, hit) * (1 - ramp(t, LET_GO, LET_GO + 0.5));
    const high = ramp(t, hit, hit + 0.8) * (1 - part(t, LET_GO + 0.1, LET_GO + DROP) ** 2);
    if (t < LET_GO + DROP + 0.03) for (const h of held) if (h.unit.alive && !(h.unit as Body).steered) { h.angle += dt * 3.2 * high; h.radius += (2.2 - h.radius) * dt * 1.6 * high; const { position } = h.unit; position.x = hub.x + Math.cos(h.angle) * h.radius; position.z = hub.z + Math.sin(h.angle) * h.radius; position.y = a.ground(position.x, position.z) + LIFT * h.high * high; }
  };
};
export const STAFF_WIND = spell('staff-wind', SPELLS['staff-wind'], { tr: 'Gök Kuyusu', en: 'Skywell' }, skyWell);
