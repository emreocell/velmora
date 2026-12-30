/** Rüzgâr Dişleri'nin çan sırası: yanlış ses ceza değildir, yankı doğruyu fısıldar, üçü çalınca akım yükseltir, takılana ipucu gelir. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_FRAME } from '../core/loop';
import type { StoryState } from '../story/types';
import { STUCK } from './nudge';
import { memory, open, skipTo } from './testing';

type Setup = Awaited<ReturnType<typeof open>>;
const at = async (step: string): Promise<Setup> => { const s = await open(memory().save()); skipTo(s, step); return s; };
const run = (s: Setup, seconds: number, each?: () => void): void => { for (let t = 0; t < seconds; t += MAX_FRAME) { s.flow.journey.talks.length = 0; each?.(); s.game.advance(MAX_FRAME); } };
const stand = (s: Setup): void => { const { x, z } = s.flow.bells.top; s.player.spawn(x, z, 0); };
const step = (s: Setup): number => s.flow.journey.state.step.wind ?? 0;

describe('çan sırası', () => {
  it('sırayla çalınca akım açılır; yanlış çan ilerlemeyi silmez, doğrusu yankılanır', async () => {
    const s = await at('wind.4'), { bells } = s.flow, sounds: { at: Vector3; rate: number }[] = [], air = new Vector3();
    stand(s); run(s, 0.1);
    const { audio } = s.game.ctx, play = audio.play.bind(audio);
    audio.play = (id, o) => { if (id === 'bell_warden_hurt') sounds.push({ at: (o!.at as Vector3).clone(), rate: o!.rate! }); return play(id, o); };
    expect(bells.spots).toHaveLength(3);
    for (const b of bells.spots) expect(Math.hypot(b.position.x - bells.top.x, b.position.z - bells.top.z)).toBeLessThan(27);
    const first = bells.next, wrong = bells.spots.find((b) => b !== first)!;
    bells.ring(wrong); expect(bells.done).toBe(0);
    run(s, 2); expect(sounds.at(-1)!.at.equals(first.position)).toBe(true);
    bells.ring(first); expect(bells.done).toBe(1);
    run(s, 0.1); bells.ring(bells.spots.find((b) => b !== bells.next)!); expect(bells.done).toBe(1);
    s.game.nature.air(bells.top.x, bells.top.y, bells.top.z, air); expect(air.y).toBeLessThan(1);
    run(s, 2);
    bells.ring(bells.next); run(s, 0.1); bells.ring(bells.next); run(s, 0.1);
    expect(step(s)).toBe(5);
    s.game.nature.air(bells.top.x, bells.top.y - 5, bells.top.z, air); expect(air.y).toBeGreaterThan(3);
  }, 60_000);

  it('yankı sırayı pesten tize söyler', async () => {
    const s = await at('wind.4'), rates: number[] = [];
    stand(s);
    s.game.ctx.audio.play = (id, o) => { if (id === 'bell_warden_hurt') rates.push(o!.rate!); };
    run(s, 6);
    expect(rates).toHaveLength(3);
    expect([...rates].sort((a, b) => a - b)).toEqual(rates);
  }, 60_000);

  it('büyü de çalar; halkadan geçince turnaya sıra gelir', async () => {
    const s = await at('wind.4'), { bells } = s.flow;
    stand(s); run(s, 0.1);
    for (let i = 0; i < 3; i++) { s.game.ctx.events.emit('spell:impact', { id: 'test-fire', point: bells.next.position.clone() } as never); run(s, 0.1); }
    expect(step(s)).toBe(5);
    expect(s.flow.whereIs(s.flow.journey.waiting('flag', 'windteeth.risen')!)!.y).toBeGreaterThan(s.player.position.y + 12);
    s.player.spawn(bells.top.x, bells.top.z, 0, bells.top.y + 1); run(s, 0.1);
    expect(step(s)).toBe(6);
  }, 60_000);

  it('takılana 25 saniye sonra ipucu gelir, yıldız sıradaki çanı gösterir; çalınca susar', async () => {
    const s = await at('wind.4'), { bells, view } = s.flow, need = s.flow.journey.waiting('flag', 'windteeth.chimed')!;
    stand(s); run(s, STUCK - 2);
    expect(view.hint).toBeNull(); expect(s.flow.whereIs(need)).not.toBe(bells.next.position);
    run(s, 3);
    expect(view.hint?.tr).toContain('çan'); expect(s.flow.whereIs(need)).toBe(bells.next.position);
    bells.ring(bells.next); run(s, 0.1);
    expect(view.hint).toBeNull();
  }, 60_000);
});

describe('araya giren adımlardan önceki kayıt', () => {
  /** Yeni adımları bilmeyen sürümün yazdığı kayıt: eski adım sayısı, bayraklar yok. */
  const resumed = async (wind: number, more: StoryState['flags'] = []): Promise<Setup> => {
    const disk = memory(), s = await open(disk.save()); skipTo(s, 'wind.4'); s.flow.store();
    const save = disk.save(), told = save.read<{ story: StoryState }>('hikaye')!;
    save.write('hikaye', { ...told, story: { ...told.story, step: { ...told.story.step, wind }, flags: [...told.story.flags, ...more] } }); save.flush();
    return open(disk.save());
  };
  it('turnayı arayan çanlardan sürdürür', async () => {
    const s = await resumed(4);
    expect(s.flow.journey.waiting('flag', 'windteeth.chimed')).toBeDefined();
  }, 60_000);
  it('turnayı yatıştırmış olan yeniden çan çalmaz, ödülü kalır, ikinci açılışta kaymaz', async () => {
    const s = await resumed(5, ['line.wind']), { journey } = s.flow;
    expect(journey.done('wind')).toBe(true); expect(journey.needs.some((n) => n.quest.id === 'wind')).toBe(false);
    const again = structuredClone(journey.state); journey.restore(again); expect(journey.state).toEqual(again);
  }, 60_000);
});
