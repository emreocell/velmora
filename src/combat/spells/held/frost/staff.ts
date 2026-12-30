/** Uzun Kış: yer donar, hedefin ardında dev bir buz ağacı dallanır; vuruşta bütün dallar bir anda kırağı açar, tipi iner, sonunda ağaç dal dal çatlayıp kar olur. */
import * as THREE from 'three';
import type { Stage } from '../../../act';
import { TAU, motes, part, ramp, shock } from '../../../kit';
import { brushes, groundPaint, orbitStroke, skate } from '../../arcane-kit';
import { Bergs, bergSpec } from '../bergs';
import { loose } from '../loose';
import { SNOW } from '../snow';
import { TREE_HIGH, frostTree } from '../tree';

/** Ağacın kökü hedefin bu kadar ardındadır: hedefi hiçbir an örtmez, m */
const BEHIND = 5.5;
const ROOTS = 7;
const GROWS = 0.12;
/** Kırağının açılma süresi ve ağacın çatladığı an, vuruştan sonra sn */
const BLOOMS = 0.42;
const CRACKS = 2.7;
const SHATTERS = 1.25;
const CROWN = 7.5;
const STORM = 13;
const COLD = new THREE.Color('#9fc4ff');
const RIDGE = bergSpec({});
const p = new THREE.Vector3();
const q = new THREE.Vector3();

