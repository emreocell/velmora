import type { Localized } from '../contracts';
import { CHOICES, chosen, homecoming, LETTERS } from './choices';
import { DIALOGUE } from './dialogue';
import { LORE } from './lore';
import { NPCS } from './npcs';
import { CHOOSE_GOAL, CHOOSE_TITLE, FREE_GOAL, FREE_TITLE, LINES, QUESTS, REGION_NAMES } from './quests';
import type { ChoiceId, Cue, Flag, Line, LineId, Quest, QuestId, Step, StoryEvent, StoryState, Trigger } from './types';

export const initialState = (): StoryState =>
  ({ flags: [], step: {}, count: {}, region: null, seen: [], found: [], talks: {}, tracked: null });

const stepOf = (s: StoryState, q: Quest): Step | undefined => q.steps[s.step[q.id] ?? 0];
export const isDone = (s: StoryState, id: QuestId): boolean => !stepOf(s, QUESTS.find((q) => q.id === id)!);
/** Görevin bu adımı geride kaldı. */
export const isPast = (s: StoryState, id: QuestId, step: number): boolean => step < (s.step[id] ?? 0);
export const activeQuests = (s: StoryState): Quest[] => QUESTS.filter((q) => stepOf(s, q) && q.after.every((id) => isDone(s, id)));

const need = (when: Trigger): number => ('count' in when ? when.count ?? 1 : 1);

const matches = (when: Trigger, e: StoryEvent): boolean =>
  (when.on === 'talk' && e.on === 'talk' && when.npc === e.npc) ||
  (when.on === 'defeat' && e.on === 'defeat' && when.target === e.target) ||
  (when.on === 'collect' && e.on === 'collect' && when.item === e.item);

/** Oda'nın eve dönüşteki ilk sözü söylendi mi, `talks` içinde. */
const HOMECOMING = 'oda.home';

/** Bölge ve bayrak adımları önceden sağlanmış olabilir. */
const holds = (s: StoryState, when: Trigger): boolean =>
  (when.on === 'region' && when.region === s.region) || (when.on === 'flag' && s.flags.includes(when.flag));

function react(s: StoryState, flag: Flag, cues: Cue[]): void {
  const isLine = (f: Flag): boolean => LINES.some((l) => f === `line.${l}`);
  const order = s.flags.filter(isLine).map((f) => f.slice('line.'.length) as LineId);
  if (isLine(flag) && order.length === 2) cues.push({ type: 'murmur', id: `react.${order[0]}.${order[1]}` });
}

function completeStep(s: StoryState, q: Quest, cues: Cue[]): void {
  const step = stepOf(s, q)!;
  const before = activeQuests(s);
  s.step[q.id] = (s.step[q.id] ?? 0) + 1;
  s.count[q.id] = 0;
  s.tracked = q.id;
  for (const id of [step.say, step.more]) if (id) cues.push({ type: 'dialogue', id: chosen(s, id) });
  if (step.asks) cues.push({ type: 'choice', id: step.asks });
  for (const flag of step.sets ?? []) {
    if (s.flags.includes(flag)) continue;
    s.flags.push(flag);
    cues.push({ type: 'flag', flag });
    react(s, flag, cues);
  }
  if (stepOf(s, q)) return;
  cues.push({ type: 'quest', id: q.id, phase: 'done' });
  for (const next of activeQuests(s)) {
    if (before.includes(next)) continue;
    cues.push({ type: 'quest', id: next.id, phase: 'start' });
    if (next.intro) cues.push({ type: 'dialogue', id: next.intro });
  }
}

function note(s: StoryState, e: StoryEvent, cues: Cue[]): void {
  if (e.on === 'region') {
    s.region = e.region;
    if (!s.seen.includes(e.region)) {
      s.seen.push(e.region);
      if (DIALOGUE[`enter.${e.region}`]) cues.push({ type: 'murmur', id: `enter.${e.region}` });
    }
  } else if (e.on === 'flag') {
    if (!s.flags.includes(e.flag)) s.flags.push(e.flag);
  } else if (e.on === 'collect' && LORE.some((l) => l.id === e.item) && !s.found.includes(e.item)) {
    s.found.push(e.item);
    cues.push({ type: 'lore', id: e.item });
  }
}

/** Sayılan adımda tek tek gelenler: dağılan Suskun'un cümlesi, bulunan mektup. */
function counted(s: StoryState, when: Trigger, have: number, cues: Cue[]): void {
  if (when.on === 'defeat' && when.target === 'hush') cues.push({ type: have < need(when) ? 'murmur' : 'dialogue', id: `hush.${have}` });
  if (when.on !== 'collect' || when.item !== 'oda-letter') return;
  if (s.letters === 'read') cues.push({ type: 'dialogue', id: LETTERS[have - 1]! });
  // Son şişede artık sorulmaz: seçilmeyen mektup açılmamış sayılır.
  else if (!s.letters && have < need(when)) cues.push({ type: 'dialogue', id: 'letter.first' }, { type: 'choice', id: 'letters' });
}

