import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Solid } from '../../contracts';
import { STEP } from '../../core/loop';
import { Solids } from '../../core/solids';
import { Arrival } from './arrival';
import { Gallop, type Reins, type Track } from './gallop';
import { BEATS } from './hooves';
import { Sway } from './sway';
import { BOLT, GALLOP, GLIDE_LEAP, SHORE, SWAY, TIERS, type SteedStage } from './tuning';

interface Land { floor?(x: number, z: number): number; water?: number; /** x düzleminde duran engel: uzaklığı ve yüksekliği. */ wall?: { z: number; tall: number } }
const world = (land: Land): Track => ({
  floorAt: (x, z) => land.floor?.(x, z) ?? 0,
  waterAt: () => land.water ?? -Infinity,
  pushOut: () => false,
  sweep: (from, dir, max) => { const w = land.wall; return !w || from.y > w.tall || dir.z >= 0 || from.z < w.z ? max : Math.min(max, (w.z - from.z) / dir.z); },
});
const ride = (land: Land = {}, stage: SteedStage = 1) => {
  const seen = { leaps: 0, lands: 0, glides: 0 }, g = new Gallop(world(land), { leap: () => seen.leaps++, land: () => seen.lands++, glide: (on) => { if (on) seen.glides++; } });
  g.stage = stage; g.place(0, land.floor?.(0, 0) ?? 0, 0, 0);
  const go = (seconds: number, reins: Partial<Reins> = {}): Gallop => {
    for (let t = 0; t < seconds - 1e-6; t += STEP) g.step(STEP, { moveX: 0, moveY: 1, yaw: 0, hurry: true, jump: false, jumpHeld: false, ...reins });
    return g;
  };
  return { g, go, seen };
};

it('kamera nalla salınır: yürüyüşte neredeyse durur, tam hızda birkaç santimi geçmez, inişte vurgulanır', () => {
  const swing = (gait: 'yuruyus' | 'tamhiz', stride: number, speed: number, quick: number): number => {
    const sway = new Sway(); let most = 0;
    for (let t = 0, i = 0; t < 4; t += STEP) {
      const beats = BEATS[gait], b = beats[i % beats.length]!;
      if (t >= (Math.floor(i / beats.length) + b.at) * stride) { sway.strike(b, quick); i++; }
      sway.update(STEP, 1, 0.06 * Math.sin((t / stride) * Math.PI * 2), speed); if (t > 1) most = Math.max(most, Math.abs(sway.y)); expect(Math.abs(sway.roll)).toBeLessThan(0.012);
    }
    return most;
  };
  const walk = swing('yuruyus', 1.1, 1.6, 0), full = swing('tamhiz', 0.42, 27, 1);
  expect(walk).toBeLessThan(0.012); expect(full).toBeGreaterThan(walk * 2); expect(full).toBeLessThan(0.07);
  const land = new Sway(); land.jolt(-9 * SWAY.land); let low = 0; for (let t = 0; t < 0.3; t += STEP) { land.update(STEP, 1, 0, 20); low = Math.min(low, land.y); }
  expect(low).toBeLessThan(-0.015); expect(low).toBeGreaterThan(-0.12);
});

