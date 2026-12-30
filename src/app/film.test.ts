import { existsSync, statSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { memory, open } from '../game/testing';
import { initialState } from '../story/machine';
import { NARRATION, narratedAt } from '../story/narration';
import { QUESTS } from '../story/quests';
import type { StoryState } from '../story/types';
import { Programme, type Projector } from './programme';
import { AFTER, BEFORE, FILMS, LAST, ON_FLAG, SHORE, comingUp, fileOf, type FilmId } from './reels';

const IDS = Object.keys(FILMS) as FilmId[], BUDGET = 130e6, EACH = 12e6, STEP = 1 / 20;
const at = (file: string): string => `public/film/${file}.mp4`;

describe('film dosyaları', () => {
  it('çalacak her film yerinde ve bütçede; gelen yeni film listede hazır yazar', () => {
    const files = new Set(IDS.flatMap((id) => fileOf(id) ?? []));
    for (const f of files) expect(existsSync(at(f)), f).toBe(true);
    // Oyuncu sırası yaklaşanı tek tek indirir: beklemeyi toplam değil, tek filmin boyu belirler (1080p, 20 sn).
    for (const f of files) expect(statSync(at(f)).size, f).toBeLessThan(EACH);
    expect([...files].reduce((n, f) => n + statSync(at(f)).size, 0)).toBeLessThan(BUDGET);
    expect(IDS.filter((id) => id !== 'acilis' && existsSync(at(id)) !== FILMS[id].ready)).toEqual([]);
  });
  it('her filmin bir sırası vardır', () => {
    expect([...new Set(['acilis', ...Object.values(BEFORE), ...Object.values(AFTER), ...Object.values(ON_FLAG), SHORE, LAST])].sort()).toEqual([...IDS].sort());
  });
  it('sırası gelmeden önce indirilir, hepsi birden inmez', () => {
    const state = (done: string[], quest: string, step: number): StoryState => { const s = initialState(); for (const q of QUESTS) s.step[q.id] = done.includes(q.id) ? q.steps.length : 0; s.step[quest as 'heart'] = step; return s; };
    const old = ['herbs', 'spark', 'sentinel', 'drawing'];
    expect(comingUp(initialState())).toEqual([]);
    expect(comingUp(state(old.slice(0, 2), 'sentinel', 0))).toContain('nobetci-once');
    expect(comingUp(state(old, 'frost', 2))).toEqual(['geyik-once', 'geyik-sonra']);
    expect(comingUp(state([...old, 'wind', 'root', 'frost'], 'tide', 0))).toEqual(['kiyi-once']);
    expect(comingUp(state([...old, 'wind', 'root', 'frost', 'tide'], 'heart', 3))).toEqual(['ejder-once', 'ejder-sonra', 'kapanis-1', 'kapanis-2'].slice(1));
  });
});

describe('açılış anlatımı', () => {
  it('satırlar sırayla gelir, araya sessizlik girer', () => {
    expect(NARRATION.map(({ at: s }) => narratedAt(s + 0.1))).toEqual(NARRATION.map((_, i) => i));
    expect([0, 13, 27, 43].map(narratedAt)).toEqual([-1, -1, -1, -1]);
    for (const { text } of NARRATION) for (const line of Object.values(text)) expect(line.length).toBeLessThanOrEqual(90);
  });
});

/** Hikâyeyi olaylarla baştan sona yürütür; ekrandan geçen sözleri ve filmleri yazar. */
async function walk(films: Projector | null) {
  const { game, flow, player } = await open(memory().save()), { events } = game.ctx, { journey } = flow, said: string[] = [], shown: string[] = [];
  const programme = films && new Programme(events, flow, { get playing() { return films.playing; }, will: (id) => films.will(id), want: (ids) => films.want(ids), play: (id, then) => { shown.push(`${said.length}:${id}`); films.play(id, then); } });
  const tick = (): void => { programme?.update(STEP); if (!films?.playing) game.advance(STEP); player.immune = 1; (flow.scene as { skip?(): void } | null)?.skip?.(); };
  const talk = (): void => {
    for (let quiet = 0; quiet < 4 || flow.curtain; quiet++) {
      tick();
      for (let t = flow.view.talk; t; t = flow.view.talk) { if (!t.murmur) said.push(t.lines[0]!.text.tr); flow.talkDone(t, t.choice?.options[0]!.id); quiet = 0; }
    }
  };
  talk();
  for (let need = journey.needs[0]; need; need = journey.needs[0]) {
    const { when, quest, step } = need;
    if (when.on === 'talk') events.emit('story:talk', { npc: when.npc });
    else if (when.on === 'collect') events.emit('story:collect', { item: when.item });
    else if (when.on === 'region') events.emit('region:enter', { region: when.region });
    else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag });
    else { events.emit('guardian:start', { kind: when.target }); talk(); events.emit('combat:death', { target: { kind: when.target, position: new Vector3() } as never }); }
    if (quest.id === 'tide' && step === 1) { const bed = flow.places.anchor('mirrorcove', 'sea-bed')!; player.spawn(bed.x, bed.z, 0); }
    talk();
  }
  return { said, shown, state: journey.state };
}
/** Süren, geçilen ve açılamayan film. */
const projector = (ticks: number): Projector => {
  const seen = new Set<FilmId>(); let playing = false;
  return { get playing() { return playing; }, will: (id) => !seen.has(id), want() {}, play(id, then) { seen.add(id); if (!ticks) { then(); return; } playing = true; let left = ticks; const run = (): void => { if (--left > 0) queueMicrotask(run); else { playing = false; then(); } }; run(); } };
};

