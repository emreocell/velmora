/** Kademeli büyünün üstüne binen dalga: yerde yanan halka, kuşaklar ve elementin kendi maddesi. */
import * as THREE from 'three';
import type { Element, Rng } from '../../../contracts';
import type { Bolt, BoltLook } from '../../../fx/bolt/bolt';
import { crystalSpec } from '../../../fx/crystals';
import { particleSpec } from '../../../fx/particles/particles';
import { tongueSpec } from '../../../fx/tongues';
import type { Act } from '../../act';
import { orb } from '../../attacks/orb';
import { toneOf } from '../../attacks/palette';
import { ribbonSpec, ribbons } from '../../attacks/ribbon';
import { sigil } from '../../attacks/sigil';
import { UP } from '../../attacks/strike';
import { MOTE, TAU, bolt, crystals, motes, tongues } from '../../kit';

export interface Wave {
  at: number; center: THREE.Vector3; radius: number;
  /** 0..1; sayı ve parlaklık */ power: number;
  /** Bakış yönünden iki yana açıldığı yarım açı, rad */ spread: number;
}
/** Maddenin saçıldığı ortak sayılar: `s` yön, `r` dalganın yarıçapı. */
type Matter = (w: Wave) => void;

export const SPARK_LOOK: BoltLook = { core: '#fdf8ff', sky: '#6f3dff', ground: '#9a7bff', haloWidth: 5, haloPower: 0.5, root: 0.15 };
/** Göze yakın uçan yaprak ve sap büyüyle aydınlanır: güneşe karşı kararmaz */
export const LEAF = particleSpec({ ...MOTE.leaf, color: new THREE.Color(), glow: 0.5 });
export const STRAW = particleSpec({ ...MOTE.straw, color: new THREE.Color(1.15, 0.86, 0.32), size: 0.3, glow: 0.5 });
export const leafTint = (rng: Rng): void => { LEAF.color.setHSL(rng.range(0.15, 0.31), rng.range(0.65, 0.9), rng.range(0.34, 0.5)); };
/** Göze bundan yakın dikilen iri buz çizilmez, m; boyunun payı eklenir */
const EYE = { least: 3.4, tall: 0.9 } as const;
export const blocksEye = (a: Act, x: number, z: number, tall: number): boolean => Math.hypot(x - a.ctx.camera.position.x, z - a.ctx.camera.position.z) < EYE.least + tall * EYE.tall;
/** Kılıçta dalga bedenin çevresinde ve gözün önündedir: kuşak incelir, ışık bedeni aklamaz */
const NEAR = { width: 0.6, lamp: 0.3, star: 0.6 } as const;
/** Atılan büyücünün ardında göze açık kalan yolun yarı eni, m */
const LANE = 1.7;
/** İri buzun içindeki soluk ışık: yakından düz lacivert durmasın */
export const ICE_LIGHT = 0.26;
const p = new THREE.Vector3();
const q = new THREE.Vector3();
const LICK = tongueSpec({ drag: 2.6 });
const SPIKE = crystalSpec({ grow: 0.14, clear: 0.7 });
const BELT = ribbonSpec({ draw: 0.2, hold: 0.05, fade: 0.36, ink: 0.7, flat: 0.55, belly: 0.55 });
const SPIRE = ribbonSpec({ draw: 0.3, hold: 0.04, fade: 0.42, ink: 0.5, spin: 1.6, belly: 0.5 });
const BELTS = 9;
const SPIRES = 4;
/** Yerden bu kadar yüksekteki vuruşta dalga havada açılır, m */
const AIRBORNE = 3.5;
/** Yerdeki halkanın yayılma ve sönme hızı, 1/sn */
const RING = { rate: 5.5, fade: 3.2, light: 0.85 } as const;
const STAR = { rate: 1.9, light: 0.95 } as const;
/** Dalın yere en yakın gittiği yükseklik (m) ve kaç parçada araziyi izlediği */
const CRAWL = { high: 0.35, legs: 3, width: 0.075 } as const;
/** Arkın yeniden çizildiği anlar, sn; gözü yormayacak kadar seyrek */
const RESTRIKES = [0, 0.09, 0.2] as const;

