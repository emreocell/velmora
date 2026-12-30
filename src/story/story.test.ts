import { describe, expect, it } from 'vitest';
import type { Localized } from '../contracts';
import { fill } from '../config';
import { withKeys } from '../core/keyNames';
import { CHOICES, chosen, LETTERS } from './choices';
import { DIALOGUE } from './dialogue';
import { PLACES, goalName } from './goals';
import { LOCKED } from './locks';
import { LORE } from './lore';
import { activeQuests, advance, initialState, isDone, objective } from './machine';
import { NPCS, VOICES } from './npcs';
import { LINES, QUESTS, REGION_NAMES } from './quests';
import { SIGNALS, UNLOCKS, type Cue, type LineId, type Quest, type StoryEvent, type StoryState, type Trigger } from './types';

const MAX_LINE = 90;
const MAX_LINES = 3;
const ORDERS: LineId[][] = LINES.flatMap((a) => LINES.filter((b) => b !== a).map((b) => [a, b, LINES.find((c) => c !== a && c !== b)!]));
const STEPS = QUESTS.flatMap((q) => q.steps);

/** Kimlikteki seçim yerinin aldığı bütün biçimler. */
const spoken = (id: string): string[] => [...new Set([...Object.values(CHOICES).flatMap((c) => c.options.map((o) => chosen({ [c.id]: o.id }, id))), chosen({ flags: ['rootlibrary.burned'] }, id), chosen({}, id)])];

const eventFor = (w: Trigger): StoryEvent => {
  if (w.on === 'region') return { on: 'region', region: w.region };
  if (w.on === 'talk') return { on: 'talk', npc: w.npc };
  if (w.on === 'defeat') return { on: 'defeat', target: w.target };
  if (w.on === 'collect') return { on: 'collect', item: w.item };
  return { on: 'flag', flag: w.flag };
};

/** Görevi yalnız istenen olaylarla bitirir. */
function play(state: StoryState, q: Quest, log: Cue[]): StoryState {
  let s = state;
  for (let guard = 0; !isDone(s, q.id); guard++) {
    expect(guard, q.id).toBeLessThan(40);
    expect(activeQuests(s).map((a) => a.id)).toContain(q.id);
    const r = advance(s, eventFor(q.steps[s.step[q.id] ?? 0]!.when));
    s = r.state;
    log.push(...r.cues);
  }
  return s;
}

function playAll(order: LineId[]): { state: StoryState; log: Cue[] } {
  const ids = ['herbs', 'spark', 'sentinel', 'drawing', ...order, 'tide', 'heart'];
  const log: Cue[] = [];
  let state = advance(initialState(), { on: 'region', region: 'goldenfield' }).state;
  for (const id of ids) state = play(state, QUESTS.find((q) => q.id === id)!, log);
  return { state, log };
}

describe('görevler', () => {
  it.each(ORDERS)('%s → %s → %s finale ulaşır', (...order) => {
    const { state, log } = playAll(order);
    for (const q of QUESTS) expect(isDone(state, q.id), q.id).toBe(true);
    expect(state.flags).toContain('sky.complete');
    expect(log.filter((c) => c.type === 'murmur' && c.id.startsWith('react.'))).toEqual([{ type: 'murmur', id: `react.${order[0]}.${order[1]}` }]);
    expect(log).toContainEqual({ type: 'dialogue', id: 'observatory.needChalk' });
  });

  it('yarım bırakılan çizgi görevleri iç içe ilerler', () => {
    let s = initialState();
    const log: Cue[] = [];
    for (const id of ['herbs', 'spark', 'sentinel', 'drawing']) s = play(s, QUESTS.find((q) => q.id === id)!, log);
    const lines = QUESTS.filter((q) => (LINES as string[]).includes(q.id));
    for (let i = 0; i < 10; i++) {
      for (const q of lines) {
        const step = q.steps[s.step[q.id] ?? 0];
        if (step) for (let n = 0; n < ('count' in step.when ? step.when.count ?? 1 : 1); n++) s = advance(s, eventFor(step.when)).state;
      }
    }
    expect(activeQuests(s).map((q) => q.id)).toEqual(['tide']);
  });

  it('hedef her adımda ve seçim anında okunur', () => {
    let s = initialState();
    const check = (): void => {
      const o = objective(s);
      for (const text of [o.title, o.goal]) for (const lang of ['tr', 'en'] as const) {
        const v = withKeys(text[lang], lang);
        expect(v.length).toBeGreaterThan(0);
        expect(fill(v).length, v).toBeLessThanOrEqual(MAX_LINE);
      }
    };
    for (const q of QUESTS) while (!isDone(s, q.id)) { check(); s = advance(s, eventFor(q.steps[s.step[q.id] ?? 0]!.when)).state; }
    check();
    expect(objective(s).quest).toBeNull();
  });

  it('ilerletici saftır, durum JSON olarak saklanır', () => {
    const s = initialState();
    const r = advance(s, { on: 'talk', npc: 'oda' });
    expect(s).toEqual(initialState());
    expect(JSON.parse(JSON.stringify(r.state))).toEqual(r.state);
  });

  it('sayaç dolmadan adım geçmez', () => {
    let s = advance(initialState(), { on: 'talk', npc: 'oda' }).state;
    s = advance(s, { on: 'collect', item: 'sunwort' }).state;
    expect(objective(s)).toMatchObject({ quest: 'herbs', have: 1, need: 3 });
  });

  it('tekrar cümleleri döner, finalden sonra yenisi gelir; keşif bir kez sayılır', () => {
    const tibb = NPCS.find((n) => n.id === 'tibb')!;
    const talk = (s: StoryState) => advance(s, { on: 'talk', npc: 'tibb' });
    const a = talk(initialState()), b = talk(a.state), c = talk(b.state);
    expect([a, b, c].map((r) => (r.cues[0] as { text: Localized }).text)).toEqual([tibb.barks[0], tibb.barks[1], tibb.barks[0]]);
    expect(talk(playAll(ORDERS[0]!).state).cues[0]).toMatchObject({ text: tibb.after });
    const found = advance(initialState(), { on: 'collect', item: 'stone.begin' });
    expect(found.cues).toEqual([{ type: 'lore', id: 'stone.begin' }]);
    expect(advance(found.state, { on: 'collect', item: 'stone.begin' }).cues).toEqual([]);
  });
});

