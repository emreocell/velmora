/** Tipi: yatay, eğik, tek yöne akan kar; siper alan her şeyin rüzgâr yüzünde kırağı yelkeni büyür. */
import * as THREE from 'three';
import { billowSpec } from '../../fx/arcane/billow';
import { Brush, brushSpec } from '../../fx/arcane/brush';
import { sailSpec } from '../../fx/arcane/sails';
import { CELL } from '../../fx/particles/atlas';
import { particleSpec } from '../../fx/particles/particles';
import type { Stage } from '../act';
import { motes, ramp, stain } from '../kit';
import { UP, billows, brushes, sails, skate } from '../spells/arcane-kit';

const BITES = 4;
const DRIFTS = 9;
/** Tipi bakışı çaprazdan keser; boyuna esse akışı görünmez. */
const GALE_TURN = 1.25;
/** Saniyede: yerden akan sürüntü, kar perdesi, kalın vuruş, tane */
const SCUD = 46;
const VEILS = 220;
const GUSTS = 44;
const FLECKS = 2200;
/** Açılış dalgası: ilk ısırıkta düşmanların üstünden geçer */
const WAVE_AT = 0.08;
const WAVE_SPEED = 21;
const CURLS = 80;
/** Kalın vuruşlar baş hizasının üstünden akar: düşman altından seçilir */
const GUST_FLOOR = 2.3;
const CURL = brushSpec({ draw: 0.14, fade: 0.3, fray: 0.9 });
const SNOW = particleSpec({ cell: CELL.flake, color: new THREE.Color(4, 3.7, 3.6), drag: 0.2, gravity: 0.6, stretch: 0.02, endSize: 0.1, alpha: 0.95 });
const VEIL = particleSpec({ cell: CELL.wisp, drag: 0.8, drift: 0.4, alpha: 0.42, stretch: 0.1 });
const VEIL_LIGHT = new THREE.Color(3.1, 2.55, 2.2);
const VEIL_SHADE = new THREE.Color(1.15, 1.05, 1.35);
const PUFF = billowSpec({ drag: 0.35 });
const RIDGE = sailSpec({ grow: 0.7, fade: 0.8 });
const p = new THREE.Vector3();
const q = new THREE.Vector3();

