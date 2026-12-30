import { describe, expect, it } from 'vitest';
import type { Localized } from '../contracts';
import { CHOICES } from './choices';
import { DIALOGUE } from './dialogue';
import { LOCKED } from './locks';
import { LORE } from './lore';
import { activeQuests, advance, initialState, isDone } from './machine';
import { NARRATION } from './narration';
import { NPCS } from './npcs';
import { LINES, QUESTS } from './quests';
import { REWARDS, ROBES } from './rewards';
import type { ChoiceId, Choices, Cue, LineId, StoryEvent, StoryState, Trigger } from './types';

const ORDERS: LineId[][] = LINES.flatMap((a) => LINES.filter((b) => b !== a).map((b) => [a, b, LINES.find((c) => c !== a && c !== b)!]));
const PICKS = CHOICES.letters.options.flatMap((l) => CHOICES.answer.options.map((a) => ({ letters: l.id, answer: a.id }) as Required<Choices>));

/** Oyuncunun sonradan öğrendikleri: sözü ele veren kelimeler ve ilk söylendiği konuşmalar. `secret`: bunu önceden kimse söylemez; ötekileri yalnız kahraman bilemez. */
const FACTS: readonly { name: string; tell: RegExp; from: readonly string[]; secret?: true }[] = [
  { name: 'annenin adı', tell: /Sehra/, from: ['rootlibrary.mother'], secret: true },
  { name: 'dönmeyen, annesidir', tell: /\banne(m|n|sin|\b)(?! gitti")|\b(my|your) mother|\bmama?\b/i, from: ['rootlibrary.mother'], secret: true },
  { name: 'annenin yüzü', tell: /sayfadaki|yüzünü de|bir yüzü var/i, from: ['rootlibrary.mother'] },
  { name: 'pelerin', tell: /pelerin|cloak/i, from: ['windteeth.crane'] },
  { name: 'iki kişi gitti, biri döndü', tell: /iki kişi g|biri döndü|two (people )?(went|left)|one came back/i, from: ['windteeth.crane'] },
  { name: 'gökten düşen ses', tell: /\b(o|bu) ses\b|sesini|sesin art|\b(that|this|the|her) voice/i, from: ['froststrait.stag'] },
  { name: 'gitmedi, tutuyor', tell: /bırakmadı|gitmedim|(did not|never) (leave|left)/i, from: ['froststrait.stag'] },
  { name: 'Oda yalan söyledi', tell: /yalan söyledin|lied to me/i, from: ['observatory.needChalk'], secret: true },
  { name: 'mektuplar', tell: /mektup|letters?\b/i, from: ['letter.first'] },
  { name: 'ejderha annesidir', tell: /, anne\b|, mother\b|gözleri benim|her eyes are/i, from: ['ashcrown.odaVoice', 'ashcrown.dragonRests'], secret: true },
  { name: 'Oda bıraktı', tell: /ben bıraktım|elleri taşa/i, from: ['ashcrown.reunion'], secret: true },
];
const words = ({ tr, en }: Localized): string => `${tr} | ${en}`;

const eventFor = (w: Trigger): StoryEvent =>
  w.on === 'region' ? { on: 'region', region: w.region } : w.on === 'talk' ? { on: 'talk', npc: w.npc } : w.on === 'defeat' ? { on: 'defeat', target: w.target } : w.on === 'collect' ? { on: 'collect', item: w.item } : { on: 'flag', flag: w.flag };

/** Hikâyeyi oynar, söylenen konuşmaların kimliklerini sırayla verir. */
function told(order: LineId[], picks: Required<Choices>): string[] {
  const said: string[] = [];
  let s: StoryState = initialState();
  const send = (e: StoryEvent): void => { const r = advance(s, e); s = r.state; hear(r.cues); };
  const hear = (cues: Cue[]): void => { for (const c of cues) if (c.type === 'dialogue' || c.type === 'murmur') said.push(c.id); else if (c.type === 'choice') send({ on: 'choose', choice: c.id as ChoiceId, option: picks[c.id as ChoiceId] }); };
  send({ on: 'region', region: 'goldenfield' });
  for (const id of ['herbs', 'spark', 'sentinel', 'drawing', ...order, 'tide', 'heart']) {
    const q = QUESTS.find((x) => x.id === id)!;
    for (let guard = 0; !isDone(s, q.id); guard++) { expect(guard, id).toBeLessThan(40); expect(activeQuests(s)).toContain(q); send(eventFor(q.steps[s.step[q.id] ?? 0]!.when)); }
  }
  return said;
}
/** Kaynağı duyulmadan söylenen bilgiler. */
const early = (said: readonly string[]): string[] => said.flatMap((id, i) => FACTS.flatMap(({ name, tell, from, secret }) => {
  if (said.slice(0, i + 1).some((x) => from.includes(x))) return [];
  return DIALOGUE[id]!.filter((l) => (secret || l.who === 'hero') && tell.test(words(l.text))).map((l) => `${id}: ${l.text.tr} (${name})`);
}));

describe('kimse henüz öğrenilmemiş bilgiyi bilmez', () => {
  it.each(ORDERS)('%s → %s → %s', (...order) => {
    for (const picks of PICKS) expect(early(told(order, picks))).toEqual([]);
  });
  it('her bilgi oyunda gerçekten söylenir', () => {
    const said = told(ORDERS[0]!, { letters: 'read', answer: 'anger' });
    for (const { name, tell, from } of FACTS) {
      expect(from.every((id) => said.includes(id)), name).toBe(true);
      expect(Object.values(DIALOGUE).flat().some((l) => tell.test(words(l.text))), name).toBe(true);
    }
  });
  it('yerinden önce söylenen yakalanır', () => {
    expect(early(['react.wind.root'])).not.toEqual([]);
    expect(early(['windteeth.crane', 'froststrait.stag', 'react.wind.frost'])).toEqual([]);
  });
  it('ayaküstü sözler, taşlar, anlatım ve ödüller sır vermez', () => {
    const loose = [...NPCS.flatMap((n) => n.barks), ...LORE.flatMap((l) => [l.title, ...l.lines]), ...Object.values(LOCKED), ...NARRATION.map((n) => n.text), ...REWARDS.map((r) => r.from), ...ROBES.flatMap((r) => [r.name, r.line])].filter(Boolean).map(words);
    expect(loose.length).toBeGreaterThan(80);
    expect(FACTS.filter((f) => f.secret).flatMap(({ name, tell }) => loose.filter((w) => tell.test(w)).map((w) => `${w} (${name})`))).toEqual([]);
  });
});