/** Yönü dilimin içinde; uçlara doğru kısalan dalga. */
const heading = (a: Act, w: Wave, k: number, out: THREE.Vector3): number => { const s = (k * 2 - 1) * w.spread; out.copy(a.dir).multiplyScalar(Math.cos(s)).addScaledVector(a.right, Math.sin(s)); return w.spread < Math.PI ? 0.75 + 0.3 * Math.cos((s / w.spread) * 1.4) : 1; };
/** Dalganın arkasındaki noktanın bakış çizgisine uzaklığı, m; öndeyse sonsuz. */
const behind = (a: Act, w: Wave, at: THREE.Vector3): number => { const x = at.x - w.center.x, z = at.z - w.center.z; return x * a.dir.x + z * a.dir.z < 0 ? Math.abs(x * a.right.x + z * a.right.z) : Infinity; };

const fire = (a: Act): Matter => {
  const flames = tongues(a), dust = motes(a), { rng } = a;
  return (w) => {
    const n = a.count(34 * w.power), r = w.radius;
    for (let i = 0; i < n; i++) {
      const near = heading(a, w, (i + rng.next()) / n, q), d = r * near * rng.range(0.5, 0.92), v = r * rng.range(0.5, 1.1); p.copy(w.center).addScaledVector(q, d); p.y = Math.max(w.center.y, a.ground(p.x, p.z)); const x = q.x, z = q.z; q.y = rng.range(0.5, 1.5); q.normalize();
      flames.add(Object.assign(LICK, { x: p.x, y: p.y, z: p.z, vx: x * v, vy: 0.6, vz: z * v, dx: q.x, dy: q.y, dz: q.z, length: r * rng.range(0.16, 0.42) * near, width: r * rng.range(0.07, 0.14), delay: rng.range(0, 0.1), life: rng.range(0.35, 0.75), curl: rng.range(-1.3, 1.3), heat: rng.range(0.7, 1.2) }));
    }
    for (let i = 0; i < a.count(50 * w.power); i++) { const near = heading(a, w, rng.next(), q), v = r * rng.range(0.6, 1.8) * near, m = i % 4 ? MOTE.ember : MOTE.ash; MOTE.ember.size = rng.range(0.05, 0.12); m.roll = i; dust.fling(m, w.center.x + q.x * r * 0.4, w.center.y + 0.3, w.center.z + q.z * r * 0.4, q.x * v, rng.range(1.5, 6), q.z * v, rng.range(0.7, 1.9), rng.range(0, 0.12)); }
  };
};

const frost = (a: Act): Matter => {
  const ice = crystals(a), dust = motes(a), { rng } = a;
  return (w) => {
    const n = a.count(46 * w.power), r = w.radius, steps = a.num.weapon === 'sword'; ice.flash.set(w.center.x, w.center.y + r * 0.5, w.center.z, ICE_LIGHT);
    for (let i = 0; i < n; i++) { // dalga gibi: içte kısa ve önce, dışta uzun ve sonra
      const near = heading(a, w, (i + rng.next()) / n, q), out = rng.range(0.55, 1) ** 0.6, d = r * near * out; p.copy(w.center).addScaledVector(q, d); p.y = a.ground(p.x, p.z) - 0.08; q.y = rng.range(0.7, 1.7); q.x += rng.range(-0.3, 0.3); q.z += rng.range(-0.3, 0.3); q.normalize(); const tall = (0.35 + r * 0.17 * out) * rng.range(0.45, 1.2); if (blocksEye(a, p.x, p.z, tall) || (steps && behind(a, w, p) < LANE + tall * 0.5)) continue;
      ice.add(Object.assign(SPIKE, { x: p.x, y: p.y, z: p.z, dx: q.x, dy: q.y, dz: q.z, length: tall, width: tall * rng.range(0.14, 0.24), delay: out * 0.16, stay: rng.range(0.7, 1.7), clear: rng.range(0.4, 0.95) }));
    }
    for (let i = 0; i < a.count(44 * w.power); i++) { const near = heading(a, w, rng.next(), q), v = r * rng.range(0.4, 1.3) * near, m = i % 3 ? MOTE.flake : MOTE.rime; if (m === MOTE.flake) m.size = rng.range(0.06, 0.15); else m.alpha = 0.3; m.roll = i; dust.fling(m, w.center.x + q.x * r * 0.4, w.center.y + 0.4, w.center.z + q.z * r * 0.4, q.x * v, rng.range(0.4, 3), q.z * v, rng.range(0.8, 2.2), rng.range(0, 0.15)); }
  };
};

