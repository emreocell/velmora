/** Kızıl Hasat: önünde dev bir tırpan ağzı salınır, tarlayı bir vuruşta biçer; ağız gökte kızıl hilal olarak asılı kalır, altında yanan başaklar yatar. */
import * as THREE from 'three';
import { brushSpec } from '../../../../fx/arcane/brush';
import { tongueSpec } from '../../../../fx/tongues';
import type { Stage } from '../../../act';
import { MOTE, TAU, debris, motes, part, ramp, tongues } from '../../../kit';
import { brushes, groundPaint, orbitStroke } from '../../arcane-kit';
import { Figure, Sheet } from '../figure';
import { loose } from '../loose';
import { Strands, WHEAT, strandSpec } from '../strands';

/** Ağzın yayı: yarıçap m, taradığı açı, karnının eni m */
const BLADE = { radius: 8.2, sweep: 2.25, belly: 2.5 } as const;
/** Salınımın mili: ileri ve yukarı, m; vuruştan sonra hilal uzaklaşıp yükselir */
const PIVOT = { ahead: 4.9, high: 7.9, drift: 15, lift: 1.5, aside: -2.5 } as const;
/** Salınım açısı: başta, vuruşta, asılı kaldığında */
const SWING = { from: -2.3, through: 0.15, rest: 0.62, settle: 0.6 } as const;
const HANGS = 1.6;
const CRUMBLES = 1.2;
const CHAR = 7;
/** Biçilen sıralar: ileri uzaklık, m */
const ROWS = [2.7, 3.8, 5, 6.3, 7.7] as const;
const HALF_ROW = 6.8;
const FIELD = 420;
const EAR = strandSpec({ one: 0.16 });
const LICK = tongueSpec({ drag: 2.4 });
const WISP = brushSpec({ fray: 0.8 });
const SOIL = new THREE.Color('#5a3a28');
const p = new THREE.Vector3();
const q = new THREE.Vector3();

/** Yerel düzlem: x sağ, y yukarı, mil sıfırda; ağız milin altında asılıdır. Sivri uç salınımın önündedir. */
const blade = (): THREE.BufferGeometry => {
  const at = (side: number) => (s: number, v: number, out: THREE.Vector3): void => {
    const angle = -Math.PI / 2 + (s - 0.5) * BLADE.sweep, body = Math.sin(Math.PI * Math.min(1, s * 0.93 + 0.02)) ** 0.72 * (0.55 + 0.45 * Math.sin(s * 2.6)), k = (v + 1) / 2, r = BLADE.radius - k * BLADE.belly * body - 1.5 * Math.max(0, s - 0.72) ** 1.5;
    out.set(Math.cos(angle) * r, Math.sin(angle) * r, side * 0.34 * body * Math.sin(Math.PI * k ** 0.6));
  };
  return new Sheet().grid(56, 10, 3, 0, at(1)).grid(56, 10, 3, 0, at(-1)).build();
};
const scythe = (): Figure => new Figure(blade(), {
  paint: 'fire', order: 16, solid: false,
  skin: /* glsl */ `
  float k = v * .5 + .5, m = s * 18., comb = noise2(vec2(m * .42 - uTime * 1.6, k * 5. + seed)), hair = noise2(vec2(m * .7 - uTime * 2.6, k * 26.)), dash = noise2(vec2(m * 2.4 - uTime * 4., k * 47.)), ends = smoothstep(0., .1, s) * smoothstep(1., .97, s);
  float honed = smoothstep(.2, .0, k + (hair - .5) * .1), spine = smoothstep(.74, 1., k + (comb - .5) * .4), torn = k + (comb - .5) * .55 + (dash - .5) * .28 - .3 * smoothstep(.55, 0., s);
  t = .2 + .5 * comb * comb + .26 * (hair - .4) + .16 * (dash - .5) + .85 * honed + .3 * smoothstep(.55, .1, k) - .34 * spine; t = mix(t, .06 + .3 * hair, smoothstep(.62, .95, torn) * .8);
  float vein = smoothstep(.06, .0, abs(k - .4 - .1 * sin(m * .5) + (comb - .5) * .3)); t += vein * .28 * hair * 2.; a = ends * smoothstep(1.16, .92, torn) * mix(.9, 1., honed);`,
});

