/** Kor Yayı: kılıç soldan sağa yeri yarar, yarık alev alır; savruluşun ucundan alev kuşu çıkar, sağda kıvrılıp kanat açar ve kora döner. */
import * as THREE from 'three';
import { brushSpec } from '../../../fx/arcane/brush';
import { FURROW } from '../../../fx/arcane/ground-paint';
import { petalSpec } from '../../../fx/arcane/petals';
import { tongueSpec } from '../../../fx/tongues';
import { spell, type Stage } from '../../act';
import { SPELLS } from '../../balance';
import { MOTE, debris, motes, part, ramp, tongues } from '../../kit';
import { brushes, groundPaint, orbitStroke, petals } from '../arcane-kit';
import { fireBird } from './bow';

const CHEST = 1.15;
const FURROW_RADIUS = 6;
const RING = FURROW_RADIUS * FURROW.ring;
/** Yarığın yandığı ve kuşun doğduğu aralık, sn */
const SLASH_STARTS = 0.11;
const SLASH_SECONDS = 0.2;
const BIRD_SIZE = 4.3;
const BIRD_SECONDS = 1.95;
/** Kuşun yolu: ileri, sağa, yukarı (m). Yayı izler, sağda S çizerek yükselir, başı sola döner. */
const ROUTE = [[-1.5, -3.6, 0.7], [2.6, -3.2, 0.8], [4.2, 0, 0.9], [3.8, 3.2, 1.1], [4.6, 5.4, 1.9], [6.6, 6.4, 3], [8.2, 5, 4.2], [8.8, 2.4, 4.5], [9.4, -0.8, 4.7], [11, -4.6, 6.4]] as const;
/** Alevlerin dışa bakan yönden savruluşa kayması, rad */
const SWEPT = 1.1;
/** Baş yolun bu metresine varmadan kuş görünmez: gövdesi daha toplu */
const BIRD_SHOWS = 4.5;
const LICK = tongueSpec({ drag: 2.2 });
const WISP = brushSpec({ fray: 0.6 });
const FLAME = petalSpec({ grow: 0.14, cup: 0.4 });
const PLUME = petalSpec({ grow: 0.12, cup: 0.35 });
const SOIL = new THREE.Color('#5a3a28');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