const wind = (a: Act): Matter => {
  const dust = motes(a), { rng } = a;
  return (w) => {
    const r = w.radius;
    for (let i = 0; i < a.count(90 * w.power); i++) {
      const near = heading(a, w, rng.next(), q), d = r * rng.range(0.2, 0.6), v = r * rng.range(0.7, 1.7) * near, kind = i % 6, m = kind < 3 ? LEAF : kind < 5 ? STRAW : MOTE.dust; m.roll = i;
      if (m === LEAF) { m.size = rng.range(0.16, 0.42); m.spin = rng.range(-8, 8); leafTint(rng); } if (m === MOTE.dust) m.alpha = 0.26;
      dust.fling(m, w.center.x + q.x * d, w.center.y + rng.range(0.1, 1.2), w.center.z + q.z * d, (q.x - q.z * 0.7) * v, rng.range(0.8, 4), (q.z + q.x * 0.7) * v, rng.range(0.8, 1.9), rng.range(0, 0.12)); // çıkarken döner
    }
    a.ctx.atmosphere.impulse(w.center.x, w.center.z, r * 1.8, 1.8, 0.9);
  };
};

/** Yerde sürünen arklar: ortadan dışa, araziye basa basa. */
const crawl = (a: Act, net: Bolt, w: Wave): void => {
  const { rng } = a, { paths } = net, n = Math.round(5 + 4 * w.power); paths.clear();
  for (let i = 0; i < n; i++) {
    const near = heading(a, w, (i + rng.range(0.15, 0.85)) / n, q), far = w.radius * near * rng.range(0.75, 1.1); let x = w.center.x, y = w.center.y + CRAWL.high, z = w.center.z;
    for (let k = 1; k <= CRAWL.legs; k++) {
      const d = (far * k) / CRAWL.legs, bend = rng.range(-0.18, 0.18) * d, nx = w.center.x + q.x * d - q.z * bend, nz = w.center.z + q.z * d + q.x * bend, ny = Math.max(a.ground(nx, nz), w.center.y - AIRBORNE) + CRAWL.high * rng.range(0.4, 1.6), thin = 1 - (k - 1) / CRAWL.legs, thick = CRAWL.width * (0.6 + w.power * 0.5) * (0.6 + w.radius * 0.05);
      if (paths.add(x, y, z, nx, ny, nz, { bits: 4, rough: 0.15, width: [thick * thin, thick * (thin - 0.3)], along: [0.4, 0], level: 1 }, rng) < 0) break;
      if (k < CRAWL.legs) paths.add(nx, ny, nz, nx + (q.x + rng.range(-1, 1)) * far * 0.2, ny + rng.range(0, 0.9), nz + (q.z + rng.range(-1, 1)) * far * 0.2, { bits: 3, rough: 0.18, width: [thick * 0.5, 0.008], along: [0.3, 0], level: 2 }, rng);
      x = nx; y = ny; z = nz;
    }
  }
  net.commit();
};
const storm = (a: Act): Matter => {
  const dust = motes(a), { rng } = a;
  return (w) => {
    const r = w.radius; for (let i = 0; i < a.count(60 * w.power); i++) { const near = heading(a, w, rng.next(), q), v = r * rng.range(0.7, 2) * near; MOTE.spark.size = rng.range(0.05, 0.11); dust.fling(MOTE.spark, w.center.x + q.x * r * 0.3, w.center.y + 0.4, w.center.z + q.z * r * 0.3, q.x * v, rng.range(1, 6), q.z * v, rng.range(0.3, 0.8), rng.range(0, 0.2)); }
  };
};

const MATTER: Record<Element, (a: Act) => Matter> = { fire, frost, wind, storm };

