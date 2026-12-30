import { describe, expect, it } from 'vitest';
import { CHOICES, LETTERS } from './choices';
import { activeQuests, advance, initialState, isDone, lastWord, unanswered } from './machine';
import { migrated } from './migrate';
import { QUESTS } from './quests';
import { isEarned, REWARDS } from './rewards';
import type { ChoiceId, Cue, QuestId, StoryState } from './types';

const stepsOf = (id: QuestId): number => QUESTS.find((q) => q.id === id)!.steps.length;
const BEFORE: QuestId[] = ['herbs', 'spark', 'sentinel', 'drawing', 'wind', 'root', 'frost'];
/** Verilen görevler bitmiş, bir görev yarıda. */
const flagsOf = (done: QuestId[]): StoryState['flags'] => done.flatMap((id) => QUESTS.find((q) => q.id === id)!.steps.flatMap(({ when }) => (when.on === 'flag' ? [when.flag] : [])));
const at = (done: QuestId[], more: Partial<StoryState> = {}): StoryState => ({ ...initialState(), flags: flagsOf(done), ...more, step: { ...Object.fromEntries(done.map((id) => [id, stepsOf(id)])), ...more.step } });
const said = (cues: Cue[]): string[] => cues.flatMap((c) => (c.type === 'dialogue' || c.type === 'murmur' || c.type === 'choice' ? [c.id] : []));
const choose = (s: StoryState, choice: ChoiceId, option: string) => advance(s, { on: 'choose', choice, option });

const LETTER_STEP = QUESTS.find((q) => q.id === 'tide')!.steps.findIndex((s) => s.when.on === 'collect');
const TALK_STEP = QUESTS.find((q) => q.id === 'heart')!.steps.findIndex((s) => s.asks);
const bottle = (s: StoryState) => advance(s, { on: 'collect', item: 'oda-letter' });

describe('mektup seçimi', () => {
  const start = at(BEFORE, { step: { tide: LETTER_STEP } });

  it('ilk şişede sorulur; okunan mektuplar bulunma sırasıyla gelir', () => {
    let r = bottle(start);
    expect(said(r.cues)).toEqual(['letter.first', 'letters']);
    r = choose(r.state, 'letters', 'read');
    expect([said(r.cues), r.state.letters]).toEqual([[LETTERS[0]], 'read']);
    const rest = [0, 1, 2].map(() => { r = bottle(r.state); return said(r.cues); });
    expect(rest).toEqual([[LETTERS[1]], [LETTERS[2]], [LETTERS[3], 'cove.letters.read']]);
  });

  it('açılmayan mektup susar', () => {
    let r = choose(bottle(start).state, 'letters', 'sealed');
    expect(said(r.cues)).toEqual([]);
    const rest = [0, 1, 2].map(() => { r = bottle(r.state); return said(r.cues); });
    expect(rest).toEqual([[], [], ['cove.letters.sealed']]);
  });

  it('seçim ekranında bırakılan oyun yeniden sorar', () => {
    const { state } = bottle(start);
    expect(said(unanswered(state))).toEqual(['letter.first', 'letters']);
    expect(unanswered(choose(state, 'letters', 'sealed').state)).toEqual([]);
  });

  it('tanınmayan seçenek yok sayılır', () => {
    const { state } = bottle(start);
    expect(choose(state, 'letters', 'yak').state).toEqual(state);
  });
});

describe('cevap seçimi', () => {
  const start = at([...BEFORE, 'tide'], { step: { heart: TALK_STEP }, letters: 'read' });

  it.each(CHOICES.answer.options.map((o) => o.id))('%s: karşılığı, ortak satır ve evdeki ilk söz', (id) => {
    let r = advance(start, { on: 'talk', npc: 'oda' });
    expect(said(r.cues)).toEqual(['ashcrown.reunion', 'reunion.read', 'answer']);
    expect(said(unanswered(r.state))).toEqual(['reunion.read', 'answer']);
    r = choose(r.state, 'answer', id);
    expect(said(r.cues)).toEqual([`answer.${id}`, 'ashcrown.hold']);
    expect(lastWord(r.state)!.text.tr).toContain('Bu sefer ben tutuyorum');
    r = advance(r.state, { on: 'flag', flag: 'seal.drawn' });
    const home = (): string => { r = advance(r.state, { on: 'talk', npc: 'oda' }); return r.cues.map((c) => (c.type === 'bark' ? c.text.tr : '')).join(); };
    const first = home();
    expect(home()).not.toBe(first);
    expect(first).toMatch({ anger: /üç bardak/, hurt: /dolap açık/, mercy: /en kötü şakasını/ }[id]!);
  });
});

describe('eski kayıt', () => {
  it('bitmiş oyun bitmiş kalır, ödülleri eksilmez', () => {
    const s = migrated(at(BEFORE, { step: { heart: 7 }, flags: ['sky.torn', 'sky.complete'] }));
    for (const q of QUESTS) expect(isDone(s, q.id), q.id).toBe(true);
    expect(REWARDS.every((r) => isEarned(s, r))).toBe(true);
    expect(activeQuests(s)).toEqual([]);
  });

  it.each([[2, 2], [3, 3], [4, 4], [5, 7]])('rüzgâr görevinin eski %i. adımı bugünkü %i. adımdır', (old, now) => {
    const s = migrated(at(BEFORE.slice(0, 4), { step: { wind: old }, flags: old === 5 ? ['line.wind'] : [] }));
    expect([s.step.wind, isDone(s, 'wind')]).toEqual([now, old === 5]);
    expect(migrated(s)).toEqual(s);
  });

  it.each([1, 2, 3, 4, 5, 6])('yarıda kalmış son görev (%i. adım) aynı hedefte sürer', (old) => {
    const s = migrated(at(BEFORE, { step: { heart: old } }));
    expect(isDone(s, 'tide')).toBe(true);
    expect(s.step.heart).toBe(old - 1);
    expect(s.flags).toContain('tide.returned');
    expect(migrated(s)).toEqual(s);
  });

  it('son göreve hiç başlamamış kayıt koydan geçer', () => {
    const fresh = at(BEFORE), early = at(['herbs']);
    expect(migrated(fresh)).toEqual(fresh);
    expect(activeQuests(migrated(fresh)).map((q) => q.id)).toEqual(['tide']);
    expect(migrated(early)).toEqual(early);
    expect(migrated(initialState())).toEqual(initialState());
  });

  it('koyda uyanan oyuncu yeniden uçup gelmek zorunda kalmaz', () => {
    expect(migrated(at(BEFORE, { region: 'mirrorcove' })).step.tide).toBe(1);
  });

  it('yeni kayıtta son görev ilerleyince bir şey kaymaz', () => {
    const s = at([...BEFORE, 'tide'], { step: { heart: 2 } });
    expect(migrated(s)).toEqual(s);
  });
});
