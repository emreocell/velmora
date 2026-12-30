import { describe, expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import { memory, open } from '../game/testing';
import { CLOUD_LEVEL, MESAS, carried } from '../world/layout';
import { CURRENTS, REGIONS } from '../world/layout/plan';
import { clamp, wrap } from './maths';
import { FLY } from './tuning';

type Stage = Awaited<ReturnType<typeof stand>>;
/** Hikâyesiz oyun: yalnız beden, soluk ve gerçek harita. */
const stand = async (x: number, z: number, yaw = 0, y?: number) => {
  const s = await open(memory().save()), { motion } = s.player;
  s.flow.idle = false; motion.canFly = true;
  s.player.spawn(x, z, yaw, y);
  const run = (seconds: number, stop: () => boolean = () => false): number => { let t = 0; for (; t < seconds && !stop(); t += MAX_FRAME) { s.flow.journey.talks.length = 0; s.game.advance(MAX_FRAME); } return t; };
  return { ...s, run, motion };
};

const AHEAD = 320, REACHED = 60, PATIENCE = 240;
interface Trip { from: string; to: string; metres: number; seconds: number; least: number; landings: number; climb: number }
/** Ustanın bindiği akımlar: yüksek bölgelere kubbenin rüzgârıyla çıkılır. */
const LIFTS: Record<string, string[]> = { 'observatory windteeth': ['dome-lift', 'sky-west'], 'observatory ashcrown': ['dome-lift'] };
/** Bir bölgeden ötekine uçar. `skilled`: hız patlamasıyla yatık yükselir, dalar, çekişin hızıyla yeniden yükselir; değilse Shift'e basılı tutar. */
const travel = (s: Stage, from: string, to: string, skilled: boolean): Trip => {
  const { motion: m, game, player, flow } = s, at = REGIONS.find((r) => r.id === from)!, end = REGIONS.find((r) => r.id === to)!, set = (a: Parameters<typeof game.input.set>[1], on: boolean): void => game.input.set('script', a, on);
  // Her yol ilk basamakta sınanır; önceki uçuşlar soluğu uzatmasın.
  flow.strides.clear();
  player.spawn(at.x, at.z, Math.atan2(at.x - end.x, at.z - end.z));
  let least = 1, landings = 0, diving = false, was = false, seconds = 0, top = -Infinity, low = Infinity;
  const via = skilled ? (LIFTS[`${from} ${to}`] ?? []).flatMap((id) => CURRENTS.find((c) => c.id === id)!.path) : [];
  let leg = 0;
  for (; seconds < PATIENCE && Math.hypot(m.pos.x - end.x, m.pos.z - end.z) > REACHED; seconds += MAX_FRAME) {
    const { x, y, z } = m.pos, riding = m.mode === 'ride';
    while (leg < via.length && Math.hypot(via[leg]![0] - x, via[leg]![2] - z) < 16) leg++;
    const lift = via[leg], gx = lift?.[0] ?? end.x, gz = lift?.[2] ?? end.z, yaw = Math.atan2(x - gx, z - gz), far = Math.hypot(x - gx, z - gz);
    if (was && !riding) landings++;
    was = riding; least = Math.min(least, m.breath);
    // Usta uzağı görür: sırtı, oraya varana dek yeten en yatık açıyla aşar.
    let slope = -Infinity, near = -Infinity;
    for (let d = 0; d <= Math.min(far, skilled ? AHEAD : 150); d += 12) { const h = flow.terrainAt(x - Math.sin(yaw) * d, z - Math.cos(yaw) * d); slope = Math.max(slope, (h + 9 - y) / Math.max(24, d)); if (d < 150) near = Math.max(near, h); }
    if (lift) slope = Math.max(slope, (lift[1] - y) / Math.max(12, far));
    const spare = y - near, needy = slope > 0;
    top = Math.max(top, y); low = Math.min(low, y);
    if (needy || spare < 12) diving = false; else if (spare > 34) diving = true;
    const pitch = skilled ? (needy ? Math.min(0.6, Math.atan(slope) / FLY.lookGain + 0.1) : diving ? -0.62 : m.speed > FLY.cruise + 5 ? 0.42 : 0.12) : clamp((14 - spare) / 30, -0.3, 0.6);
    player.rig.yaw += wrap(yaw - player.rig.yaw) * 0.12; player.rig.pitch = FLY.lookNeutral + pitch;
    set('forward', riding);
    set('dash', riding && (skilled ? needy && m.draft < 0.1 && m.burstWait === 0 : true));
    set('jump', !riding && (m.grounded ? m.breath > 0.9 : m.vel.y < 4) && Math.floor(seconds / 0.12) % 2 === 0);
    s.run(MAX_FRAME / 2);
  }
  game.input.releaseAll('script');
  return { from, to, metres: Math.round(Math.hypot(at.x - end.x, at.z - end.z)), seconds: Math.round(seconds), least: Math.round(least * 100), landings, climb: Math.round(top - low) };
};

describe('bölgeler arası yol', () => {
  it('iyi kullanan inmeden gider; düşünmeden basan soluklanmak için konar', async () => {
    const s = await stand(0, 0), hub = REGIONS.find((r) => Math.hypot(r.x, r.z) < 200)!.id;
    const legs = [...REGIONS.filter((r) => r.id !== hub).map((r) => [hub, r.id]), ['goldenfield', 'mirrorcove'], ['mirrorcove', 'froststrait'], ['goldenfield', 'windteeth'], ['windteeth', 'rootlibrary']] as [string, string][];
    const good = legs.map(([a, b]) => travel(s, a, b, true)), rash = legs.map(([a, b]) => travel(s, a, b, false));
    for (const t of good) expect(t, `${t.from} → ${t.to}`).toMatchObject({ landings: 0 });
    for (const t of rash) expect(t.landings, `${t.from} → ${t.to}`).toBeLessThanOrEqual(2);
    expect(rash.filter((t) => t.landings > 0).length).toBeGreaterThanOrEqual(4);
  }, 120_000);
});

describe('tükenince güvenli iniş', () => {
  const tire = (s: Stage): void => { s.motion.mode = 'air'; s.motion.mount(); s.motion.lungs.value = 0.001; s.game.input.set('script', 'forward', true); s.run(0.3); expect(s.motion.winded).toBe(true); };
  it('bulut denizinin üstünde: rüzgâr son bastığı yere taşır, can yanmaz', async () => {
    const mesa = MESAS.find((m) => m.id === 'mesa-bells')!, s = await stand(mesa.x, mesa.z);
    s.run(1);
    const home = s.motion.pos.clone(), hp = s.player.hp;
    s.motion.pos.set(mesa.x + mesa.r + 14, CLOUD_LEVEL + 6, mesa.z + mesa.r + 14);
    tire(s); s.game.input.releaseAll('script');
    s.run(12, () => s.motion.carried);
    expect(s.motion.carried).toBe(true);
    s.run(5, () => s.motion.grounded);
    expect(s.motion.pos.distanceTo(home)).toBeLessThan(3);
    expect(s.player.hp).toBe(hp);
  }, 60_000);
  it('açık denizde suya süzülür, yüzer ve yeniden kalkar', async () => {
    const bay = carried('mirrorcove', { x: 900, z: 740 }), s = await stand(bay.x, bay.z, 0, 25), hp = s.player.hp;
    tire(s); s.game.input.releaseAll('script');
    s.run(12, () => s.motion.grounded);
    expect(s.motion.grounded).toBe(true);
    s.run(1);
    expect(s.player.hp).toBe(hp);
    s.motion.mode = 'air'; s.motion.mount();
    expect(s.motion.mode).toBe('ride');
  }, 60_000);
});
