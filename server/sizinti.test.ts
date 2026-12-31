import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { KINDS } from '../src/birlikte/protocol';
import { USUAL_PLAN } from '../src/takim/protocol';
import { Crowd } from '../src/takim/testkit';
import { openDens } from './dunya';

const gauge = (): (() => number) => { setFlagsFromString('--expose-gc'); const gc = runInNewContext('gc') as () => void; return () => { gc(); return process.memoryUsage().heapUsed / 1048576; }; };

describe('uzun dövüşte bellek', () => {
  it('açılıp kapanan koruyucu odaları iz bırakmaz; paylaşılan modeller sonrakine sağlam kalır', async () => {
    const heap = gauge(), den = await openDens(), pose = { v: [0, 0, 0], r: [0, 0, 0], mode: 0, f: 0, act: '', an: 0, load: '', lt: 0, hp: 1, w: 0 } as const;
    const live = async (i: number): Promise<number> => {
      const d = den(i); let now = 1, acts = 0; d.summon(KINDS[i % KINDS.length]!); d.field(0, true, true); d.rally(1); for (let k = 0; k < 400 && !d.ready; k++) await new Promise((r) => { setTimeout(r, 2); }); expect(d.ready).toBe(true); const [x, y, z] = d.state().p;
      for (let k = 0; k < 900; k++) { now += 1 / 60; if (k % 2 === 0) d.hear(0, { ...structuredClone(pose), t: now, p: [x + 6, y, z + 6] } as never, now); d.step(now, k < 300 ? 'count' : 'fight'); acts += d.deeds().length; } expect(d.broken).toBe(false); d.dispose(); return acts;
    };
    for (let i = 0; i < 10; i++) await live(i); const early = heap(); let acts = 0; for (let i = 0; i < 25; i++) acts += await live(i); expect(acts).toBeGreaterThan(25); expect(heap() - early).toBeLessThan(5);
  }, 120_000);
  it('oda büyümez: dört dakikada geçmişler ve hesaplar sınırda kalır', () => {
    const heap = gauge();
    const c = new Crowd(21, { ...USUAL_PLAN, people: 6, kind: 'muhur' }); c.fight(1); c.run(40); const early = heap(); c.run(150); expect(c.clients[0]!.view.phase === 'fight' || c.clients[0]!.view.phase === 'done').toBe(true); expect(heap() - early).toBeLessThan(6);
  }, 60_000);
});
