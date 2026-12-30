import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Damage } from '../contracts';
import { createRng } from '../core/rng';
import { DT } from '../creatures/koruyucu/testkit';
import { ELEMENTS, Pipe, World } from './lair.testkit';
import { Keeper } from './keeper';
import { Mirror } from './mirror';
import { GUARD_EVERY } from './balance';
import { KINDS, type Act, type Erupt, type Guard } from './protocol';

vi.setConfig({ testTimeout: 60_000 });
type Word = { k: 'guard'; g: Guard } | { k: 'act'; a: Act } | { k: 'erupt'; e: Erupt };
/** Kahramanın gezindiği yol: ikisi de aynı kuraldan yürür. */
const walk = (i: number, t: number, out: Vector3): Vector3 => { const a = t * 0.33 + i * 2.2, r = 11 + 6 * Math.sin(t * 0.23 + i * 1.7); return out.set(Math.sin(a) * r, (t + i * 9) % 27 > 21 ? 7 : Math.max(0, Math.sin(t * 2.4 + i)) * 1.5, -Math.cos(a) * r); };

describe.each(KINDS)('iki kopya: %s', (kind) => {
  it('aynı hamleler aynı sırayla, hazırlığı kısalmadan; yeri, canı ve parçaları tutar', async () => {
    const LAG_OF_SIGHT = 0.18, home = new World(2, 0), away = new World(2, 1), line = new Pipe<Word>(), back = new Pipe<Damage>(createRng(4)); await home.raise(kind); await away.raise(kind);
    let now = 0; const keeper = new Keeper(home.fighters, createRng(21), () => now, (d) => blows.push(d)), mirror = new Mirror(away.fighters, (d) => back.send({ ...d, point: d.point.clone(), dir: d.dir.clone() }, now)), blows: Damage[] = [];
    keeper.summon(kind); keeper.own(home.pack); keeper.rally(2); mirror.own(away.pack);
    const sides = [{ w: home, begun: [] as [string, number][] }, { w: away, begun: [] as [string, number][] }]; for (const { w, begun } of sides) { const m = w.pack.model, play = m.play.bind(m); m.play = (name) => { play(name); begun.push([m.clip, now]); }; }
    for (const { w } of sides) w.pack.foe.arrive(); for (let i = 0; i < 60 * 5; i++) for (const { w } of sides) w.pack.foe.step(DT, 0, false);
    home.pack.model.started = false; for (const s of sides) { s.begun.length = 0; s.w.heard.length = 0; }
    const past: { t: number; p: Vector3; yaw: number }[] = [], off: number[] = [], spot = new Vector3(); let guardAt = -1, astray = 0, seen = 0;
    const strike = (w: World, i: number, n: number): void => { const { foe } = w.pack; if (!foe.alive) return; const spots = foe.weakPoints, at = spots[n % Math.max(1, spots.length)] ?? foe.position; foe.hit({ source: 'player', amount: 38 + 8 * i, element: ELEMENTS[(n + i) % ELEMENTS.length]!, weapon: 'staff', stagger: 0.2, point: at.clone(), dir: new Vector3(0, 0, 1) }); };
    for (let n = 0; n < 60 * 130 && !(keeper.beaten && mirror.behind && away.pack.model.clip === 'calm'); n++) {
      now += DT; home.time = away.time = now;
      walk(0, now, home.fighters[0]!.position); walk(1, now - LAG_OF_SIGHT, home.fighters[1]!.position); walk(1, now, away.fighters[1]!.position); walk(0, now - LAG_OF_SIGHT, away.fighters[0]!.position);
      if (n % 14 === 0) strike(home, 0, n / 14); if (n % 14 === 7) strike(away, 1, (n - 7) / 14);
      for (const d of blows.splice(0)) keeper.take(0, { a: d.amount, e: d.element, w: d.weapon, s: d.stagger, p: d.point.toArray(), d: d.dir.toArray() }); back.take(now, (d) => keeper.take(1, { a: d.amount, e: d.element, w: d.weapon, s: d.stagger, p: [d.point.x, d.point.y, d.point.z], d: [d.dir.x, d.dir.y, d.dir.z] }));
      home.pack.foe.step(DT, now, true); keeper.watch(DT);
      for (const d of keeper.deeds()) line.send(d.k === 'act' ? { k: 'act', a: d } : { k: 'erupt', e: d }, now); if (now - guardAt >= GUARD_EVERY) { guardAt = now; line.send({ k: 'guard', g: keeper.state() }, now); }
      line.take(now, (m) => { if (m.k === 'guard') mirror.hear(m.g, now); else if (m.k === 'act') mirror.act(m.a); else mirror.erupt(m.e); }); mirror.step(DT, now); away.pack.foe.step(DT, now, true);
      const { position, yaw } = home.pack.model; past.push({ t: now, p: position.clone(), yaw }); const then = past[Math.max(0, past.length - 1 - Math.round(mirror.behind / DT))]!; if (now > 2) { off.push(then.p.distanceTo(away.pack.model.position)); seen++; if (mirror.who !== keeper.heed.who) astray++; } spot.copy(then.p);
    }
    const names = sides.map((s) => s.begun.map(([c]) => c)), short = Math.min(...names.map((x) => x.length)); expect(names[1]!.length).toBeGreaterThan(names[0]!.length - 3); expect(names[1]!.slice(0, short)).toEqual(names[0]!.slice(0, short)); expect(new Set(names[0]).size).toBeGreaterThan(4);
    off.sort((a, b) => a - b); const mid = off[Math.floor(off.length / 2)]!, high = off[Math.floor(off.length * 0.98)]!; console.log(kind, `${now.toFixed(0)} sn`, names[0]!.length, 'hamle, yer farkı', mid.toFixed(2), high.toFixed(2), off.at(-1)!.toFixed(2), 'geriden', mirror.behind.toFixed(3), 'vuruş', home.fighters[0]!.took.length, away.fighters[1]!.took.length, 'bakış', (astray / seen).toFixed(2));
    expect(mid).toBeLessThan(0.35); expect(high).toBeLessThan(2.5);
    const leads = new Map(home.pack.model.moves.map((m) => [m.name, m.lead])); for (const { w, begun } of sides) for (const [clip, at] of begun) { const lead = leads.get(clip), hit = w.heard.find((h) => h.at >= at && h.name.endsWith('_attack')); if (lead && hit && hit.at - at < lead * 0.9) { const other = begun.find(([, b]) => b > at && b <= hit.at); expect(other, `${clip} ${hit.at - at} < ${lead}`).toBeDefined(); } }
    expect(away.pack.model.clip).toBe('calm'); expect(away.pack.model.phase).toBe(home.pack.model.phase); expect([...away.pack.model.parts].map((x) => x > 0)).toEqual([...home.pack.model.parts].map((x) => x > 0));
    expect(home.fighters[1]!.took).toEqual([]); expect(away.fighters[0]!.took).toEqual([]); expect(home.fighters[0]!.took.length).toBeGreaterThan(0); expect(away.fighters[1]!.took.length).toBeGreaterThan(0);
  });
});