/** Dalgaları sıraya koyar, her kare yürüten işlevi verir. İkinci dalgada göğe burulan kuşaklar da kalkar. */
export const waves = (a: Act, all: readonly Wave[]): ((t: number) => void) => {
  const element = a.num.element as Element, matter = MATTER[element](a), belts = ribbons(a), { rng } = a, last = all[all.length - 1]!, star = all.length > 1 ? orb(a, 'star') : null, lit = all.map((w) => (w.spread < Math.PI ? null : sigil(a, 'blaze', Math.ceil(w.radius * 1.2)))), nets = element === 'storm' ? all.map((_, i) => bolt(a, `crawl-${i}`, SPARK_LOOK, 1400)) : null, lamp = a.lamp('#ffffff'), near = a.num.weapon === 'sword', slim = near ? NEAR.width : 1;
  all.forEach((w, i) => {
    const onGround = (): boolean => w.center.y - a.ground(w.center.x, w.center.z) < AIRBORNE;
    if (nets) for (const d of RESTRIKES) a.at(w.at + d, () => crawl(a, nets[i]!, w));
    a.at(w.at, () => {
      if (onGround()) lit[i]?.place(a.ctx.terrain, w.center.x, w.center.z, a.cast.seed + i); matter(w); a.ctx.cameraFx.shake(0.1 + 0.16 * w.power * i, 0.3); if (i) a.sound('seal_close', w.center, 0.5, 0, 0.7);
      for (let k = 0; k < BELTS; k++) { // kopuk kopuk, her biri kendi eğiminde
        const half = w.spread / Math.PI; BELT.center.copy(w.center); BELT.center.y += rng.range(0.25, 0.6 + w.radius * 0.12); BELT.x.copy(a.dir).addScaledVector(UP, rng.range(-0.1, 0.16)).normalize(); BELT.y.copy(a.right).addScaledVector(UP, rng.range(-0.1, 0.16)).normalize(); const sweep = rng.range(1.1, 2.7) * Math.max(half, 0.6), r = w.radius * rng.range(0.72, 1.05);
        belts.add(Object.assign(BELT, { r0: r * rng.range(0.3, 0.6), r1: r, from: half < 1 ? rng.range(-w.spread, w.spread - sweep) : rng.range(0, TAU), sweep, width: slim * w.radius * rng.range(0.03, k % 3 ? 0.07 : 0.16), heat: rng.range(0.4, 0.95), delay: rng.range(0, 0.09), spin: element === 'wind' ? 2.6 : 0.5 }));
      }
      if (i && w.spread >= Math.PI) for (let k = 0; k < SPIRES; k++) { SPIRE.center.copy(w.center); SPIRE.center.y += 0.2; SPIRE.x.copy(a.dir); SPIRE.y.copy(a.right).negate(); belts.add(Object.assign(SPIRE, { r0: w.radius * rng.range(0.4, 0.6), r1: w.radius * rng.range(0.12, 0.3), from: (k / SPIRES) * TAU + rng.range(-0.4, 0.4), sweep: rng.range(3.4, 5.2), rise: w.radius * rng.range(0.5, 1), width: slim * w.radius * rng.range(0.04, 0.1), heat: rng.range(0.6, 1), delay: k * 0.03 })); }
    });
  });
  return (t) => {
    let glow = 0;
    all.forEach((w, i) => { const age = t - w.at; if (age < 0) return; lit[i]?.show(w.radius * (1 - Math.exp(-age * RING.rate)), RING.light * Math.exp(-age * RING.fade)); nets?.[i]!.set(1.1 * Math.exp(-age * 7), 1); glow = Math.max(glow, w.power * Math.exp(-age * 6)); });
    const age = t - last.at; if (star && age >= 0 && age * STAR.rate < 1) { p.copy(last.center); p.y += last.radius * 0.18; star.show(p, last.radius * 0.75, (near ? NEAR.star : 1) * STAR.light * (1 - age * STAR.rate), { phase: 1 + age * STAR.rate, spin: 0.4 }); }
    lamp.color.copy(toneOf(a).lamp); lamp.position.copy(last.center); lamp.position.y += 1.4 + last.radius * 0.2; lamp.intensity = glow * (near ? NEAR.lamp : 1) * (20 + last.radius * last.radius * 2.2);
  };
};
