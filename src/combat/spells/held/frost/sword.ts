/** Buzul Yolu: atılışın iki yanında yer yarılır, dev buzul duvarları kabarır; yol önde sürer, ucunda pruva gibi bir buzul doğrulur, sonra bütün cadde sırayla dışa yatıp çöker. */
import * as THREE from 'three';
import type { Stage } from '../../../act';
import { motes, part, ramp } from '../../../kit';
import type { Combatant } from '../../../../contracts';
import { brushes, petals, skate } from '../../arcane-kit';
import { iceTall, isGiant, shackle } from '../../frost/shackle';
import { Bergs, bergSpec } from '../bergs';
import { loose } from '../loose';
import { IceRoad } from '../road';
import { SNOW } from '../snow';

const STEP_STARTS = 0.03;
const STEP_SECONDS = 0.13;
/** Yolun atılıştan sonra sürdüğü boy, m */
const BEYOND = 17;
/** Duvar: blok aralığı, yolun yarı eni (dip, uç), boyu (başta, sonda), m */
const WALL = { gap: 2.7, near: 3.7, far: 5, low: 2.8, tall: 7 } as const;
/** Buzulun yol boyunca ilerleme hızı, m/sn */
const SURGE = 48;
const PROW = { high: 12.5, width: 6.4, depth: 7 } as const;
/** Pruvanın parçaları: yan, ileri (m), boy payı */
const FLEET = [[0, 1.5, 1], [-3.6, 2.6, 0.66], [3.9, 2.4, 0.74], [-1.9, 0.2, 0.36], [2.1, 0, 0.3]] as const;
/** Yolun son `within` metresinde düşman varsa kahraman onun `short` m önünde durur, m */
const HALT = { within: 5.5, short: 2.2, least: 1.5 } as const;
const STANDS = 1.6;
/** Vurulanın buzda kaldığı süre, sn; devin çevresinde bu kadar yakındaki buzul alçak kalır, m */
const CASED = 1.1;
const CLEAR = 5;
/** Çöküşün baştan sona yürüme süresi */
const TOPPLE = 0.7;
const MELTS = 26;
/** Çit, alçak duvar ve çalı buzulu durdurmaz; engele bu yükseklikte bakılır, m */
const OVER = 2.6;
const BLOCK = bergSpec({});
const p = new THREE.Vector3();
const q = new THREE.Vector3();