export const redHarvest: Stage = (a) => {
  const sickle = a.take('scythe', scythe), ink = brushes(a, 'fire'), ears = a.take('wheat', () => new Strands(FIELD, 14, WHEAT)), flames = tongues(a), dust = motes(a), rocks = debris(a), burn = groundPaint(a, 'char', CHAR), glow = a.lamp('#ff7a34'), warm = a.lamp('#ff8a3c'), release = loose(a, 'sword-fire', 2);
  const { rng } = a, hit = a.num.impactAt, facing = Math.atan2(a.dir.z, a.dir.x), mill = a.spot(PIVOT.ahead, 0, new THREE.Vector3()), pivot = mill.setY(Math.max(mill.y, a.origin.y - 0.3) + PIVOT.high).clone(), falls = hit + HANGS; a.end = 5.2; let grain = 0, lick = 0;
  const onBlade = (s: number, k: number, turn: number, out: THREE.Vector3): THREE.Vector3 => { const angle = -Math.PI / 2 + (s - 0.5) * BLADE.sweep + turn, r = BLADE.radius - k * BLADE.belly; return out.copy(pivot).addScaledVector(a.right, Math.cos(angle) * r).setY(pivot.y + Math.sin(angle) * r); };
  const swingAt = (t: number): number => { const down = part(t, 0, hit), up = part(t, hit, hit + SWING.settle); return t < hit ? SWING.from + (SWING.through - SWING.from) * down * down * (0.6 + 0.4 * down) : SWING.through + (SWING.rest - SWING.through) * (1 - (1 - up) ** 3); };
  const spark = (x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, delay: number, size: number): void => { MOTE.ember.size = size; dust.fling(MOTE.ember, x, y, z, vx, vy, vz, life, delay); };
  a.at(0, () => {
    a.sound('sword_fire_cast'); burn.place(a.ctx.terrain, a.spot(PIVOT.ahead, 0, p).x, p.z, a.cast.seed); a.ctx.atmosphere.impulse(p.x, p.z, 7, -1.1, hit);
  });
  a.at(hit * 0.45, () => {
    for (let i = 0; i < 16; i++) { // ağzın ardında kalan salınım izi
      const big = i < 4, r = BLADE.radius - rng.range(0, BLADE.belly * 1.3), from = -2.7 + rng.range(-0.2, 0.5), along = big ? rng.range(1.7, 2.1) : rng.range(0.8, 1.7), k = (4 / 3) * Math.tan(along / 4), depth = big ? 0 : rng.range(-0.5, 0.5);
      const put = (out: THREE.Vector3, s: number, tan: number): void => { const c = Math.cos(s), n = Math.sin(s); out.copy(mill).addScaledVector(a.right, (c - n * tan) * r).addScaledVector(a.dir, depth); out.y += (n + c * tan) * r; };
      put(WISP.a, from, 0); put(WISP.b, from, k); put(WISP.c, from + along, -k); put(WISP.d, from + along, 0);
      ink.add(Object.assign(WISP, { width: big ? rng.range(0.7, 1.3) : rng.range(0.1, 0.4), delay: rng.range(0, 0.04), draw: 0.13, hold: 0, fade: rng.range(0.14, 0.26), heat: rng.range(0.85, 1.1) }));
    }
  });
  a.at(hit, () => {
    a.sound('sword_fire_hit'); a.ctx.cameraFx.shake(0.42, 0.35); a.ctx.cameraFx.punch(5, 0.3); a.kick(a.right, 0.012, 0.2); a.spot(PIVOT.ahead, 0, p); a.ctx.atmosphere.impulse(p.x, p.z, 10, 2.3, 0.9);
    a.impact(p); for (const s of [-4.6, -2.3, 0, 2.3, 4.6]) { a.spot(PIVOT.ahead - Math.abs(s) * 0.18, s, p); a.mark({ kind: 'scorch', x: p.x, z: p.z, radius: 1.9, strength: 0.85 }); } a.spot(PIVOT.ahead, 0, p); a.mark({ kind: 'cut', x: p.x, z: p.z, radius: a.num.radius, strength: 1, angle: Math.atan2(a.right.z, a.right.x) });
    for (const row of ROWS) { // biçilen sıralar: başak kalkar, salınımın yönüne yatar
      const n = a.count(FIELD / ROWS.length); for (let i = 0; i < n; i++) {
        const side = -HALF_ROW + ((i + rng.next()) / n) * HALF_ROW * 2, edge = (side / HALF_ROW) ** 2, tall = rng.range(1.2, 2.1) * (1 - 0.3 * edge); a.spot(row - edge * 1.4 + rng.range(-0.35, 0.35), side, EAR.root); EAR.root.y -= 0.08; EAR.way.copy(a.right).addScaledVector(a.dir, rng.range(-0.15, 0.35)).setY(0).normalize();
        ears.add(Object.assign(EAR, { length: tall, width: rng.range(0.3, 0.44), two: rng.range(0.9, 1.35), delay: (side + HALF_ROW) * 0.016 + (row - ROWS[0]) * 0.05, life: rng.range(1.3, 2.4), fade: rng.range(0.6, 1.1), heat: rng.range(0.85, 1.15) }), rng.next() * 40);
      }
    }
    for (let i = 0; i < a.count(150); i++) { const m = i % 4 ? MOTE.ember : MOTE.ash, v = rng.range(5, 15); m.roll = i; a.spot(rng.range(3.5, 6), rng.range(-3, 5), p); if (i % 4) MOTE.ember.size = rng.range(0.05, 0.15); dust.fling(m, p.x, p.y + rng.range(0.1, 1), p.z, a.right.x * v + rng.range(-2, 2), rng.range(1, 10), a.right.z * v + rng.range(-2, 2), rng.range(0.7, 2.2), rng.range(0, 0.25)); }
    for (let i = 0; i < a.count(22); i++) { a.spot(PIVOT.ahead, rng.range(-2, 4), p); rocks.throw(a.ctx.terrain, p.x, p.y + 0.15, p.z, a.right.x * rng.range(3, 8), rng.range(2, 6), a.right.z * rng.range(3, 8), rng.range(0.03, 0.09), SOIL, rng); }
    for (let i = 0; i < a.count(7); i++) orbitStroke(ink, p.copy(a.origin).setY(a.origin.y + rng.range(0.15, 0.5)), facing + rng.range(-1.6, 1.6), rng.range(-0.1, 0.2), rng.range(1.5, 2.4), rng.range(2.2, 3.4), 0, rng.range(0.9, 1.7), rng.range(-0.1, 0.3), { width: rng.range(0.07, 0.2), delay: rng.range(0, 0.4), draw: 0.18, hold: 0.05, fade: 0.4 });
    a.sweep(0.05);
  });
  a.at(hit + 0.7, () => { // yanan tarladan kalkan is ve ateş rüzgârı
    for (let i = 0; i < a.count(20); i++) {
      a.spot(rng.range(3.5, 8), rng.range(-1, 1) * HALF_ROW, WISP.a); WISP.a.y += 0.2; const run = rng.range(2, 4.5);
      WISP.b.copy(WISP.a).addScaledVector(a.right, run * 0.35).y += rng.range(0.4, 1); WISP.c.copy(WISP.a).addScaledVector(a.right, run * 0.7).y += rng.range(-0.1, 0.4); WISP.d.copy(WISP.a).addScaledVector(a.right, run).y += rng.range(0.6, 1.5);
      ink.add(Object.assign(WISP, { width: rng.range(0.1, 0.3), delay: rng.range(0, 1.6), draw: rng.range(0.25, 0.45), hold: 0, fade: rng.range(0.3, 0.5), heat: rng.range(0.8, 1) }));
    }
    for (let i = 0; i < a.count(34); i++) { a.spot(rng.range(4, 8.5), rng.range(-1, 1) * HALF_ROW, p); MOTE.smoke.size = rng.range(0.5, 0.9); MOTE.smoke.endSize = rng.range(1.8, 3); dust.fling(MOTE.smoke, p.x, p.y + 0.6, p.z, a.right.x * 0.8, rng.range(0.7, 1.7), a.right.z * 0.8, rng.range(1.2, 2.2), rng.range(0, 1.5)); }
  });
  a.at(falls, () => { // hilal tane tane dökülür
    a.sound('sword_fire_hit', pivot, 0.35, 0, 0.6);
    for (let i = 0; i < a.count(190); i++) { onBlade(rng.next(), rng.next(), SWING.rest, p); const s = rng.range(0, TAU); spark(p.x, p.y, p.z, Math.cos(s) * 1.4, rng.range(-3.4, 0.4), Math.sin(s) * 1.4, rng.range(1.4, 2.8), rng.range(0, 0.9), rng.range(0.07, 0.2)); }
  });
  return (t, dt) => {
    release(t, dt); const age = t - hit, far = 1 - (1 - part(t, hit + 0.04, hit + 0.75)) ** 3, turn = swingAt(t) + 0.04 * Math.sin(Math.max(0, age - SWING.settle) * 1.7), x = q.copy(a.right);
    pivot.copy(mill).addScaledVector(a.dir, PIVOT.drift * far).addScaledVector(a.right, PIVOT.aside * far); pivot.y += PIVOT.lift * far; sickle.object.position.copy(pivot); sickle.object.rotation.set(0, Math.atan2(-x.z, x.x), turn, 'YXZ');
    sickle.grow = 1; sickle.power = ramp(t, 0, hit * 0.4); sickle.flash = Math.exp(-Math.abs(age) * 12) + 0.25; sickle.gone = part(t, falls, falls + CRUMBLES);
    burn.grow = age < 0 ? 0 : 1 - Math.exp(-age * 9); burn.glow = age < 0 ? 0 : 1.1 * Math.exp(-age * 0.6); burn.fade = 1 - ramp(t, 4, a.end);
    if (age > 0 && t < falls) for (grain += dt * 60 * a.rate; grain >= 1; grain--) { onBlade(rng.next(), rng.range(0.1, 1), turn, p); spark(p.x, p.y, p.z, rng.range(-0.6, 0.6), rng.range(-1.6, 0.3), rng.range(-0.6, 0.6), rng.range(0.7, 1.6), 0, rng.range(0.05, 0.13)); }
    if (age > 0 && age < 2.6) for (lick += dt * 95 * a.rate * (1 - age / 3.2); lick >= 1; lick--) { // köklerde yanan kısa diller
      a.spot(rng.range(2.4, 7.6), rng.range(-1, 1) * HALF_ROW, p); q.copy(a.right).multiplyScalar(rng.range(0.2, 0.9)).setY(rng.range(0.7, 1.2)).normalize(); const v = rng.range(0.6, 2);
      flames.add(Object.assign(LICK, { x: p.x, y: p.y + 0.03, z: p.z, vx: q.x * v, vy: q.y * v, vz: q.z * v, dx: q.x, dy: q.y, dz: q.z, length: rng.range(0.4, 1.1), width: rng.range(0.14, 0.32), delay: 0, life: rng.range(0.35, 0.7), curl: rng.range(-1, 1), heat: rng.range(0.85, 1.25) }));
    }
    a.dim(0.62 * ramp(t, 0, 0.16) * (1 - ramp(t, falls, falls + 1.1))); onBlade(0.5, 0.5, turn, glow.position).addScaledVector(a.dir, -1); glow.intensity = (80 + 130 * Math.exp(-Math.max(0, age) * 5)) * sickle.power * (1 - sickle.gone);
    a.spot(4.4, 0.6, warm.position); warm.position.y += 1; warm.intensity = age < 0 ? 0 : 24 * Math.exp(-age * 0.6) * (0.85 + 0.15 * Math.sin(t * 23));
  };
};