export const longWinter: Stage = (a) => {
  const tree = a.take('frost-tree', frostTree), ice = a.take('bergs', () => new Bergs(90)), lake = groundPaint(a, 'lake', 12), ring = shock(a, 15, '#8fd0ff', '#6f8fc0'), brush = brushes(a, 'ice'), dust = motes(a), glow = a.lamp('#8fcfff'), crown = a.lamp('#bfe4ff'), release = loose(a, 'staff-frost', 2);
  const { rng } = a, hit = a.num.impactAt, hub = a.target, cracks = hit + CRACKS, facing = Math.atan2(a.dir.z, a.dir.x); hub.y = a.ground(hub.x, hub.z); q.copy(hub).y += 2; const root = hub.clone().addScaledVector(a.dir, Math.min(BEHIND, Math.max(0.5, a.reach(q, a.dir, BEHIND + 2) - 2))); root.y = a.ground(root.x, root.z); a.end = 6.2; a.hunt(); let fall = 0;
  const inCrown = (out: THREE.Vector3): void => { const s = rng.range(0, TAU), r = CROWN * Math.sqrt(rng.next()); out.set(root.x + Math.cos(s) * r, root.y + rng.range(4, TREE_HIGH - 1) - r * 0.25, root.z + Math.sin(s) * r); };
  a.at(0, () => {
    a.sound('staff_frost_cast'); lake.place(a.ctx.terrain, hub.x, hub.z, a.cast.seed); tree.object.position.copy(root); tree.object.rotation.y = -facing; a.ctx.atmosphere.impulse(hub.x, hub.z, 12, -0.7, 1);
    for (let i = 0; i < a.count(12); i++) { const s = (i / 12) * TAU + rng.range(-0.2, 0.2), r = rng.range(7, 11); p.set(hub.x + Math.cos(s) * r, 0, hub.z + Math.sin(s) * r); p.y = a.ground(p.x, p.z); skate(a, brush, p, root, 0.25, rng.range(-1.5, 1.5), { width: rng.range(0.12, 0.4), delay: rng.range(0, 0.45), draw: 0.4, hold: 0.1, fade: 0.4 }); } // yerdeki soğuk ağaca akar
    for (let i = 0; i < a.count(7); i++) orbitStroke(brush, p.copy(root).setY(root.y + 0.3 + i * 0.7), rng.range(0, TAU), rng.range(-0.15, 0.15), rng.range(2.4, 3.6), rng.range(1.2, 1.8), 0, rng.range(2, 4), rng.range(1, 2.4), { width: rng.range(0.1, 0.36), delay: 0.1 + i * 0.08, draw: 0.35, hold: 0.05, fade: 0.4 });
  });
  a.at(hit, () => {
    ring.place(a.ctx.terrain, hub, a.cast.seed); a.sound('staff_frost_hit', hub); a.sound('staff_frost_hit', root, 0.6, 0.1, 0.6); a.ctx.cameraFx.shake(0.45, 0.6); a.ctx.cameraFx.punch(5, 0.35); a.ctx.atmosphere.impulse(hub.x, hub.z, 20, 2, 1.2); a.impact(hub, { kind: 'frost', x: hub.x, z: hub.z, radius: a.num.radius, strength: 1 }); a.blast(hub);
    for (let i = 0; i < ROOTS; i++) { // kökler: ağaçtan dışa koşan alçak buz sırtları
      const s = facing + Math.PI + ((i + 0.5) / ROOTS - 0.5) * 4.6, bow = rng.range(-0.25, 0.25), far = rng.range(9, 13); for (let d = 1.6, k = 0; d < far; d += rng.range(1.1, 1.7), k++) {
        const turn = s + bow * (d / far), x = root.x + Math.cos(turn) * d, z = root.z + Math.sin(turn) * d; if (Math.hypot(x - a.origin.x, z - a.origin.z) < 3.2 || Math.hypot(x - hub.x, z - hub.z) < 1.3 || (k % 2 && a.rate < 0.5)) continue;
        RIDGE.root.set(x, a.ground(x, z) - 0.25, z); RIDGE.out.set(Math.cos(turn), 0, Math.sin(turn)); const tall = 2.7 * (1 - 0.6 * (d / far)) * rng.range(0.55, 1.25); ice.add(Object.assign(RIDGE, { high: tall, width: tall * rng.range(0.32, 0.5), depth: tall * rng.range(0.4, 0.6), lean: rng.range(0.3, 0.6), peak: 1, delay: d * 0.018, grow: 0.18, stay: CRACKS - 0.2 + rng.range(-0.3, 0.3), fade: 0.7 }));
      }
    }
    for (let i = 0; i < a.count(190); i++) { inCrown(p); const m = i % 5 ? SNOW.flake : SNOW.mist; m.size = i % 5 ? rng.range(0.06, 0.18) : rng.range(0.7, 1.4); m.roll = i; q.copy(p).sub(root).setY(0).normalize(); dust.fling(m, p.x, p.y, p.z, q.x * rng.range(2, 9), rng.range(-1, 4), q.z * rng.range(2, 9), rng.range(1.2, 3), rng.range(0, 0.2)); }
    for (let i = 0; i < a.count(12); i++) orbitStroke(brush, p.copy(hub).setY(hub.y + rng.range(0.3, 1.4)), rng.range(0, TAU), rng.range(-0.1, 0.15), rng.range(3, 6), rng.range(9, 13), 0, rng.range(1, 2.2), rng.range(0, 1), { width: rng.range(0.15, 0.5), delay: rng.range(0, 0.2), draw: 0.24, hold: 0.08, fade: 0.5 });
  });
  a.at(cracks, () => { // tepeden köke çatlar
    a.sound('staff_frost_hit', root, 0.8, 0, 0.75); a.ctx.cameraFx.shake(0.25, 0.7); a.ctx.atmosphere.impulse(root.x, root.z, 14, 1.2, 0.9);
    for (let i = 0; i < a.count(260); i++) { inCrown(p); const m = i % 4 ? (i % 2 ? SNOW.flake : SNOW.shard) : SNOW.mist; m.size = i % 4 ? rng.range(0.07, 0.24) : rng.range(0.9, 1.8); m.roll = i; dust.fling(m, p.x, p.y, p.z, rng.range(-2, 2), rng.range(-2, 1), rng.range(-2, 2), rng.range(1.2, 2.6), (1 - (p.y - root.y) / TREE_HIGH) * SHATTERS + rng.range(0, 0.3)); }
  });
  return (t, dt) => {
    release(t, dt); const age = t - hit, chime = age < 0 ? 0 : Math.exp(-age * 3.5), gone = part(t, cracks, cracks + SHATTERS), late = 1 - ramp(t, cracks + 0.4, a.end - 0.4);
    tree.grow = 0.86 * part(t, GROWS, hit) ** 0.8 + (age > 0 ? 0.16 : 0); tree.phase = 0.12 * ramp(t, hit * 0.6, hit) + 0.88 * (1 - (1 - part(t, hit, hit + BLOOMS)) ** 3) * (age > 0 ? 1 : 0); tree.gone = gone; tree.flash = 0.9 * chime + 0.18 + 0.7 * Math.exp(-Math.abs(t - cracks) * 9); ice.flash = chime + 0.5 * Math.exp(-Math.abs(t - cracks) * 9);
    lake.grow = ramp(t, 0.02, 1.2); lake.glow = 0.25 + 0.7 * chime; lake.fade = 1 - ramp(t, 5, a.end); ring.update(age);
    if (t > 0.3) for (fall += dt * 330 * a.rate * late * (age > 0 ? 1 : 0.35); fall >= 1; fall--) { // eğik inen tipi ve ağır kar
      const fast = rng.next() < 0.6, m = fast ? SNOW.streak : SNOW.flake, s = rng.range(0, TAU), r = STORM * Math.sqrt(rng.next()); m.size = fast ? rng.range(0.05, 0.1) : rng.range(0.08, 0.2); m.roll = s; const blow = fast ? rng.range(7, 12) : 1.6; dust.fling(m, hub.x + Math.cos(s) * r - a.right.x * blow * 0.4, hub.y + rng.range(5, 10), hub.z + Math.sin(s) * r - a.right.z * blow * 0.4, a.right.x * blow, fast ? rng.range(-13, -9) : rng.range(-2.4, -1), a.right.z * blow, fast ? 0.8 : rng.range(1.6, 2.8), 0);
    }
    a.dim(0.6 * ramp(t, 0, 0.5) * late); a.tint(COLD, 0.25 * ramp(t, 0.2, 1) * late);
    glow.position.copy(root).addScaledVector(a.dir, -2.2).y += 2.4; glow.intensity = (30 * ramp(t, 0.2, hit) + 90 * chime) * (1 - gone); crown.position.copy(root).y += 7; crown.intensity = age < 0 ? 0 : (60 + 170 * chime) * (1 - gone);
  };
};
