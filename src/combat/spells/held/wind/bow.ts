/** Ufuk Yaran: ok dik bir ışık bıçağı olup gider; tarla ardında deniz gibi ikiye açılır, iki yanda duvar kalkar, ufukta gök dikine yarılır. */
import * as THREE from 'three';
import type { Combatant, Quality } from '../../../../contracts';
import { sashSpec } from '../../../../fx/brush/sash';
import type { Act, Frame, Stage } from '../../../act';
import type { HeldTier } from '../../../balance';
import { MOTE, TAU, motes, part, ramp } from '../../../kit';
import { aim, across } from '../../bow';
import { airy, burst, golden } from '../../brushes';
import { BOW_WIND } from '../../wind/bow';
import { grand } from '../grand';
import { loose } from '../loose';
import { STRAW } from '../waves';
import { autumnLeaf, dustRing } from './autumn';
import { Crest } from './crest';
import { Tear } from './tear';

const COLUMNS: Record<Quality, number> = { low: 64, mid: 100, high: 150, ultra: 150 };
/** Bıçağın hızı, m/sn: gözle izlenir */
const SPEED = 105;
interface Wall { near: number; tall: number; part: number; stay: number; fall: number }
/** Yakındaki ve uçtaki boy, yarılan yolun yarı eni, m; duruş ve iniş, sn */
const WALL: Record<HeldTier, Wall> = { 1: { near: 1.3, tall: 4.4, part: 2.2, stay: 0.12, fall: 0.7 }, 2: { near: 2.2, tall: 11, part: 3.6, stay: 0.35, fall: 1 } };
const FIRST = 1.2;
/** Yol bu kadar yüksekten geçerse duvar toprağı bırakıp yolu izler, m */
const BELOW = 2.6;

interface Path { from: THREE.Vector3; way: THREE.Vector3; side: THREE.Vector3; top: THREE.Vector3; reach: number; leave: number }
/** Yolun iki yanında dışa kıvrılan iki duvar. */
const walls = (a: Act, tier: HeldTier, path: Path): void => {
  const pair = [-1, 1].map((s) => ({ s, crest: a.take(`crest-grain-${tier}-${s}`, () => new Crest('grain', COLUMNS[a.ctx.quality])) })), w = WALL[tier], { from, way, side } = path, along = (x: number, z: number): number => from.y + way.y * ((x - from.x) * way.x + (z - from.z) * way.z);
  a.at(path.leave, () => {
    for (const { s, crest } of pair) {
      const lump = a.rng.range(0, 9); crest.rise = 0.3; crest.stay = w.stay; crest.fall = w.fall; crest.far = w.part; crest.curl = 0.85; crest.speed = 3.2;
      crest.lay((x, z) => Math.max(a.ground(x, z), along(x, z) - BELOW), a.cast.seed + s, (share, o) => {
        const d = FIRST + (path.reach - FIRST) * share ** 1.9, tall = THREE.MathUtils.lerp(w.near, w.tall, part(d, 1, 24) ** 0.8) * (0.78 + 0.22 * Math.sin(d * 0.55 + lump) + 0.1 * Math.sin(d * 1.9 + lump)) * (1 - 0.5 * ramp(share, 0.9, 1)) * (0.2 + 0.8 * ramp(d, FIRST, 5)), gap = 0.5 + d * 0.05;
        o.x = from.x + way.x * d + side.x * s * gap; o.z = from.z + way.z * d + side.z * s * gap; o.ox = side.x * s; o.oz = side.z * s; o.tall = tall; o.delay = d / SPEED; o.run = d * s; o.curl = 1; o.sweep = -s * 0.55; // tepesi okun ardından savrulur
      });
    }
  });
};
const route = (a: Act): { path: Path; shot: ReturnType<typeof aim> } => {
  const shot = aim(a), way = shot.way.clone().setY(shot.way.y * 0.15).normalize(), side = new THREE.Vector3(), top = new THREE.Vector3(); across(way, side, top);
  return { shot, path: { from: shot.from, way, side, top, reach: a.reach(shot.from, way, a.num.range), leave: Math.max(0.16, a.num.impactAt - shot.length / SPEED) } };
};