function choose(s: StoryState, choice: ChoiceId, option: string, cues: Cue[]): void {
  if (!CHOICES[choice].options.some((o) => o.id === option)) return;
  Object.assign(s, { [choice]: option });
  for (const id of CHOICES[choice].then) cues.push({ type: 'dialogue', id: chosen(s, id) });
  if (s.letters === 'read' && choice === 'letters') for (const id of LETTERS.slice(0, s.count.tide ?? 0)) cues.push({ type: 'dialogue', id });
}
/** Seçim ekranında bırakılan oyun: soru yeniden sorulur. */
export function unanswered(s: StoryState): Cue[] {
  const waits = (on: Trigger['on'], id: string): boolean => activeQuests(s).some((q) => { const { when } = stepOf(s, q)!; return when.on === on && ((when.on === 'collect' && when.item === id) || (when.on === 'flag' && when.flag === id)); });
  if (!s.answer && waits('flag', 'seal.drawn')) return [{ type: 'dialogue', id: chosen(s, 'reunion.{letters}') }, { type: 'choice', id: 'answer' }];
  if (!s.letters && s.count.tide && waits('collect', 'oda-letter')) return [{ type: 'dialogue', id: 'letter.first' }, { type: 'choice', id: 'letters' }];
  return [];
}

/** İşi veren kişi yeniden sorulunca bir ipucunu, bir ayaküstü sözünü söyler. */
function bark(s: StoryState, id: string, cues: Cue[]): void {
  const npc = NPCS.find((n) => n.id === id);
  if (!npc) return;
  if (id === 'oda' && s.flags.includes('sky.complete') && !s.talks[HOMECOMING]) {
    s.talks[HOMECOMING] = 1;
    cues.push({ type: 'bark', npc: id, text: DIALOGUE[homecoming(s)]![0]!.text });
    return;
  }
  const times = s.talks[id] ?? 0, hint = lastWord(s), asked = hint?.who === id, own = asked ? times >> 1 : times;
  s.talks[id] = times + 1;
  cues.push({ type: 'bark', npc: id, text: s.flags.includes('sky.complete') ? npc.after : asked && times % 2 === 0 ? hint.text : npc.barks[own % npc.barks.length]! });
}

/** Olay beklemeyen, durumun zaten sağladığı adımları geçer. */
function settle(s: StoryState, cues: Cue[]): StoryState {
  for (let q; (q = activeQuests(s).find((a) => holds(s, stepOf(s, a)!.when))); ) completeStep(s, q, cues);
  return s;
}
/** Kayıttan dönen durum: oyuncu yeni bir adımın istediği yerde uyanmış olabilir. */
export const settled = (state: StoryState): StoryState => settle(structuredClone(state), []);

/** Saf ilerletici: verilen durumu değiştirmez. */
export function advance(state: StoryState, event: StoryEvent): { state: StoryState; cues: Cue[] } {
  const s = structuredClone(state);
  const cues: Cue[] = [];
  note(s, event, cues);
  if (event.on === 'choose') choose(s, event.choice, event.option, cues);

  let used = false;
  for (const q of activeQuests(s)) {
    const { when } = stepOf(s, q)!;
    if (!matches(when, event)) continue;
    used = true;
    const have = (s.count[q.id] ?? 0) + 1;
    counted(s, when, have, cues);
    if (have >= need(when)) completeStep(s, q, cues);
    else { s.count[q.id] = have; s.tracked = q.id; }
  }

  settle(s, cues);
  if (!used && event.on === 'talk') bark(s, event.npc, cues);
  return { state: s, cues };
}

export interface Objective {
  /** Seçim anında ve final sonrasında null. */ quest: QuestId | null;
  title: Localized; goal: Localized; have: number; need: number;
}

/** İzlenen görev; çizgi seçilirken yoktur. */
function current(s: StoryState, active: Quest[]): Quest | undefined {
  return active.find((q) => q.region === s.region) ?? active.find((a) => a.id === s.tracked) ?? (active.length === 1 ? active[0] : undefined);
}
const toldBy = (steps: Step[]): string | undefined => steps.reduce<string | undefined>((last, step) => (step.asks ? CHOICES[step.asks].then.at(-1) : step.say) ?? last, undefined);

/** Şimdiki hedefi söyleyen son söz: varsa bir kişinin, yoksa kahramanın kendi cümlesi. */
export function lastWord(s: StoryState): Line | null {
  const active = activeQuests(s), q = current(s, active) ?? active[0];
  if (!q) return null;
  const before = QUESTS.filter((p) => q.after.includes(p.id)), id = toldBy(q.steps.slice(0, s.step[q.id] ?? 0)) ?? q.intro ?? toldBy(before.flatMap((p) => p.steps));
  if (!id) return null;
  const lines = [...DIALOGUE[chosen(s, id)]!].reverse();
  return lines.find((l) => l.who !== 'hero') ?? lines[0]!;
}

/** Ekrandaki hedef; her durumda bir şey söyler. */
export function objective(s: StoryState): Objective {
  const active = activeQuests(s), q = current(s, active);
  if (q) {
    const step = stepOf(s, q)!, have = s.count[q.id] ?? 0, count = need(step.when);
    return { quest: q.id, title: q.title, goal: step.last && have === count - 1 ? step.last : step.goal, have, need: count };
  }
  if (!active.length) return { quest: null, title: FREE_TITLE, goal: FREE_GOAL, have: 0, need: 1 };
  const places = (lang: 'tr' | 'en'): string => CHOOSE_GOAL[lang].replace('{places}', active.map((a) => REGION_NAMES[a.region][lang]).join(' · '));
  return { quest: null, title: CHOOSE_TITLE, goal: { tr: places('tr'), en: places('en') }, have: 0, need: 1 };
}