const fireArc: Stage = (a) => {
  const swoosh = brushes(a, 'fire'), wall = petals(a, 'fire'), feathers = petals(a, 'feather'), flames = tongues(a), dust = motes(a), rocks = debris(a), furrow = groundPaint(a, 'furrow', FURROW_RADIUS), bird = fireBird(a), glow = a.lamp('#ff8a3c'), warm = a.lamp('#ff7428');
  const { rng } = a, hit = a.num.impactAt, facing = Math.atan2(a.dir.z, a.dir.x), chest = a.origin.clone().setY(a.origin.y + CHEST); a.end = 5; let trail = 0;
  const onArc = (k: number, off: number, out: THREE.Vector3): THREE.Vector3 => { const s = FURROW.from + FURROW.sweep * k; return a.spot(Math.cos(s) * (RING + off), Math.sin(s) * (RING + off), out); };
  const bodyAt = (k: number): number => 0.35 + Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.75, sweptAt = (k: number): number => facing + FURROW.from + FURROW.sweep * k + SWEPT + rng.range(-0.3, 0.3);
  a.at(0, () => {
    a.sound('sword_fire_cast'); furrow.place(a.ctx.terrain, a.origin.x, a.origin.z, a.cast.seed, facing);
    bird.path.points = ROUTE.map(([f, s, h]) => { const v = a.spot(f, s, new THREE.Vector3()); v.y = Math.max(v.y + 0.5, a.origin.y + h); return v; }); bird.path.updateArcLengths();
    for (let i = 0; i < a.count(7); i++) orbitStroke(swoosh, chest, facing, rng.range(-0.2, 0.2), rng.range(2, 3), rng.range(1.2, 1.8), -2.9 + rng.range(-0.3, 0.3), rng.range(0.6, 1.1), 0, { width: rng.range(0.06, 0.2), delay: rng.range(0, 0.05), draw: 0.09, hold: 0.01, fade: 0.12 }); // geriye çekilen kor
    for (let i = 0; i < a.count(24); i++) { onArc(rng.range(-0.05, 0.25), rng.range(-1.5, 0.5), p); dust.fling(MOTE.ember, p.x, p.y + rng.range(0.1, 1), p.z, (chest.x - p.x) * 1.4, rng.range(0.2, 1), (chest.z - p.z) * 1.4, rng.range(0.25, 0.6), rng.range(0, 0.1)); }
  });
  a.at(SLASH_STARTS, () => {
    for (let i = 0; i < 9; i++) { // savruluşun kalın hilalleri
      const big = i < 3; orbitStroke(swoosh, p.copy(chest).setY(chest.y + rng.range(-0.5, 0.4)), facing, rng.range(-0.12, 0.16), rng.range(2.6, 4), rng.range(3.2, 4.8), FURROW.from + rng.range(0, 0.7), rng.range(1.9, 2.7), rng.range(-0.2, 0.7), { width: big ? rng.range(0.7, 1.2) : rng.range(0.12, 0.4), delay: rng.range(0, 0.06), draw: SLASH_SECONDS, hold: 0.04, fade: big ? 0.28 : 0.45, heat: rng.range(0.9, 1.1) });
    }
    const n = a.count(120); for (let i = 0; i < n; i++) { // yarıktan fışkıran, savruluşla yatan alevler
      const k = (((i * 7) % n) + rng.next()) / n, tall = rng.next() ** 1.4, body = bodyAt(k), s = sweptAt(k); onArc(k, rng.range(-0.3, 0.3), FLAME.root); FLAME.root.y -= 0.12; FLAME.out.set(Math.cos(s), 0, Math.sin(s));
      wall.add(Object.assign(FLAME, { length: (0.8 + 2.4 * tall) * body * (i % 4 ? 1 : 0.55), width: 0.16 + 0.24 * tall, lean: rng.range(0.25, 0.65), bend: rng.range(0.4, 0.9), tip: rng.range(-0.7, 0.3), delay: k * SLASH_SECONDS + (i % 4) * 0.34 + 0.06, stay: rng.range(0.2, 0.5), fade: rng.range(0.35, 0.7), heat: rng.range(1.05, 1.25) }));
    }
    for (let i = 0; i < a.count(330); i++) { // dipteki sık, ak sarı diller
      const k = rng.next(), s = sweptAt(k), up = rng.range(0.7, 1.4), v = rng.range(1, 3.4), body = bodyAt(k); onArc(k, rng.range(-0.35, 0.35), p); q.set(Math.cos(s), up, Math.sin(s)).normalize();
      flames.add(Object.assign(LICK, { x: p.x, y: p.y + 0.05, z: p.z, vx: q.x * v, vy: q.y * v, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(0.7, 1.7) * body, width: rng.range(0.16, 0.4), delay: k * SLASH_SECONDS + rng.range(0, 1.5), life: rng.range(0.35, 0.75), curl: rng.range(-1, 1), heat: rng.range(0.85, 1.25) }));
    }
    for (let i = 0; i < a.count(46); i++) { // alevden kopup rüzgâra yatan teller
      const k = rng.next(), s = sweptAt(k), reach = rng.range(1.2, 3) * bodyAt(k), x = Math.cos(s) * reach, z = Math.sin(s) * reach; onArc(k, rng.range(-0.2, 0.2), WISP.a); WISP.a.y += rng.range(0.1, 0.9);
      WISP.b.copy(WISP.a).add(q.set(x * 0.12, reach * 0.42, z * 0.12)); WISP.c.copy(WISP.a).add(q.set(x * 0.5, reach * 0.75, z * 0.5)); WISP.d.copy(WISP.a).add(q.set(x * 1.15, reach * 0.95, z * 1.15));
      swoosh.add(Object.assign(WISP, { width: rng.range(0.1, 0.34), delay: k * SLASH_SECONDS + rng.range(0.03, 1.2), draw: 0.2, hold: 0.05, fade: rng.range(0.3, 0.5), lift: 0.8, heat: rng.range(0.95, 1.15) }));
    }
  });
  a.at(hit, () => {
    a.sound('sword_fire_hit'); a.ctx.cameraFx.shake(0.22, 0.25); a.ctx.cameraFx.punch(3, 0.25); a.spot(3, 0, p); a.ctx.atmosphere.impulse(p.x, p.z, 5, 1.5, 0.6);
    a.impact(p); for (const s of [-1.05, -0.35, 0.35, 1.05]) { a.spot(3.3 * Math.cos(s), 3.3 * Math.sin(s), p); a.mark({ kind: 'scorch', x: p.x, z: p.z, radius: 1.3, strength: 0.75 }); }
    for (let i = 0; i < a.count(22); i++) { // yaydan dışa savrulan tüyler
      const k = rng.range(0.15, 0.95), s = facing + FURROW.from + FURROW.sweep * k; onArc(k, -0.9, PLUME.root); PLUME.root.y += rng.range(0.2, 1); PLUME.out.set(Math.cos(s) * 0.25 - Math.sin(s), 0, Math.sin(s) * 0.25 + Math.cos(s)).normalize();
      feathers.add(Object.assign(PLUME, { length: rng.range(1.6, 3), width: rng.range(0.4, 0.7), lean: rng.range(0.9, 1.4), bend: rng.range(-0.9, -0.3), tip: rng.range(-0.8, 0.4), delay: k * 0.08, stay: rng.range(0.08, 0.2), fade: rng.range(0.3, 0.5), heat: rng.range(0.9, 1.1) }));
    }
    for (let i = 0; i < a.count(110); i++) { const k = rng.next(), s = facing + FURROW.from + FURROW.sweep * k, v = rng.range(2, 8), m = i % 3 ? MOTE.ember : MOTE.ash; m.roll = s; if (m === MOTE.ember) m.size = rng.range(0.04, 0.12); onArc(k, 0, p); dust.fling(m, p.x, p.y + 0.2, p.z, Math.cos(s) * v * 0.6 - Math.sin(s) * v, rng.range(1, 6), Math.sin(s) * v * 0.6 + Math.cos(s) * v, rng.range(0.8, 2.6), rng.range(0, 0.7)); }
    for (let i = 0; i < a.count(20); i++) { const k = rng.next(), s = facing + FURROW.from + FURROW.sweep * k; onArc(k, 0, p); rocks.throw(a.ctx.terrain, p.x, p.y + 0.15, p.z, Math.cos(s) * 3 - Math.sin(s) * 2, rng.range(2, 6), Math.sin(s) * 3 + Math.cos(s) * 2, rng.range(0.05, 0.17), SOIL, rng); }
    for (let i = 0; i < a.count(12); i++) orbitStroke(swoosh, p.copy(a.origin).setY(a.origin.y + rng.range(0.15, 0.7)), facing + rng.range(-2.6, 1.4), rng.range(-0.15, 0.25), rng.range(1.3, 2.2), rng.range(1.7, 3), 0, rng.range(0.9, 1.7), rng.range(-0.1, 0.4), { width: rng.range(0.07, 0.22), delay: rng.range(0, 0.7), draw: 0.18, hold: 0.05, fade: 0.4 }); // ayak çevresinde ince hilaller
    MOTE.smoke.color.set('#c9958a'); MOTE.smoke.alpha = 0.36; MOTE.smoke.size = 0.8; MOTE.smoke.endSize = 3;
    for (let i = 0; i < a.count(64); i++) { const k = rng.next(), s = sweptAt(k), v = rng.range(0.6, 2); onArc(k, rng.range(-0.2, 0.7), p); MOTE.smoke.roll = s * 3; dust.fling(MOTE.smoke, p.x, p.y + rng.range(0.3, 1.2), p.z, Math.cos(s) * v, rng.range(0.6, 1.8), Math.sin(s) * v, rng.range(1.1, 2.2), rng.range(0, 1.5)); }
    MOTE.smoke.color.set('#a08a94'); MOTE.smoke.size = 0.8; MOTE.smoke.endSize = 3.4;
    MOTE.ember.size = 0.06; for (let i = 0; i < a.count(70); i++) { onArc(rng.next(), rng.range(-0.3, 0.3), p); dust.fling(MOTE.ember, p.x, p.y + 0.1, p.z, rng.range(-0.4, 0.4), rng.range(0.6, 2), rng.range(-0.4, 0.4), rng.range(1, 2.2), rng.range(0.8, 3)); } // yarık sönerken kor uçuşur
    a.sweep(0.05);
  });
  return (t, dt) => {
    const age = Math.max(0, t - hit), k = part(t, SLASH_STARTS, SLASH_STARTS + BIRD_SECONDS), along = 1 - (1 - k) ** 2.3;
    furrow.grow = part(t, SLASH_STARTS, SLASH_STARTS + SLASH_SECONDS); furrow.glow = 1.1 * Math.exp(-age * 0.5); furrow.fade = 1 - ramp(t, 3.6, a.end);
    const flown = bird.path.getLength() * along; bird.gone = flown > BIRD_SHOWS ? ramp(k, 0.5, 1) : 1; bird.size = BIRD_SIZE * (0.3 + 0.7 * ramp(k, 0.08, 0.3)); bird.spread = ramp(k, 0.12, 0.36); bird.beat = 0.3; bird.pace = 9; if (k > 0) bird.fly(flown);
    bird.path.getPointAt(along, q); if (k > 0 && k < 0.9) for (trail += dt * 60 * a.rate; trail >= 1; trail--) dust.fling(MOTE.ember, q.x + rng.range(-1, 1), q.y + rng.range(-1, 0.6), q.z + rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1.6), rng.range(-1, 1), rng.range(0.6, 1.6));
    a.dim(0.5 * ramp(t, 0, 0.18) * (1 - ramp(t, 1, 1.9))); glow.position.copy(q); glow.intensity = k > 0 ? 60 * (1 - ramp(k, 0.45, 0.95)) : 0;
    onArc(0.35, -0.5, warm.position); warm.position.y += 0.9; warm.intensity = 12 * furrow.grow * Math.exp(-age * 0.9) * (0.85 + 0.15 * Math.sin(t * 23));
  };
};

export const SWORD_FIRE = spell('sword-fire', SPELLS['sword-fire'], { tr: 'Kor Yayı', en: 'Ember Arc' }, fireArc);