const EDGE = sashSpec({ draw: 0.08, hold: 0.9, fade: 0.25, dry: 0.12, heat: 1.35 });
/** Işık bıçağı: yola dik duran hilal, ucu yukarıda; birim ölçü göğüste 1 m */
const EDGES = [{ out: 0, width: 0.5, tone: 0 }, { out: -0.22, width: 0.34, tone: 0.8 }, { out: -0.5, width: 0.16, tone: 1 }, { out: 0.14, width: 0.1, tone: 0.3 }] as const;
const STREAM = sashSpec({ draw: 0.3, hold: 0.12, fade: 0.7, dry: 0.4, wobble: 0.25 });
/** Göğün yarığı: menzilin katı olarak uzaklığı, boyu, eni ve toprağa gömülen ayağı, m */
const RIFT = { away: 1.9, tall: 74, wide: 104, sunk: 7 } as const;
const p = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

const splitter: Stage = (a) => {
  const { shot, path } = route(a), { from, way, side, top, reach, leave } = path, blade = golden(a, 'edge', 40), air = airy(a), gold = golden(a, 'wings', 130), sky = a.take('sky-tear', () => new Tear()), dust = motes(a), glow = a.lamp('#ffd894'), release = loose(a, 'bow-wind', 2), { rng } = a, hit = a.num.impactAt, at = new THREE.Vector3(), basis = new THREE.Matrix4(), hits: { unit: Combatant; at: number }[] = []; let next = 0, gust = 2;
  const on = (d: number, out: THREE.Vector3): THREE.Vector3 => out.copy(from).addScaledVector(way, d); a.end = 4.2; walls(a, 2, path);
  a.at(0, () => {
    a.sound('bow_draw'); a.sound('bow_wind_cast', a.origin, 1, 0.05, 0.8); a.ctx.atmosphere.impulse(a.origin.x, a.origin.z, 8, -1.6, leave); sky.place(on(a.num.range * RIFT.away, at).setY(from.y - RIFT.sunk), p[0].copy(way).negate(), RIFT.wide, RIFT.tall, a.cast.seed);
    for (const e of EDGES) for (const flip of [1, -0.45]) { p[0].set(e.out - 1.1, -0.5 * flip, 0); p[1].set(e.out + 0.1, 0.1 * flip, 0); p[2].set(e.out + 0.45, 1 * flip, 0); p[3].set(e.out - 1.6, 3 * flip, 0); blade.curve(Object.assign(EDGE, { width: e.width, tone: e.tone, seed: rng.range(0, 9) }), ...p); }
  });
  a.at(leave, () => {
    a.sound('bow_loose', a.origin, 1, 0, 0.85); a.ctx.cameraFx.punch(9, 0.6); a.kick(way, 0.014, 0.25); a.along(from, on(reach, at), a.num.radius, (unit, d) => hits.push({ unit, at: d }));
    for (let i = 0; i < a.count(34); i++) { // duvarların üstünden akan ak teller
      const s = i % 2 ? 1 : -1, d = 2 + reach * 0.6 * rng.next() ** 1.6, long = 5 + d * rng.range(0.25, 0.5), out = 1.6 + d * 0.05 + rng.range(0, 2.4), up = rng.range(0.4, 1.6) + d * 0.14;
      const set = (v: THREE.Vector3, k: number, o: number, h: number): void => { on(d + long * k, v).addScaledVector(side, s * o); v.y = Math.max(a.ground(v.x, v.z), v.y - BELOW) + h; }; set(p[0], 0, 0.7, 0.3); set(p[1], 0.3, out * 0.7, up * 0.7); set(p[2], 0.65, out, up * 1.2); set(p[3], 1, out * 1.7, up * 1.05);
      (i % 4 ? air : gold).curve(Object.assign(STREAM, { width: rng.range(0.05, 0.2) + d * 0.006, delay: d / SPEED + rng.range(0, 0.14), tone: rng.range(0, 0.6), heat: rng.range(0.3, 0.9), seed: rng.range(0, 9), floor: -1e4 }), ...p);
    }
    for (let i = 0; i < a.count(170); i++) { // yarıktan iki yana savrulan başak ve yaprak
      const d = 1.5 + reach * 0.6 * rng.next() ** 1.8, s = i % 2 ? 1 : -1, v = rng.range(3, 9) + d * 0.06, m = i % 3 ? STRAW : autumnLeaf(rng, 0.12, 0.28); on(d, at).addScaledVector(side, s * 0.7); m.roll = rng.range(0, TAU);
      dust.fling(m, at.x, Math.max(a.ground(at.x, at.z), at.y - BELOW) + rng.range(0.2, 1.4), at.z, side.x * s * v + way.x * v * 0.8, rng.range(2, 8.5), side.z * s * v + way.z * v * 0.8, rng.range(1.2, 2.8), d / SPEED);
    }
  });
  a.at(hit, () => {
    a.sound('bow_wind_hit', shot.to, 1, 0, 0.8); a.ctx.cameraFx.shake(0.34, 0.45); a.impact(shot.to); at.copy(shot.to).setY(a.ground(shot.to.x, shot.to.z)); burst(a, gold, at, { n: 12, long: [1.6, 3.6], width: [0.1, 0.32], up: [0.15, 0.8], twist: 0.5, heat: 1, fade: 0.5 }); dustRing(a, at, 26, 1, 10);
  });
  a.at(hit + 0.85, () => { for (let i = 0; i < a.count(90); i++) { const d = rng.range(2, 34), s = rng.range(-1, 1), m = i % 4 ? STRAW : MOTE.dust; on(d, at).addScaledVector(side, s * (3 + d * 0.16)); m.roll = rng.range(0, TAU); if (m === MOTE.dust) m.alpha = 0.22; dust.fling(m, at.x, at.y + rng.range(0.5, 4), at.z, way.x * 2, rng.range(-0.4, 0.8), way.z * 2, rng.range(1.4, 2.6), rng.range(0, 0.4)); } });
  return (t, dt) => {
    release(t, dt); const front = (t - leave) * SPEED, pull = ramp(t, 0, leave), d = Math.max(0.9 - 0.35 * pull, Math.min(front + 0.9, reach));
    on(d, blade.object.position); blade.object.position.y -= 0.5; blade.object.quaternion.setFromRotationMatrix(basis.makeBasis(way, top, side)); blade.object.scale.setScalar(t < leave ? 0.25 + 0.3 * pull : 1 + 3.4 * part(d, 1, 34)); blade.fade = front < reach ? 1 : 0;
    sky.open = ramp(t, leave + 0.08, hit + 0.3) * (1 - 0.97 * ramp(t, hit + 0.7, a.end - 0.5)); sky.fade = 1 - ramp(t, a.end - 1, a.end - 0.2);
    for (; next < hits.length && hits[next]!.at <= front; next++) a.hurt(hits[next]!.unit, 1, way.x, way.z);
    for (; gust < reach && gust <= front; gust += 8) { on(gust, at); a.ctx.atmosphere.impulse(at.x, at.z, 9.5, 2.8, 1.9); if (at.y - a.ground(at.x, at.z) < BELOW) a.mark({ kind: 'cut', x: at.x, z: at.z, radius: 4, strength: 0.8, angle: Math.atan2(way.z, way.x) }); }
    a.dim(0.22 * pull * (1 - ramp(t, hit + 0.2, hit + 1))); on(Math.min(d, shot.length + 6), glow.position); glow.position.y += 1; glow.intensity = t < leave ? 10 * pull : 60 * Math.exp(-(t - leave) * 3.4);
  };
};
const breath: Stage = (a): Frame => { const base = grand('bow-wind', 1, BOW_WIND.stage)(a); walls(a, 1, route(a).path); return base; };

export const BOW_WIND_HELD: Record<HeldTier, Stage> = { 1: breath, 2: splitter };
