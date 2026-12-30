import { describe, expect, it, vi } from 'vitest';
import { Crew } from './crew.testkit';
import { STEP } from './wire.testkit';

const SKIPPED = 0.3;
vi.setConfig({ testTimeout: 180_000 });
describe('gerçek oyunlar bir arada', () => {
  it('üç robot geyiği birlikte yatıştırır: aynı evre, aynı koruyucu, kaldırılan düşen, ortak tepkime', async () => {
    const c = await Crew.gather(3, 'frost-stag'), [home, away, third] = c.tables.map((t) => t.bout) as [Crew['tables'][0]['bout'], Crew['tables'][0]['bout'], Crew['tables'][0]['bout']]; let met = 0, rose = 0;
    away.hooks = { react: () => { met++; }, rose: () => { rose++; } };
    expect(home.lair.home.distanceTo(away.lair.home)).toBe(0); c.ready(); c.run(5.5, () => away.fighting); expect(c.tables.map((t) => t.bout.client.phase)).toEqual(['fight', 'fight', 'fight']);
    c.run(3); third.player.immune = 0; third.player.hp = 1; third.player.hit({ amount: 50, element: null, weapon: null, stagger: 0, source: 'enemy', point: third.player.position.clone(), dir: third.player.position.clone().set(0, 0, 1) }); c.run(0.5);
    expect(home.client.stands[2]?.s).toBe('down'); expect(away.mates.at(2).puppet.alive).toBe(false); c.run(15, () => rose > 0 && third.player.alive); expect(rose).toBeGreaterThan(0); expect(third.player.hp).toBeGreaterThan(20);
    // Uzun dövüş aynı şeyi tekrarlar: canın bir kısmı baştan gider.
    const { model } = home.lair.pack!, gone = (model.hp / model.maxHp) * SKIPPED; model.hp *= 1 - SKIPPED; const off: number[] = [], past: [number, number][] = [];
    c.run(240, () => { const a = home.lair.pack!.model.position, b = away.lair.pack!.model.position; past.push([a.x, a.z]); const [x, z] = past[Math.max(0, past.length - 1 - Math.round(away.mirror.behind / STEP))]!; off.push(Math.hypot(x - b.x, z - b.z)); return home.client.phase !== 'fight'; }); c.run(1);
    expect(home.client.phase).toBe('won'); expect(away.client.phase).toBe('won'); expect(away.lair.pack!.model.clip).toBe('calm'); off.sort((a, b) => a - b);
    const { seconds, rows } = away.client.result!; console.log(seconds.toFixed(0), 'sn', rows.map((r) => `${r.name} ${(r.dealt * 100).toFixed(0)}% kaldırma ${r.lifts} tepkime ${r.reacts}`).join(' | '), 'yer farkı', off[Math.floor(off.length / 2)]!.toFixed(2), off[Math.floor(off.length * 0.95)]!.toFixed(2));
    expect(rows.every((r) => r.dealt > 0.08)).toBe(true); expect(rows.reduce((t, r) => t + r.dealt, 0)).toBeCloseTo(1 - gone, 1); expect(met).toBeGreaterThan(0); expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(3);
    // Yeniden: aynı yerde, tam canla.
    c.ready(); for (const { client } of [home, away, third]) client.again(); c.run(7, () => away.fighting); expect(away.fighting).toBe(true); expect(away.lair.pack!.foe.hp / away.lair.pack!.foe.maxHp).toBeGreaterThan(0.98); c.dispose();
  });
});