describe('metin ve veri', () => {
  const texts: Localized[] = [];
  const walk = (v: unknown): void => {
    if (!v || typeof v !== 'object') return;
    if ('tr' in v || 'en' in v) texts.push(v as Localized);
    else Object.values(v).forEach(walk);
  };
  walk([DIALOGUE, CHOICES, LOCKED, PLACES, NPCS, VOICES, LORE, QUESTS, REGION_NAMES]);

  it('iki dil de eksiksiz', () => {
    for (const x of texts) expect(x.tr?.trim() && x.en?.trim(), JSON.stringify(x)).toBeTruthy();
  });

  it('satır ve konuşma uzunluğu sınırda', () => {
    for (const x of texts) for (const v of [x.tr, x.en]) expect(fill(v).length, v).toBeLessThanOrEqual(MAX_LINE);
    for (const [id, d] of Object.entries(DIALOGUE)) expect(d.length, id).toBeLessThanOrEqual(MAX_LINES);
    for (const l of LORE) expect(l.lines.length, l.id).toBeLessThanOrEqual(MAX_LINES);
  });

  it('halk, taş ve hikâye sayıları; kimlikler tekil', () => {
    expect(NPCS.length).toBeGreaterThanOrEqual(26);
    expect(LORE.filter((l) => l.kind === 'stone')).toHaveLength(12);
    expect(LORE.filter((l) => l.kind === 'tale')).toHaveLength(6);
    for (const list of [NPCS, LORE, QUESTS]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });

  it('konuşan, hedef kişi ve konuşma kimlikleri tanımlı; sahipsiz konuşma yok', () => {
    const speakers = new Set([...NPCS.map((n) => n.id), ...Object.keys(VOICES)]);
    for (const d of Object.values(DIALOGUE)) for (const l of d) expect(speakers).toContain(l.who);
    for (const { when } of STEPS) if (when.on === 'talk') expect(NPCS.map((n) => n.id)).toContain(when.npc);
    const used = new Set([
      ...STEPS.flatMap((s) => [s.say, s.more].flatMap((id) => (id ? spoken(id) : []))), ...Object.values(CHOICES).flatMap((c) => c.then.flatMap(spoken)),
      ...spoken('after.{answer}'), 'letter.first', ...LETTERS, ...[1, 2, 3, 4, 5].map((n) => `hush.${n}`), ...QUESTS.flatMap((q) => q.intro ?? []),
      ...Object.keys(REGION_NAMES).map((r) => `enter.${r}`), ...ORDERS.map(([a, b]) => `react.${a}.${b}`),
    ]);
    expect(Object.keys(DIALOGUE).sort()).toEqual([...used].sort());
  });

  it('her adımın hedefi adlı, sahipsiz ad yok', () => {
    const names = STEPS.map((s) => goalName(s.when));
    expect(names.every((n) => n?.tr && n.en)).toBe(true);
    expect(Object.values(PLACES).filter((p) => !names.includes(p))).toEqual([]);
  });

  it('Kök Ana ateşe göre son söz söyler', () => {
    expect(chosen({ flags: [] }, 'rootlibrary.fire.{fire}')).toBe('rootlibrary.fire.kept');
    expect(chosen({ flags: ['rootlibrary.burned'] }, 'rootlibrary.fire.{fire}')).toBe('rootlibrary.fire.burned');
  });

  it('ölü bayrak yok', () => {
    const waited = STEPS.flatMap((s) => (s.when.on === 'flag' ? [s.when.flag] : []));
    const set = STEPS.flatMap((s) => s.sets ?? []);
    // Ateş bayrağını hiçbir adım beklemez; `{fire}` okur.
    expect([...waited, 'rootlibrary.burned'].sort()).toEqual(Object.keys(SIGNALS).sort());
    expect([...set].sort()).toEqual(Object.keys(UNLOCKS).sort());
  });
});
