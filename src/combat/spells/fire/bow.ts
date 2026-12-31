/** Kızıl İğne: yaydan iğne gibi bir ok çıkar, ardından yayın alevi kuş olur; geniş bir yay çizip oku bulur, saplandığı yerde açar. */
import * as THREE from 'three';
import { brushSpec } from '../../../fx/arcane/brush';
import { FireBird } from '../../../fx/arcane/fire-bird';
import { petalSpec } from '../../../fx/arcane/petals';
import { tongueSpec } from '../../../fx/tongues';
import { spell, type Act, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, TAU, arrow, debris, motes, part, ramp, shock, tongues } from '../../kit';
import { brushes, groundPaint, orbitStroke, petals, plume, skate, whorl } from '../arcane-kit';
import { across, aim } from '../bow';

const NEEDLE_FLIES = 0.09;
/** Ok saplandıktan sonra kuşun gelmesine geçen süre, sn */
const FUSE = 1;
const BIRD_BORN = 0.24;
const BIRD_SIZE = 4.6;
/** Kuşun yolu: menzilin payı, sağa m, yukarı m. Önce sola kıvrılıp yükselir, sağdan dolanıp dalar. */
const ROUTE = [[0.2, -1.4, 0.3], [0.42, 0.8, 1.2], [0.62, 4.6, 2.2], [0.82, 7, 3.6], [1, 5, 4.6]] as const;
/** Patlamadan yükselen kuş: boyu, çıktığı yükseklik m, süresi sn */
const RISEN_SIZE = 5.6;
const RISE_HIGH = 14;
const RISE_SECONDS = 1.25;
const REROUTE = 0.3;
/** Yerdeki alev çizgisi: yana açılması m, parça sayısı */
const FUSE_SWING = 3.4;
const FUSE_PIECES = 6;
const FLAME = petalSpec({ grow: 0.16, cup: 0.4 });
const BLOOM = [
  { n: 9, gap: 0.5, form: { length: 6.8, width: 1.7, lean: 0.95, bend: 0.5, tip: -0.9, cup: 0.35, grow: 0.22, stay: 0.32, fade: 0.6, heat: 0.92 } },
  { n: 8, gap: 0.35, form: { length: 7.6, width: 1.9, lean: 0.5, bend: 0.4, tip: 0.6, cup: 0.4, delay: 0.03, grow: 0.24, stay: 0.36, fade: 0.65, heat: 1.02 } },
  { n: 5, gap: 0.2, form: { length: 7, width: 2.2, lean: 0.14, bend: 0.25, tip: 0.7, cup: 0.5, delay: 0.06, grow: 0.26, stay: 0.4, fade: 0.7, heat: 1.1 } },
] as const;
const LICK = tongueSpec({ drag: 2.5 });
const TRAIL = brushSpec({ draw: 0.08, hold: 0.06, fade: 0.4 });
const ROCK = new THREE.Color('#4a2c30');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

export const fireBird = (a: Act): FireBird => a.take('fire-bird', () => new FireBird());

