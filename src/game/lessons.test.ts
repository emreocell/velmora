import { expect, it } from 'vitest';
import { HOLD_RANK, STEPS } from '../combat/mastery';
import { STEP } from '../core/loop';
import { LESSON_TEXT } from '../ui/metin';
import { LESSONS } from './lessons';
import { memory, open } from './testing';

it('dersler sırası gelince bir kez çıkar, yapılınca susar ve kayıttan sonra dönmez', async () => {
  const disk = memory(), s = await open(disk.save()), seen: string[] = [];
  let last: string | null = null;
  s.until(() => {
    const { lesson = null } = s.flow.view;
    if (lesson && lesson !== last) seen.push(lesson);
    last = lesson;
    return s.flow.journey.done('spark');
  });
  expect(seen[0]).toBe('move');
  expect(seen).toEqual(expect.arrayContaining(['move', 'take', 'fly', 'cast']));
  // Araya giren konuşmadan sonra yapılmamış ders geri gelebilir; yapılmış olan gelmez.
  const { known } = s.flow.lessons;
  for (const l of ['move', 'talk', 'take', 'fly', 'cast'] as const) expect(known, l).toContain(l);
  s.flow.store();
  const next = await open(disk.save());
  expect(next.flow.lessons.known).toEqual(known);
  for (let t = 0; t < 4; t += STEP) next.game.advance(STEP);
  if (next.flow.view.lesson) expect(known).not.toContain(next.flow.view.lesson);
}, 60_000);

it('yeni oyun dersleri baştan verir, ilk ders yürümektir', async () => {
  const { flow, game } = await open(memory().save());
  flow.lessons.restore(LESSONS);
  flow.begin(true);
  for (let t = 0; t < 1; t += STEP) game.advance(STEP);
  expect([flow.lessons.known, flow.view.lesson]).toEqual([[], 'move']);
});

it('basılı tutma dersi ilk bas-bırak büyüden sonra çıkar, güçlü büyü atılınca susar', async () => {
  const { flow, game } = await open(memory().save()), { events } = game.ctx, cast = {} as never, wait = (seconds: number): void => { for (let t = 0; t < seconds; t += STEP) { if (flow.view.talk) flow.talkDone(flow.view.talk); game.advance(STEP); } };
  flow.begin(true); flow.craft.mastery.points.fire = STEPS[HOLD_RANK[1] - 1]!; flow.lessons.restore(LESSONS.filter((l) => l !== 'cast' && l !== 'hold')); wait(1); expect(flow.view.lesson).toBeNull();
  events.emit('spell:cast', { id: 'sword-fire', cast }); wait(1); expect(flow.view.lesson).toBe('hold');
  events.emit('spell:cast', { id: 'sword-fire-1', cast }); wait(0.5); expect(flow.view.lesson).toBeNull(); expect(flow.lessons.known).toContain('hold');
});

it('her dersin yazısında tuş yeri vardır, dokunmatikte tuş yoktur', () => {
  for (const l of LESSONS) for (const lang of ['tr', 'en'] as const) {
    const [keys, touch] = LESSON_TEXT[l];
    expect(keys[lang], l).toMatch(/\{\{key:[a-z ]+\}\}/);
    expect(touch[lang], l).not.toMatch(/[(){}]/);
  }
});
