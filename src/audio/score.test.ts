import { expect, it } from 'vitest';
import type { Scene } from './engine';
import { type Deck, Score, type Track, wanted } from './music/score';

const scene = (o: Partial<Scene>): Scene => ({ region: 'goldenfield', mood: 'calm', hour: 12, wind: 0, rain: 0, speed: 0, turn: 0, room: null, ...o });
const T = (src: string): Track => ({ src, gain: 0, end: 20 });
const rig = () => {
  let now = 0; const log: string[] = [], decks: (Deck & { src: string; born: number; level: number })[] = [];
  const tracks = Object.fromEntries(['goldenfield', 'combat', 'flight', 'title', 'cliff_crane', 'finale'].map((k) => [k, T(k)]));
  const score = new Score(tracks, (t) => {
    const d = { src: t.src, born: now, level: 0, play() { log.push(t.src); }, fade(to: number) { d.level = to; }, get time() { return now - d.born; }, stop() { decks.splice(decks.indexOf(d), 1); } }; decks.push(d); return d;
  });
  const run = (s: Scene, seconds: number): boolean => { let ok = true; for (const end = now + seconds; now < end; now += 0.04) ok = score.update(s, now); return ok; };
  return { run, log, decks };
};

it('sahnenin parçasını seçer', () => {
  expect(wanted(scene({ title: true }))).toBe('title');
  expect(wanted(scene({ mood: 'guardian', foe: 'cliff_crane' }))).toBe('cliff_crane');
  expect(wanted(scene({ mood: 'flight' }))).toBe('flight');
  expect(wanted(scene({}))).toBe('goldenfield');
});
it('koruyucunun müziği hemen girer, eskisi söner', () => {
  const { run, log, decks } = rig();
  run(scene({}), 2); run(scene({ mood: 'guardian', foe: 'cliff_crane' }), 0.1);
  expect(log).toEqual(['goldenfield', 'cliff_crane']);
  expect(decks.map((d) => d.level)).toEqual([0, 1]);
  run(scene({ mood: 'guardian', foe: 'cliff_crane' }), 6); expect(decks).toHaveLength(1);
});
it('bir anlık uçuş müziği değiştirmez', () => {
  const { run, log } = rig();
  run(scene({}), 3); run(scene({ mood: 'flight' }), 0.6); run(scene({}), 3);
  expect(log).toEqual(['goldenfield']);
});
it('dövüş müziği dikişsiz döner, final bir kez çalar', () => {
  const { run, log } = rig();
  run(scene({ mood: 'combat' }), 40); expect(log.length).toBeGreaterThan(1);
  const last = rig(); last.run(scene({ mood: 'finale' }), 60); expect(last.log).toEqual(['finale']);
});
it('kaydı olmayan bölgeyi besteciye bırakır', () => {
  const { run } = rig(); expect(run(scene({ region: 'ashcrown' }), 1)).toBe(false);
});