const redNeedle: Stage = (a) => {
  const shaft = arrow(a), brush = brushes(a, 'fire'), haze = brushes(a, 'smoke'), crown = petals(a, 'feather'), fuse = petals(a, 'fire'), flames = tongues(a), dust = motes(a), rocks = debris(a), bird = fireBird(a), burn = groundPaint(a, 'char', 5.5), wave = shock(a, 8, '#ffb45c', '#8a5a46'), glow = a.lamp('#ff8a3a'), warm = a.lamp('#ff7a2c');
  const { rng } = a, hit = a.num.impactAt, burst = hit + FUSE, shot = aim(a), stuck = shot.to.clone(), hold = new THREE.Vector3(), side = new THREE.Vector3(), top = new THREE.Vector3(), base = shot.to.clone(), routed = shot.to.clone(); a.end = 5.6; across(shot.way, side, top); base.y = a.ground(base.x, base.z); let trail = 0;
  const flat = Math.hypot(shot.to.x - shot.from.x, shot.to.z - shot.from.z);
  const onFuse = (k: number, off: number, out: THREE.Vector3): THREE.Vector3 => a.spot(1 + k * (flat - 1), FUSE_SWING * Math.sin(k * Math.PI) ** 1.5 + 0.4 * Math.sin(k * 11) + off, out);
  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_fire_cast', a.origin, 1, 0.12); burn.place(a.ctx.terrain, base.x, base.z, a.cast.seed); wave.place(a.ctx.terrain, base, a.cast.seed); shaft.tint('#ff4a1c'); shaft.object.visible = true; a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 7, -1, 0.3);
    const route = [shot.from.clone().addScaledVector(shot.way, 0.4), ...ROUTE.map(([k, r, h]) => { a.spot(k * flat, r, p); p.y = Math.max(p.y + 1.6, shot.from.y + (shot.to.y - shot.from.y) * k) + h; return p.clone(); }), stuck.clone()]; bird.path.points = route; bird.path.updateArcLengths();
    p.copy(shot.from).addScaledVector(shot.way, 0.35).addScaledVector(side, 0.35); for (const turn of [1, -1]) for (let i = 0; i < a.count(3); i++) { // yayın iki ucundan çıkan S
      TRAIL.a.copy(p); TRAIL.b.copy(p).addScaledVector(top, turn * rng.range(0.9, 1.2)).addScaledVector(side, 0.5 * turn); TRAIL.c.copy(p).addScaledVector(top, turn * rng.range(1, 1.5)).addScaledVector(side, -1.1 * turn); TRAIL.d.copy(p).addScaledVector(top, turn * rng.range(1.7, 2.4)).addScaledVector(side, -0.3 * turn + rng.range(-0.3, 0.3)); brush.add(Object.assign(TRAIL, { width: i ? 0.2 : 0.42, delay: 0.03 + i * 0.05, draw: 0.2, hold: 0.45, fade: 0.5, fray: 0.8 }));
    }
    for (let i = 0; i < a.count(8); i++) orbitStroke(brush, q.copy(a.origin).setY(a.origin.y + rng.range(0.15, 1.5)), rng.range(0, TAU), rng.range(-0.3, 0.3), rng.range(2, 3.2), rng.range(1.2, 2.4), 0, rng.range(1.2, 2.3), rng.range(-0.3, 0.6), { width: rng.range(0.1, 0.3), delay: rng.range(0, 0.3), draw: 0.2, hold: 0.06, fade: 0.45 });
    for (let i = 0; i < a.count(30); i++) { const s = rng.range(0, TAU), r = rng.range(1.4, 3.4); dust.fling(MOTE.ember, p.x + Math.cos(s) * r, a.origin.y + rng.range(0.1, 1.4), p.z + Math.sin(s) * r, -Math.cos(s) * r * 2.4, rng.range(0.5, 2), -Math.sin(s) * r * 2.4, rng.range(0.35, 0.8), rng.range(0, 0.2)); }
  });
  a.at(hit - NEEDLE_FLIES, () => {
    a.sound('bow_loose'); for (let i = 0; i < 4; i++) { TRAIL.a.copy(shot.from); TRAIL.d.copy(shot.to); for (const [v, k] of [[TRAIL.b, 0.33], [TRAIL.c, 0.66]] as const) v.lerpVectors(shot.from, shot.to, k).addScaledVector(side, i ? rng.range(-0.5, 0.5) : 0).addScaledVector(top, i ? rng.range(-0.3, 0.4) : 0); brush.add(Object.assign(TRAIL, { width: i ? 0.12 : 0.34, delay: i * 0.012, draw: NEEDLE_FLIES, hold: 0.04, fade: 0.3 + i * 0.08 })); }
    const n = a.count(170); for (let i = 0; i < n; i++) { // kuşun altında yerde koşan alev çizgisi
      const k = ((i % 3) * n / 3 + i / 3 + rng.next()) / n; if (k >= 1) continue; onFuse(k, rng.range(-0.3, 0.3), FLAME.root); FLAME.root.y -= 0.1; const s = rng.range(0, TAU); FLAME.out.set(Math.cos(s), 0, Math.sin(s));
      const tall = rng.next() ** 2; fuse.add(Object.assign(FLAME, { length: (0.8 + 1.6 * tall) * (0.6 + 0.5 * k), width: 0.17 + 0.28 * tall, lean: rng.range(0, 0.45), bend: rng.range(-0.7, 0.9), tip: rng.range(-1, 1), delay: k * 0.5 + (i % 3) * 0.35, stay: rng.range(0.2, 0.7), fade: rng.range(0.4, 0.8), heat: rng.range(0.95, 1.2) }));
    }
    for (let j = 0; j < FUSE_PIECES; j++) for (const off of [0, 0.35]) skate(a, brush, onFuse(j / FUSE_PIECES, off, p), onFuse((j + 1.15) / FUSE_PIECES, off, q), 0.1, rng.range(-0.3, 0.3), { width: off ? 0.2 : 0.45, delay: (j / FUSE_PIECES) * 0.6, draw: 0.14, hold: 0.7, fade: 0.8 });
  });
  a.at(hit, () => {
    if (shot.unit && !a.sees(shot.from, shot.unit)) shot.unit = null; if (shot.unit) { hold.subVectors(stuck, shot.unit.position); a.hurt(shot.unit, 0.2, shot.way.x, shot.way.z, 1); } a.sound('bow_fire_hit', shot.to); a.ctx.cameraFx.shake(0.12, 0.12); a.impact(shot.to);
    for (let i = 0; i < a.count(22); i++) dust.fling(MOTE.ember, stuck.x, stuck.y, stuck.z, -shot.way.x * rng.range(1, 6) + rng.range(-2, 2), rng.range(0, 3), -shot.way.z * rng.range(1, 6) + rng.range(-2, 2), rng.range(0.4, 1));
    for (let i = 0; i < a.count(10); i++) orbitStroke(brush, base, rng.range(0, TAU), rng.range(-0.15, 0.15), rng.range(2.4, 3.6), rng.range(0.7, 1.6), 0, rng.range(1.6, 2.8), rng.range(0.4, 2), { width: rng.range(0.12, 0.34), delay: 0.1 + i * 0.08, draw: 0.24, hold: 0.04, fade: 0.25 }); // saplanan iğne ışığı çevresine toplar
  });
  a.at(burst, () => {
    base.set(stuck.x, a.ground(stuck.x, stuck.z), stuck.z); bird.path.points = [0, 0.3, 0.65, 1].map((k) => base.clone().addScaledVector(a.dir, 4 * k * k).setY(base.y + RISE_HIGH * k)); bird.path.updateArcLengths(); const s0 = rng.range(0, TAU); for (const ring of BLOOM) whorl(a, crown, q.copy(base).setY(base.y + 0.2), ring.n, s0 + ring.n, ring.gap, ring.form, 0.25);
    for (let i = 0; i < a.count(30); i++) { const s = rng.range(0, TAU), late = i % 2 ? rng.range(0.2, 0.7) : 0, r = late ? rng.range(1, 4) : 0.4, v = rng.range(3, 8); q.set(Math.cos(s) * 0.8, rng.range(0.3, 1.3), Math.sin(s) * 0.8).normalize(); flames.add(Object.assign(LICK, { x: base.x + Math.cos(s) * r, y: base.y + (late ? rng.range(0.2, 3.5) : 0.3), z: base.z + Math.sin(s) * r, vx: q.x * v, vy: q.y * v, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(1.2, 2.8), width: rng.range(0.3, 0.8), delay: late, life: rng.range(0.35, 0.8), curl: rng.range(-1.2, 1.2), heat: rng.range(0.8, 1.2) })); }
    for (let i = 0; i < a.count(18); i++) { p.copy(base).setY(base.y + rng.range(0.6, 4.5)); orbitStroke(brush, p, rng.range(0, TAU), rng.range(0.3, 2.6), rng.range(2, 4), rng.range(4, 7), rng.range(-0.6, 0.6), rng.range(0.6, 1.3), rng.range(-1, 1), { width: rng.range(0.16, 0.5), delay: rng.range(0, 0.4), draw: 0.2, hold: 0.05, fade: 0.5, lift: rng.range(0.4, 1.6) }); }
    for (let i = 0; i < a.count(110); i++) { const s = rng.range(0, TAU), v = rng.range(3, 12), m = i % 3 ? MOTE.ember : MOTE.ash; m.roll = s; if (m === MOTE.ember) m.size = rng.range(0.05, 0.14); dust.fling(m, base.x, base.y + rng.range(0.3, 2.4), base.z, Math.cos(s) * v, rng.range(2, 10), Math.sin(s) * v, rng.range(0.9, 3), rng.range(0, 0.4)); }
    for (let i = 0; i < a.count(12); i++) { const s = rng.range(0, TAU), r = rng.range(0.2, 2.4); plume(a, haze, base.x + Math.cos(s) * r, base.y + 0.2, base.z + Math.sin(s) * r, rng.range(2.4, 6.5), rng.range(1, 2.4), { width: rng.range(0.7, 2), delay: rng.range(0.4, 1.3), draw: 0.8, hold: 0.25, fade: 1.6, lift: rng.range(0.8, 2), heat: rng.range(0.7, 1.1) }); }
    for (let i = 0; i < a.count(26); i++) { const s = rng.range(0, TAU), v = rng.range(5, 11); MOTE.dust.roll = s; dust.fling(MOTE.dust, base.x + Math.cos(s), base.y + 0.3, base.z + Math.sin(s), Math.cos(s) * v, rng.range(0.4, 1.4), Math.sin(s) * v, rng.range(0.6, 1.2)); }
    for (let i = 0; i < a.count(14); i++) { const s = rng.range(0, TAU); rocks.throw(a.ctx.terrain, base.x, base.y + 0.4, base.z, Math.cos(s) * 5, rng.range(3, 8), Math.sin(s) * 5, rng.range(0.05, 0.2), ROCK, rng); }
    a.ctx.cameraFx.shake(0.42, 0.35); a.ctx.cameraFx.punch(4, 0.25); a.ctx.atmosphere.impulse(stuck.x, stuck.z, 13, 1.9, 0.8); a.mark({ kind: 'scorch', x: stuck.x, z: stuck.z, radius: 2.6, strength: 0.9 }); a.blast(base, a.num.radius, 0.8);
  });
  return (t, dt) => {
    const flown = part(t, hit - NEEDLE_FLIES, hit), age = t - burst; if (t >= hit && t < burst && shot.unit) stuck.copy(shot.unit.position).add(hold);
    if (t < hit) p.copy(shot.from).addScaledVector(shot.way, 0.35 + (shot.length - 0.35) * flown); else p.copy(stuck).addScaledVector(shot.way, 0.2); shaft.aim(p, shot.way); shaft.heat = 0.9; if (age >= 0) shaft.object.visible = false;
    if (routed.distanceTo(stuck) > REROUTE && age < 0) { routed.copy(stuck); bird.path.points.at(-1)!.copy(stuck); bird.path.updateArcLengths(); }
    const k = part(t, BIRD_BORN, burst), rise = part(age, 0, RISE_SECONDS);
    if (age >= 0) { bird.gone = ramp(rise, 0.42, 1); bird.size = RISEN_SIZE * (0.5 + 0.5 * ramp(rise, 0, 0.3)); bird.spread = ramp(rise, 0, 0.3); bird.beat = 0.3; bird.fly(bird.path.getLength() * (1 - (1 - rise) ** 3)); }
    else if (k > 0) { bird.gone = 0; bird.size = BIRD_SIZE * (0.35 + 0.65 * ramp(k, 0, 0.35)); bird.spread = 1 - 0.75 * ramp(k, 0.8, 0.97); bird.beat = 0.42 * (1 - ramp(k, 0.65, 0.8)); bird.fly(bird.path.getLength() * (0.75 * k + 0.25 * k * k * k)); }
    if (k > 0 && k < 1) { bird.path.getPointAt(0.75 * k + 0.25 * k * k * k, q); for (trail += dt * 70 * a.rate; trail >= 1; trail--) dust.fling(MOTE.ember, q.x + rng.range(-1.5, 1.5), q.y + rng.range(-0.6, 0.8), q.z + rng.range(-1.5, 1.5), rng.range(-1, 1), rng.range(-1.5, 1), rng.range(-1, 1), rng.range(0.6, 1.5)); }
    a.dim(0.42 * ramp(t, 0, 0.3) * (1 - ramp(t, burst + 0.5, burst + 1.3))); wave.update(age); burn.grow = age < 0 ? 0 : 1 - Math.exp(-age * 9); burn.glow = age < 0 ? 0 : Math.exp(-age * 0.8); burn.fade = 1 - ramp(t, 4.3, a.end);
    if (age >= 0) glow.position.copy(base).setY(base.y + 2); else if (k > 0) glow.position.copy(q); else glow.position.copy(shot.from).addScaledVector(shot.way, 0.5); glow.intensity = age >= 0 ? 380 * Math.exp(-age * 3) : k > 0 ? 30 + 80 * ramp(k, 0.1, 0.4) : 8 * ramp(t, 0, 0.2);
    a.spot(0.9, 0.9, warm.position); warm.position.y += 1.5; warm.intensity = 10 * ramp(t, 0.05, 0.25) * (1 - ramp(t, 0.7, 1.3));
  };
};

export const BOW_FIRE = spell('bow-fire', SPELLS['bow-fire'], { tr: 'Kızıl İğne', en: 'Red Needle' }, redNeedle);