export const blizzard: Stage = (a) => {
  const cloud = billows(a, 'steam'), snow = brushes(a, 'steam'), wave = a.take('blizzard-wave', () => new Brush(CURLS, 'steam')), ridge = sails(a), dust = motes(a), rime = stain(a, 'frost', 8.5), { rng, num } = a, hit = num.impactAt, gone = num.duration - 0.4, hub = a.target.clone(), wide = num.radius; a.end = 6; let scud = 0, veils = 0, gusts = 0, flecks = 0;
  a.dir.applyAxisAngle(UP, rng.next() < 0.5 ? GALE_TURN : -GALE_TURN); a.right.set(-a.dir.z, 0, a.dir.x);
  /** Rüzgâr üstünde bir nokta: akış alanı boydan boya keser. */
  const edge = (out: THREE.Vector3, back: number): THREE.Vector3 => a.spot(-back, rng.range(-wide, wide), out, hub);
  /** Rüzgâra eğilmiş kırağı yelkeni. */
  const rimeSail = (x: number, y: number, z: number, high: number, delay: number, stay: number): void => { RIDGE.root.set(x, y, z); RIDGE.along.copy(a.right).multiplyScalar(rng.next() < 0.5 ? 1 : -1).addScaledVector(a.dir, rng.range(-0.3, 0.3)).normalize(); ridge.add(Object.assign(RIDGE, { high, width: high * rng.range(0.6, 0.95), hook: rng.range(0.8, 1.7), belly: rng.range(0.2, 0.5), lean: rng.range(-0.9, 0.9), delay, stay })); };
  /** Yeri yalayan kar sürüntüsü: diz boyunu geçmez, düşmanı örtmez. */
  const drift = (delay: number): void => {
    edge(p, wide * rng.range(-0.5, 1.2)); const v = rng.range(8, 13), size = rng.range(0.4, 0.8); cloud.add(Object.assign(PUFF, { x: p.x, y: p.y + 0.05, z: p.z, vx: a.dir.x * v, vy: rng.range(0, 0.3), vz: a.dir.z * v, size: size * 0.4, endSize: size, life: rng.range(0.45, 0.8), delay, rise: 0, stretch: rng.range(3, 5), heat: rng.range(0.45, 0.8) }));
  };
  const veil = (delay: number): void => {
    edge(p, wide * rng.range(-0.3, 1.3)); const v = rng.range(9, 15), high = 0.6 + rng.next() ** 0.7 * 6; VEIL.size = rng.range(1.2, 2.2); VEIL.endSize = rng.range(2.8, 4.6); VEIL.color.copy(rng.next() < 0.45 ? VEIL_SHADE : VEIL_LIGHT);
    dust.fling(VEIL, p.x, p.y + 0.3 + high, p.z, a.dir.x * v, -rng.range(0.4, 1.6), a.dir.z * v, rng.range(0.4, 0.8), delay);
  };
  const gust = (delay: number): void => {
    edge(p, wide * rng.range(0.3, 1.2)); p.y += GUST_FLOOR + 0.8 + rng.next() * 4.5; q.copy(p).addScaledVector(a.dir, rng.range(7, 13)); q.y = Math.max(q.y - rng.range(0.6, 2), a.ground(q.x, q.z) + GUST_FLOOR);
    skate(a, snow, p, q, 0, rng.range(-1.6, 1.6), { width: rng.range(0.5, 1.7), delay, draw: rng.range(0.2, 0.32), hold: 0.02, fade: rng.range(0.25, 0.45), heat: rng.range(0.35, 0.85), fray: 1, lift: 0 });
  };
  a.at(0, () => { // hazırlık: ilk savruluş ve sessizlik
    a.sound('react_frost_wind', hub); rime.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); a.ctx.audio.duck(0.4, 0.2); for (let k = -1; k < 2; k++) { a.spot(k * 6, 0, p, hub); a.ctx.atmosphere.impulse(p.x, p.z, 11, 1.6, num.duration); }
    snow.stout = 0.16; wave.stout = 0.3; for (let i = 0; i < 12; i++) gust(rng.range(0, hit)); for (let i = 0; i < a.count(18); i++) drift(rng.range(0, hit)); for (let i = 0; i < a.count(50); i++) veil(rng.range(0, hit));
  });
  a.at(WAVE_AT, () => { // doğuş: alanı boydan boya geçen, tepesi kıvrılan kar dalgası
    for (let i = 0; i < CURLS; i++) {
      const row = i % 3, side = rng.range(-0.95, 0.95), tall = rng.range(3, 4.8) * (1 - 0.45 * side * side) * (1 - row * 0.22); a.spot(-wide - row * 0.8, side * wide, p, hub); p.y -= 0.2;
      CURL.a.copy(p); CURL.b.copy(p).addScaledVector(a.dir, -tall * 0.3).addScaledVector(UP, tall * 0.55); CURL.c.copy(p).addScaledVector(a.dir, tall * 0.1).addScaledVector(UP, tall * 1.15); const reach = rng.range(0.45, 1.25); CURL.d.copy(p).addScaledVector(a.dir, tall * reach).addScaledVector(UP, tall * rng.range(0.6, 1.05)); CURL.d.addScaledVector(a.right, rng.range(-0.5, 0.5));
      wave.add(Object.assign(CURL, { width: tall * rng.range(0.24, 0.6), heat: rng.range(0.5, 1.3), delay: rng.range(0, 0.1), hold: rng.range(0.3, 0.45) }));
      for (let j = 0; j < a.count(4); j++) { VEIL.size = rng.range(0.6, 1.2); VEIL.endSize = rng.range(1.6, 3); VEIL.color.copy(VEIL_LIGHT); dust.fling(VEIL, CURL.c.x, CURL.c.y, CURL.c.z, a.dir.x * WAVE_SPEED * 1.3, rng.range(-1, 2), a.dir.z * WAVE_SPEED * 1.3, rng.range(0.5, 0.9), 0.1 + rng.range(0, 0.1)); }
    }
    for (let i = 0; i < a.count(30); i++) { a.spot(-wide - rng.range(0, 2), rng.range(-wide, wide), p, hub); const size = rng.range(0.4, 0.8); cloud.add(Object.assign(PUFF, { x: p.x, y: p.y + rng.range(0, 0.6), z: p.z, vx: a.dir.x * WAVE_SPEED, vy: rng.range(0, 1), vz: a.dir.z * WAVE_SPEED, size: size * 0.5, endSize: size, life: rng.range(0.6, 0.9), delay: rng.range(0, 0.12), rise: 0, stretch: rng.range(2, 3.5), heat: rng.range(0.7, 1.1) })); }
  });
  a.at(hit, () => {
    a.impact(hub, { kind: 'frost', x: hub.x, z: hub.z, radius: wide, strength: 0.85 }); a.ctx.cameraFx.shake(0.18, 2); a.ctx.cameraFx.punch(2, 0.35);
    for (let i = 0; i < DRIFTS; i++) { a.spot(rng.range(-0.7, 0.7) * wide, rng.range(-0.7, 0.7) * wide, p, hub); const tall = rng.range(0.9, 2); for (let j = 0; j < 4; j++) { q.copy(p).addScaledVector(a.right, (j - 1.5) * 0.55).addScaledVector(a.dir, rng.range(-0.3, 0.3)); rimeSail(q.x, a.ground(q.x, q.z) - 0.12, q.z, tall * (1 - Math.abs(j - 1.5) * 0.28), rng.range(0, 1.2), 2.4 + rng.range(0, 0.8)); } }
    for (const team of ['enemy', 'neutral'] as const) for (const c of a.ctx.combat.query(hub, wide, team, [])) for (let j = 0; j < 5; j++) { const s = (j - 2) * 0.4; rimeSail(c.position.x - a.dir.x * c.radius + a.right.x * s * c.radius, c.position.y - 0.1, c.position.z - a.dir.z * c.radius + a.right.z * s * c.radius, c.height * rng.range(0.45, 0.95), rng.range(0.1, 1.2), 1.8); }
  });
  for (let i = 0; i < BITES; i++) a.at(hit + 0.1 + i * 0.7, () => { a.blast(hub, wide, 1 / BITES, i === BITES - 1 ? num.push : 0); for (let j = 0; j < 7; j++) gust(j * 0.02); });
  return (t, dt) => {
    a.dim(0.42 * ramp(t, 0, hit) * (1 - ramp(t, gone, gone + 0.8))); const run = Math.max(0, t - WAVE_AT) * WAVE_SPEED; wave.frame.makeTranslation(a.dir.x * run, 0, a.dir.z * run); const breath = 0.75 + 0.25 * Math.sin(t * 5.2) * Math.sin(t * 3.1 + 1);
    if (t < gone) {
      for (scud += dt * SCUD * breath * Math.max(0.5, a.rate); scud >= 1; scud--) drift(0);
      for (veils += dt * VEILS * breath * Math.max(0.4, a.rate); veils >= 1; veils--) veil(0);
      for (gusts += dt * GUSTS * breath * Math.max(0.6, a.rate); gusts >= 1; gusts--) gust(0);
      for (flecks += dt * FLECKS * breath * Math.max(0.35, a.rate); flecks >= 1; flecks--) { const v = rng.range(11, 18); edge(p, wide * rng.range(-0.6, 1.2)); SNOW.size = 0.1 + 0.4 * rng.next() ** 3; dust.fling(SNOW, p.x, p.y + 0.2 + rng.next() ** 1.3 * 6, p.z, a.dir.x * v + rng.range(-1, 1), -rng.range(1.5, 4), a.dir.z * v + rng.range(-1, 1), rng.range(0.4, 0.8)); }
    }
    rime.grow = ramp(t, 0.1, 1.8); rime.glow = 0.12 * (1 - ramp(t, 1, 3)); rime.fade = 1 - ramp(t, 4.6, a.end);
  };
};
