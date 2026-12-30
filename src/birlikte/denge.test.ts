import { Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Combatant, Damage, Rng } from '../contracts';
import { createRng } from '../core/rng';
import { DT } from '../creatures/koruyucu/testkit';
import { PARTY } from './balance';
import { ELEMENTS, World } from './lair.testkit';
import { Keeper } from './keeper';
import { Mirror } from './mirror';
import { KINDS, type Kind } from './protocol';

vi.setConfig({ testTimeout: 120_000 });
/** Ortalama oyuncu: vuruş arası sn, vuruş, kaçınma şansı, yediğinde sersemlik sn, saniyede dolan can, sevdiği uzaklık m, yürüyüş m/s. */
const PLAYER = { every: 0.5, blow: 52, dodge: 0.75, daze: 0.9, mend: 3, far: 11, pace: 6 };
interface Bot { world: World; at: Vector3; hp: number; daze: number; next: number; down: number; lifted: number; turn: number; rng: Rng }

/** Her oyuncunun kendi ekranı var: vuruşu kendi dünyası karar verir, can ev sahibindedir. */
async function battle(kind: Kind, n: number, seed: number): Promise<{ seconds: number; won: boolean; falls: number; looks: number[]; beats: number }> {
  const rng = createRng(seed), bots: Bot[] = []; let now = 0, falls = 0, beats = 0; const looks = new Array<number>(n).fill(0), blows: { i: number; d: Damage }[] = [];
  for (let i = 0; i < n; i++) { const world = new World(n, i); await world.raise(kind); bots.push({ world, at: new Vector3(Math.sin(i * 1.6) * 11, 0, -Math.cos(i * 1.6) * 11), hp: 100, daze: 0, next: 0.1 * i, down: 0, lifted: 0, turn: i % 2 ? 1 : -1, rng: rng.fork(`oyuncu${i}`) }); }
  const send = (i: number) => (d: Damage): void => { blows.push({ i, d }); }, home = bots[0]!.world, crowd = (b: Bot): Combatant[] => b.world.fighters, keeper = new Keeper(crowd(bots[0]!), rng.fork('hedef'), () => now, send(0)), mirrors = bots.slice(1).map((b, k) => new Mirror(crowd(b), send(k + 1)));
  keeper.summon(kind); keeper.own(home.pack); keeper.rally(n); mirrors.forEach((m, k) => m.own(bots[k + 1]!.world.pack)); for (const b of bots) b.world.pack.foe.arrive(); for (let f = 0; f < 300; f++) for (const b of bots) b.world.pack.foe.step(DT, 0, false); home.pack.model.started = false;
  let guardAt = -1, up = n; const begin = 0;
  while (now < 480) {
    now += DT; const { model } = home.pack;
    for (const [i, b] of bots.entries()) {
      const me = b.world.fighters[i]!, mates = bots.filter((o) => o !== b);
      for (const d of me.took.splice(0)) if (b.down === 0 && b.rng.next() > PLAYER.dodge) { b.hp -= d.amount; b.daze = PLAYER.daze; if (b.hp <= 0) { b.down = PARTY.down; b.lifted = 0; falls++; } }
      if (b.down > 0) { const near = mates.find((o) => o.down === 0 && o.at.distanceTo(b.at) < PARTY.reach); if (near) { b.lifted += DT / PARTY.lift; near.next = Math.max(near.next, now + 0.2); } else { b.lifted = 0; b.down -= DT; } if (b.lifted >= 1) { b.down = 0; b.hp = 100 * PARTY.risen; } else if (b.down <= 0) b.down = -1; continue; }
      if (b.down < 0) continue; b.hp = Math.min(100, b.hp + PLAYER.mend * DT); b.daze -= DT;
      const fallen = mates.find((o) => o.down > 0 && !mates.some((q) => q !== o && q.down === 0 && q.at.distanceTo(o.at) < b.at.distanceTo(o.at))), dx = b.at.x - model.position.x, dz = b.at.z - model.position.z, far = Math.hypot(dx, dz) || 1, step = PLAYER.pace * DT;
      if (fallen) { const to = fallen.at.clone().sub(b.at); if (to.length() > 1.5) b.at.addScaledVector(to.normalize(), step); }
      else { const out = Math.max(-1, Math.min(1, PLAYER.far - far)); b.at.x += (dx / far) * out * step - (dz / far) * b.turn * step * 0.6; b.at.z += (dz / far) * out * step + (dx / far) * b.turn * step * 0.6; if (b.rng.next() < 0.004) b.turn *= -1; }
      if (b.daze > 0 || now < b.next || fallen && fallen.at.distanceTo(b.at) < PARTY.reach) continue; b.next = now + PLAYER.every;
      const { foe } = b.world.pack, spots = foe.weakPoints, n0 = Math.round(now / PLAYER.every) + i; if (foe.alive) foe.hit({ source: 'player', amount: PLAYER.blow, element: ELEMENTS[n0 % ELEMENTS.length]!, weapon: 'staff', stagger: 0.2, point: (n0 % 3 ? b.world.pack.model.core : spots[n0 % Math.max(1, spots.length)] ?? foe.position).clone(), dir: new Vector3(0, 0, 1) });
    }
    for (const { world } of bots) world.fighters.forEach((f, k) => { f.position.copy(bots[k]!.at); f.alive = bots[k]!.down === 0; });
    const standing = bots.filter((b) => b.down === 0).length; if (standing !== up) { up = standing; keeper.rally(Math.max(1, up)); } if (!up) return { seconds: now - begin, won: false, falls, looks, beats };
    for (const { i, d } of blows.splice(0)) keeper.take(i as 0, { a: d.amount, e: d.element, w: d.weapon, s: d.stagger, p: [d.point.x, d.point.y, d.point.z], d: [0, 0, 1] });
    home.pack.foe.step(DT, now, true); keeper.watch(DT); if (keeper.beaten) return { seconds: now - begin, won: true, falls, looks, beats };
    for (const d of keeper.deeds()) { if (d.k === 'act' && model.moves.some((m) => m.name === d.clip)) { beats++; looks[d.who]!++; } for (const m of mirrors) if (d.k === 'act') m.act(d); else m.erupt(d); }
    if (now - guardAt > 1 / 15) { guardAt = now; const g = keeper.state(); for (const m of mirrors) m.hear(g, now); }
    mirrors.forEach((m, k) => { m.step(DT, now); bots[k + 1]!.world.pack.foe.step(DT, now, true); });
  }
  return { seconds: now, won: false, falls, looks, beats };
}