export const glacierRoad: Stage = (a) => {
  const ice = a.take('bergs', () => new Bergs(90)), path = a.take('ice-road', () => new IceRoad()), brush = brushes(a, 'ice'), lotus = petals(a, 'ice'), dust = motes(a), glow = a.lamp('#7fc8ff'), end = a.lamp('#a8dcff'), release = loose(a, 'sword-frost', 2);
  const { rng } = a, hit = a.num.impactAt, chest = a.origin.clone().setY(a.origin.y + 0.9), free = a.reach(chest, a.dir, a.num.range + BEYOND), len = Math.max(1.5, Math.min(free, a.num.range) - 0.6), far = a.reach(q.copy(a.origin).setY(a.origin.y + OVER), a.dir, a.num.range + BEYOND), ahead = Math.max(0, Math.min(BEYOND, far - len - 1)), road = len + ahead, finish = a.spot(len, 0, new THREE.Vector3()), halt = finish.clone(), prowAt = hit + ahead / SURGE + 0.05, sinks = hit + STANDS; a.end = 4.8;
  let stop = len; a.along(chest, a.spot(len + HALT.short, 0, q).setY(q.y + 0.9), a.num.radius - 0.4, (u) => {
    const d = (u.position.x - a.origin.x) * a.dir.x + (u.position.z - a.origin.z) * a.dir.z; if (d > len - HALT.within) stop = Math.min(stop, Math.max(HALT.least, d - HALT.short));
  }); a.spot(stop, 0, halt);
  const giants: Combatant[] = []; a.along(chest, a.spot(road + 2, 0, q).setY(chest.y), WALL.far + CLEAR, (u) => { if (isGiant(u)) giants.push(u); });
  /** Devin içinden buzul çıkmaz, yanındaki de onu örtmez. */
  const cap = (at: THREE.Vector3, high: number): number => { for (const u of giants) { const gap = Math.hypot(at.x - u.position.x, at.z - u.position.z) - u.radius; if (gap < 0) return 0; if (gap < CLEAR) high = Math.min(high, iceTall(u)); } return high; };
  const passes = (d: number): number => (d < len ? STEP_STARTS + STEP_SECONDS * (d / len) : hit + (d - len) / SURGE);
  const berg = (d: number, off: number, high: number, width: number, peak: number, lean: number): void => {
    const side = Math.sign(off); a.spot(d, 0, p); p.y += OVER; const open = a.reach(p, q.copy(a.right).multiplyScalar(side), Math.abs(off) + 2) - 1.2, room = Math.min(1, open / Math.abs(off)); if (room < 0.35) return;
    a.spot(d, off * room, BLOCK.root); BLOCK.root.y -= 0.5; BLOCK.out.copy(q).addScaledVector(a.dir, rng.range(-0.25, 0.4)).normalize();
    high = cap(BLOCK.root, high); if (!high) return;
    ice.add(Object.assign(BLOCK, { high: high * room * rng.range(0.85, 1.2), width: width * rng.range(0.85, 1.15), depth: width * rng.range(0.6, 0.85), lean: lean * rng.range(0.7, 1.3), peak, delay: passes(d), grow: rng.range(0.2, 0.3), stay: sinks - passes(d) + TOPPLE * (d / road) + rng.range(-0.08, 0.12), fade: rng.range(0.6, 0.85) }));
    for (let i = 0; i < a.count(6); i++) { const m = i % 2 ? SNOW.mist : SNOW.flake; m.size = i % 2 ? rng.range(0.4, 0.8) : rng.range(0.07, 0.2); m.roll = i + d; dust.fling(m, BLOCK.root.x, BLOCK.root.y + 0.6, BLOCK.root.z, q.x * rng.range(-3, 3), rng.range(2, 8), q.z * rng.range(-3, 3), rng.range(0.6, 1.4), passes(d)); }
  };
  a.at(0, () => {
    a.sound('sword_frost_cast'); a.sound('dash'); path.place(a.ctx.terrain, a.origin, a.dir, road + 1, WALL.far * 0.86, a.cast.seed);
    for (let i = 0; i < a.count(10); i++) { const s = rng.range(-1.6, 1.6); skate(a, brush, a.spot(len * 0.2, s * 0.6, p), a.spot(len - 0.6, s, q), 0.1 + 0.1 * i, s * 1.4, { width: rng.range(0.1, 0.32), delay: STEP_STARTS + i * 0.008, draw: 0.13, hold: 0.02, fade: 0.3 }); }
    for (let d = 1.4, i = 0; d < road - 1; d += WALL.gap * rng.range(0.85, 1.1), i++) for (const side of [-1, 1]) {
      const k = d / road, off = side * (WALL.near + (WALL.far - WALL.near) * k), high = WALL.low + (WALL.tall - WALL.low) * k ** 0.8; berg(d, off * 1.18, high, rng.range(2.8, 3.8), rng.range(0.1, 0.5), 0.2);
      if (a.rate > 0.4) berg(d + rng.range(-1, 1), off * rng.range(0.72, 0.8), high * rng.range(0.18, 0.34), rng.range(1, 1.7), rng.range(0.4, 0.9), 0.35);
    }
  });
  a.at(hit, () => {
    a.sound('sword_frost_hit', finish); a.ctx.cameraFx.punch(5, 0.25); a.ctx.cameraFx.shake(0.32, 0.5); a.spot(len / 2, 0, p); a.ctx.atmosphere.impulse(p.x, p.z, len * 0.7, 1.4, 0.6); a.impact(finish);
    for (let s = 0.1; s <= 1; s += 0.18) { a.spot(len * s, 0, p); a.mark({ kind: 'frost', x: p.x, z: p.z, radius: 2.4, strength: 0.9 }); }
    q.copy(finish).setY(finish.y + 0.9); a.along(chest, q, a.num.radius - 0.4, (u) => {
      if (isGiant(u)) shackle(a, lotus, u, CASED); else for (let i = 0; i < 5; i++) { const s = Math.atan2(a.dir.z, a.dir.x) + (i - 2) * 0.75; BLOCK.out.set(Math.cos(s), 0, Math.sin(s)); BLOCK.root.copy(u.position).addScaledVector(BLOCK.out, 0.9).y -= 0.2; ice.add(Object.assign(BLOCK, { high: iceTall(u, 0) * rng.range(0.5, 0.85), width: rng.range(0.7, 1.1), depth: 0.6, lean: 0.3, peak: 0.8, delay: i * 0.03, grow: 0.16, stay: CASED, fade: 0.5 })); } // vurulan buzun içinde kalır
      a.hurt(u, 1, a.dir.x + rng.range(-0.4, 0.4), a.dir.z);
    });
  });
  if (ahead > 4) a.at(prowAt, () => { // yolun ucunda pruva
    a.spot(road + 1, 0, p); a.sound('sword_frost_hit', p, 0.9, 0, 0.62); a.ctx.cameraFx.shake(0.4, 0.45); a.ctx.atmosphere.impulse(p.x, p.z, 12, 2, 0.9); a.mark({ kind: 'frost', x: p.x, z: p.z, radius: 6, strength: 0.9 });
    const stay = sinks + TOPPLE - prowAt; for (const [side, on, k] of FLEET) {
      a.spot(road + on, side, BLOCK.root); const high = cap(BLOCK.root, PROW.high * k); if (!high) continue; BLOCK.root.y -= 0.5; BLOCK.out.copy(a.dir).addScaledVector(a.right, side * 0.12).normalize(); ice.add(Object.assign(BLOCK, { high, width: PROW.width * (0.4 + 0.6 * k), depth: PROW.depth * (0.4 + 0.6 * k), lean: side ? 0.1 : -0.16, peak: 0.75, delay: Math.abs(side) * 0.02, grow: 0.34, stay: stay + rng.range(0, 0.15), fade: 0.95 }));
    }
    for (let i = 0; i < a.count(130); i++) { const m = i % 3 ? SNOW.flake : SNOW.mist, s = rng.range(-1, 1); m.size = i % 3 ? rng.range(0.06, 0.2) : rng.range(0.8, 1.6); m.roll = i; a.spot(road - 1, s * 4, p); dust.fling(m, p.x, p.y + 0.4, p.z, a.right.x * s * 5 - a.dir.x * rng.range(0, 6), rng.range(2, 11), a.right.z * s * 5 - a.dir.z * rng.range(0, 6), rng.range(1, 2.6), rng.range(0, 0.15)); }
  });
  a.at(sinks, () => { // cadde sırayla çöker
    a.sound('sword_frost_hit', finish, 0.7, 0, 0.8); a.ctx.cameraFx.shake(0.2, TOPPLE);
    for (let i = 0; i < a.count(200); i++) { const k = rng.next(), side = i % 2 ? 1 : -1, m = i % 3 ? SNOW.flake : SNOW.mist; a.spot(k * road, side * rng.range(3, 5.8), p); m.size = i % 3 ? rng.range(0.06, 0.24) : rng.range(0.9, 1.7); m.roll = k * 40; dust.fling(m, p.x, p.y + rng.range(0.3, 4.5) * (0.4 + k), p.z, a.right.x * side * rng.range(0, 3), rng.range(-1, 3), a.right.z * side * rng.range(0, 3), rng.range(0.9, 2.2), k * TOPPLE + rng.range(0, 0.4)); }
  });
  return (t, dt) => {
    release(t, dt); const age = t - hit, step = part(t, STEP_STARTS, STEP_STARTS + STEP_SECONDS), late = t - prowAt; a.carry(halt, 1 - (1 - step) ** 2);
    path.head = t < hit ? len * step : Math.min(road + 1, len + age * SURGE); path.tail = t < sinks + 0.6 ? -9 : (t - sinks - 0.6) * MELTS - 2;
    ice.flash = path.flash = age < 0 ? 0 : Math.exp(-age * 5) + (late > 0 ? 0.8 * Math.exp(-late * 5) : 0) + 0.4 * Math.exp(-Math.abs(t - sinks) * 10); a.dim(0.3 * ramp(t, 0, 0.2) * (1 - ramp(t, sinks, sinks + 0.8)));
    glow.position.copy(finish).addScaledVector(a.dir, 1.5); glow.position.y += 1.2; glow.intensity = age < 0 ? 0 : (14 + 50 * Math.exp(-age * 2.2)) * (1 - ramp(t, sinks, sinks + 1));
    a.spot(road - 3.5, 0, end.position); end.position.y += 1.5; end.intensity = late < 0 ? 0 : (26 + 90 * Math.exp(-late * 3)) * (1 - ramp(t, sinks + 0.4, sinks + 1.4));
  };
};