describe('filmler ve akış', () => {
  it('filmli, geçilen ve filmsiz oyun aynı sözleri aynı sırayla söyler', async () => {
    const [none, skipped, played] = [await walk(null), await walk(projector(0)), await walk(projector(1))];
    expect(none.state.flags).toContain('sky.complete');
    expect(skipped.said).toEqual(none.said); expect(played.said).toEqual(none.said);
    expect(skipped.state).toEqual(none.state); expect(played.state).toEqual(none.state);
    expect(played.shown.map((s) => s.split(':')[1])).toEqual(expect.arrayContaining([...Object.values(BEFORE), ...Object.values(AFTER), SHORE, ...Object.values(ON_FLAG)]));
  }, 60_000);
  it('koruyucu düşünce söz filmi bekler', async () => {
    const { game, flow } = await open(memory().save()), { events } = game.ctx, { journey } = flow;
    let end: (() => void) | null = null;
    const programme = new Programme(events, flow, { get playing() { return end !== null; }, will: () => true, want() {}, play: (_, then) => { end = () => { end = null; then(); }; } });
    const run = (seconds: number): void => { for (let t = 0; t < seconds; t += STEP) { programme.update(STEP); if (!end) game.advance(STEP); } };
    while (`${journey.needs[0]!.quest.id}.${journey.needs[0]!.step}` !== 'sentinel.2') { const { when } = journey.needs[0]!; if (when.on === 'talk') events.emit('story:talk', { npc: when.npc }); else if (when.on === 'collect') events.emit('story:collect', { item: when.item }); else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag }); else if (when.on === 'region') events.emit('region:enter', { region: when.region }); else events.emit('combat:death', { target: { kind: when.target, position: new Vector3() } as never }); }
    programme.clear(); journey.talks.length = 0;
    events.emit('combat:death', { target: { kind: 'stone-sentinel', position: new Vector3() } as never });
    run(1); expect(end).toBeNull(); expect(journey.blocking).toBe(true); expect(flow.view.talk).toBeNull();
    run(0.5); expect(end).not.toBeNull();
    end!(); run(0.1);
    expect(flow.view.talk).toBe(journey.talk);
  });
});