describe('atın bedeni', () => {
  it('ağır başlar, dörtnala varır; her basamak öncekinden hızlıdır', () => {
    const { go } = ride();
    expect(go(0.5).speed).toBeLessThan(TIERS.gallop[0] * 0.4); expect(go(3).speed).toBeGreaterThan(TIERS.gallop[0] * 0.9);
    expect(go(4).speed).toBeCloseTo(TIERS.gallop[0], 0);
    for (let i = 1; i < 5; i++) for (const row of [TIERS.gallop, TIERS.canter, TIERS.leap]) expect(row[i]!).toBeGreaterThan(row[i - 1]!);
  });
  it('dörtnalda dönüş yayı geniş, yavaşken dardır', () => {
    const arc = (hurry: boolean): number => { const { g, go } = ride(); go(8, { hurry }); go(1.2, { hurry, moveX: 1, moveY: 0 }); return Math.abs(g.yaw); };
    expect(arc(true)).toBeLessThan(arc(false) * 0.85);
    const { g, go } = ride(); go(8); go(1, { moveX: 1, moveY: 0 });
    expect(Math.abs(g.turn)).toBeLessThan((GALLOP.turnFast + GALLOP.turnSlow) / 2);
  });
  it('dizgini çekince durur, geri geri koşmaz', () => { const { g, go } = ride(); go(6); go(2.5, { moveY: -1 }); expect(g.speed).toBe(0); });
  it('alçak duvardan kendiliğinden atlar, yükseğe çarpmadan kıvrılır', () => {
    const low = ride({ wall: { z: -45, tall: 1 } }); low.go(6);
    expect([low.seen.leaps, low.seen.lands]).toEqual([1, 1]); expect(low.g.pos.z).toBeLessThan(-46);
    const high = ride({ wall: { z: -45, tall: 6 } }); let most = 0;
    for (let t = 0; t < 9; t += 0.1) most = Math.max(most, Math.abs(high.go(0.1).yaw));
    expect(high.seen.leaps).toBe(0); expect(most).toBeGreaterThan(0.2);
  });
  it('ağacın yanından yapraklarına dalmadan geçer, iki direğin arasından sapmaz', () => {
    const TRUNK = 0.35, among = (trees: [number, number][], stage: SteedStage = 3): { nearest: number; g: Gallop } => {
      const track: Track = {
        ...world({}),
        sweep: (from, dir, max, radius) => trees.reduce((least, [x, z]) => {
          const dx = x - from.x, dz = z - from.z, along = dx * dir.x + dz * dir.z, off = Math.abs(dx * dir.z - dz * dir.x), r = TRUNK + radius;
          return along < 0 || off > r ? least : Math.min(least, Math.max(0, along - Math.sqrt(r * r - off * off)));
        }, max),
      };
      const g = new Gallop(track, { leap: () => undefined, land: () => undefined, glide: () => undefined }); g.stage = stage; g.place(0, 0, 0, 0);
      let nearest = Infinity;
      for (let t = 0; t < 9; t += STEP) { g.step(STEP, { moveX: 0, moveY: 1, yaw: 0, hurry: true, jump: false, jumpHeld: false }); for (const [x, z] of trees) nearest = Math.min(nearest, Math.hypot(g.pos.x - x, g.pos.z - z)); }
      return { nearest, g };
    };
    expect(Math.min(...[-0.6, 0, 0.6].map((x) => among([[x, -60]]).nearest))).toBeGreaterThan(1.1);
    expect(Math.min(...[-0.6, 0, 0.6].map((x) => among([[x, -130]], 5).nearest)), 'en hızlı at').toBeGreaterThan(1);
    const gate = among([[-1.3, -60], [1.3, -60]]); expect(Math.abs(gate.g.pos.x)).toBeLessThan(1.3); expect(gate.g.pos.z).toBeLessThan(-70);
  });
  it('dördüncü basamağa dek suda ağırlaşır, sonra yüzünde koşar', () => {
    const land = { water: 0, floor: () => -4 };
    const deep = ride(land, 3); deep.go(6); const light = ride(land, 4); light.go(6);
    expect(deep.g.wet).toBeGreaterThan(0.5); expect(deep.g.speed).toBeLessThan(TIERS.gallop[2] * 0.45);
    expect(light.g.onWater).toBe(true); expect(light.g.pos.y).toBeCloseTo(0, 1); expect(light.g.speed).toBeGreaterThan(TIERS.gallop[3] * 0.9);
  });
  it('binicisiz at kıyıya dörtnala dalmaz', () => {
    const track: Track = { ...world({ floor: (_x, z) => (z < -120 ? -4 : 0) }), waterAt: (_x, z) => (z < -120 ? -0.2 : -Infinity) };
    const g = new Gallop(track, { leap: () => undefined, land: () => undefined, glide: () => undefined }); g.stage = 3; g.place(0, 0, 0, 0);
    const arrival = new Arrival({ track, gallop: g } as never); let fastest = 0;
    for (let t = 0; t < 12 && g.wet === 0; t += STEP) { const r = { moveX: 0, moveY: 1, yaw: 0, hurry: true, jump: false, jumpHeld: false }; arrival.shy(r); g.step(STEP, r); fastest = Math.max(fastest, g.speed); }
    expect(fastest).toBeGreaterThan(TIERS.gallop[2] * 0.8); expect(g.speed).toBeLessThan(SHORE.pace * 1.3);
  });
  it('yokuş üçüncü basamağa dek yorar, sonra yormaz', () => {
    const land = { floor: (_x: number, z: number) => -z * 0.5 }, slow = ride(land, 2), sure = ride(land, 3);
    expect(slow.go(8).speed).toBeLessThan(TIERS.gallop[1] * 0.75);
    expect(sure.go(8).speed).toBeGreaterThan(TIERS.gallop[2] * 0.9);
    expect(sure.g.pitch).toBeGreaterThan(0.3);
  });
  it('yalnız beşinci basamak süzülür; süzülme uzun sürer ama biter', () => {
    const leap = (stage: SteedStage): number => { const r = ride({}, stage); r.go(5); r.go(STEP, { jump: true, jumpHeld: true }); let t = 0; while (r.g.airborne && t < 9) { r.go(STEP, { jumpHeld: true }); t += STEP; } return t; };
    const short = leap(4), long = leap(5);
    expect(long).toBeGreaterThan(short + 0.8); expect(long).toBeLessThan(short + GLIDE_LEAP.seconds + 1);
  });
  it('vuruşta hızını yitirir, sonra toparlar', () => { const { g, go } = ride(); go(8); const was = g.speed; g.stagger(); expect(g.speed).toBeLessThan(was * 0.6); go(5); expect(g.speed).toBeGreaterThan(was * 0.9); });
  it('yol ona hız katar', () => {
    const bare = ride(), paved = new Gallop({ ...world({}), road: () => true }, { leap: () => undefined, land: () => undefined, glide: () => undefined }); paved.place(0, 0, 0, 0);
    for (let t = 0; t < 8; t += STEP) paved.step(STEP, { moveX: 0, moveY: 1, yaw: 0, hurry: true, jump: false, jumpHeld: false });
    expect(paved.speed / bare.go(8).speed).toBeCloseTo(GALLOP.road, 2);
  });
  it('ışık atılması yalnız beşinci basamakta, beklemesi dolunca olur; dörtnalın üstüne çıkar, sonra döner', () => {
    const young = ride({}, 4); young.go(6); expect(young.g.dart()).toBe(false);
    const { g, go } = ride({}, 5); go(7); expect(g.dart()).toBe(true);
    expect(go(BOLT.seconds).speed).toBeGreaterThan(TIERS.gallop[4] * 1.15); expect(g.dart()).toBe(false);
    expect(go(4).speed).toBeLessThan(TIERS.gallop[4] * 1.05); go(BOLT.wait); expect(g.dart()).toBe(true);
  });
  it('duvara, kayaya ve köşeye tam ortadan dayanınca takılmaz: yanından geçer, burnu içine girmez', () => {
    const box = (x: number, z: number, halfX: number, halfZ: number, yaw = 0): Solid => ({ x, z, bottom: -1, top: 6, halfX, halfZ, yaw });
    const cases: Record<string, Solid[]> = {
      duvar: [box(0, -60, 9, 0.4)], 'uzun duvar': [box(0, -60, 22, 0.4)], ev: [box(0, -60, 5, 4)], 'çapraz ev': [box(0, -60, 5, 4, 0.7)], kaya: [{ x: 0, z: -60, bottom: -1, top: 5, radius: 4 }], ağaç: [{ x: 0, z: -60, bottom: 0, top: 8, radius: 0.4 }],
      köşe: [box(0, -60, 7, 0.4), box(-7, -56, 0.4, 4)], 'dibinden kalkış': [box(0, -2.2, 6, 0.5)], 'alçak çitin dibi': [{ ...box(0, -2.1, 6, 0.3), top: 1.2 }],
    };
    for (const [name, solids] of Object.entries(cases)) for (const stage of [1, 3, 5] as const) for (const yaw of [0, 0.12]) {
      const field = new Solids(); for (const s of solids) field.add(s);
      const g = new Gallop({ ...world({}), pushOut: (p, v) => field.pushOut(p, v, 0.62, 1.7), sweep: (from, dir, max, radius) => field.raycast(from, dir, max, radius) }, { leap: () => undefined, land: () => undefined, glide: () => undefined });
      g.stage = stage; g.place(0, 0, 0, yaw); let still = 0, worst = 0, deep = 0; const nose = new Vector3(), push = new Vector3(), none = new Vector3();
      for (let t = 0; t < 14 && g.pos.z > -75; t += STEP) {
        g.step(STEP, { moveX: 0, moveY: 1, yaw, hurry: true, jump: false, jumpHeld: false });
        still = Math.hypot(g.pos.x - g.prev.pos.x, g.pos.z - g.prev.pos.z) / STEP < 1 && t > 0.6 ? still + STEP : 0; worst = Math.max(worst, still);
        if (g.airborne) continue; nose.set(g.pos.x - Math.sin(g.yaw) * 1.3, 0, g.pos.z - Math.cos(g.yaw) * 1.3); push.copy(nose); field.pushOut(push, none.set(0, 0, 0), 0.05, 1.7); deep = Math.max(deep, push.distanceTo(nose));
      }
      expect(worst, `${name} ${stage} ${yaw}: durduğu süre`).toBeLessThan(0.9); expect(g.pos.z, `${name} ${stage} ${yaw}: geçti`).toBeLessThan(name.includes('dib') ? -20 : -70); expect(deep, `${name} ${stage} ${yaw}: burun`).toBeLessThan(0.2);
    }
  });
  it('45 dereceden dik yamaca hiçbir basamakta tırmanmaz, kayıp dibine iner; altındaki yokuşu çıkar', () => {
    const hill = (degrees: number): { land: Land; slopeAt: Track['slopeAt'] } => {
      const rise = Math.tan((degrees * Math.PI) / 180), foot = -70, flat = Math.hypot(rise, 1);
      return { land: { floor: (_x, z) => Math.max(0, foot - z) * rise }, slopeAt: (_x, z, _y, out) => (z < foot ? out.set(0, 1 / flat, rise / flat) : out.set(0, 1, 0)) };
    };
    const run = (degrees: number, stage: SteedStage) => {
      const { land, slopeAt } = hill(degrees), g = new Gallop({ ...world(land), slopeAt }, { leap: () => undefined, land: () => undefined, glide: () => undefined }); g.stage = stage; g.place(0, 0, 0, 0);
      let high = 0, t = 0; const reins: Reins = { moveX: 0, moveY: 1, yaw: 0, hurry: true, jump: false, jumpHeld: false };
      for (; t < 16; t += STEP) { g.step(STEP, { ...reins, jump: Math.floor(t * 2) % 3 === 0 && Math.floor((t - STEP) * 2) % 3 !== 0 }); if (t > 12) high = Math.max(high, g.pos.y); }
      for (t = 0; t < 4; t += STEP) g.step(STEP, { ...reins, moveY: 0 });
      return { high, end: g.pos.y };
    };
    for (const stage of [1, 3, 5] as const) for (const degrees of [50, 60]) { const { high, end } = run(degrees, stage); expect(high, `${degrees}° ${stage}`).toBeLessThan(9); expect(end, `${degrees}° ${stage} indi`).toBeLessThan(0.6); }
    for (const stage of [3, 5] as const) expect(run(36, stage).high).toBeGreaterThan(20);
  });
  it('konumu sayı kalır', () => { const { g, go } = ride({ floor: (x, z) => Math.sin(x) + Math.cos(z) }); go(20, { moveX: 0.3 }); expect(new Vector3().copy(g.pos).toArray().every(Number.isFinite)).toBe(true); });
});

it('kalkışta toynak gövdenin aldığı yola uyar, dönüşte yan kaymayı saymaz', () => {
  const { go } = ride();
  const g = go(0.4);
  expect(g.speed - g.strideSpeed).toBeGreaterThan(0.5);
  expect(g.strideSpeed).toBeCloseTo((g.prev.pos.z - g.pos.z) / STEP);
  go(0.4, { moveX: 1 });
  const forward = -(g.vel.x * Math.sin(g.yaw) + g.vel.z * Math.cos(g.yaw));
  expect(g.strideSpeed).toBeCloseTo(forward);
});