describe.each(KINDS)('kişiyle büyüyen dövüş: %s', (kind) => {
  it('iki, üç ve dört kişide süre tek kişininkinin 0,9-1,3 katı; herkes payına düşen bakışın en az yarısını alır', async () => {
    const SEEDS = [5, 6], all: { seconds: number; ratio: number; falls: number; looks: number[]; beats: number }[] = [];
    for (const n of [1, 2, 3, 4]) {
      const runs: Awaited<ReturnType<typeof battle>>[] = []; for (const seed of SEEDS) runs.push(await battle(kind, n, seed)); for (const r of runs) expect(r.won, `${n} kişi`).toBe(true);
      const seconds = runs.reduce((t, r) => t + r.seconds, 0) / runs.length, looks = Array.from({ length: n }, (_, i) => runs.reduce((t, r) => t + r.looks[i]!, 0));
      all.push({ seconds, ratio: seconds / (all[0]?.seconds ?? seconds), falls: runs.reduce((t, r) => t + r.falls, 0), looks, beats: runs.reduce((t, r) => t + r.beats, 0) / runs.length });
    }
    console.log(kind, all.map((r) => `${r.seconds.toFixed(0)}sn ×${r.ratio.toFixed(2)} düşen${r.falls} hamle/sn ${(r.beats / r.seconds).toFixed(2)} [${r.looks}]`).join(' | '));
    for (const r of all.slice(1)) { expect(r.ratio).toBeGreaterThan(0.9); expect(r.ratio).toBeLessThan(1.3); const fair = r.looks.reduce((a, b) => a + b, 0) / r.looks.length; expect(Math.min(...r.looks) / fair).toBeGreaterThan(0.5); }
  });
});
