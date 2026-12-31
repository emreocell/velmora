import type { EventBus, Localized, RegionId } from '../contracts';
import { CHOICES, LETTERS, type Choice, type LetterId } from '../story/choices';
import { DIALOGUE } from '../story/dialogue';
import { LORE } from '../story/lore';
import { activeQuests, advance, initialState, isDone, unanswered } from '../story/machine';
import { migrated } from '../story/migrate';
import { QUESTS } from '../story/quests';
import { SIGNALS, type Cue, type Dialogue, type LineId, type Quest, type QuestId, type StoryEvent, type StoryState, type Trigger } from '../story/types';

export interface Talk { lines: Dialogue; /** Oyunu durdurmaz, kendi kendine geçer. */ murmur: boolean; /** Oyuncunun yaptığına karşılıktır, başlığı beklemez. */ reply?: boolean; /** Ayaküstü söz: söyleyen kişi. Ondan uzaklaşınca söz biter. */ near?: string; /** Son satırda sorulan; cevapsız kapanmaz. */ choice?: Choice; /** Okunan mektup: kâğıt üstünde durur. */ letter?: LetterId }
/** Adımın kimlik hâli: hangi görev, kaçıncı adım, ne bekliyor. */
export interface Need { quest: Quest; step: number; when: Trigger; have: number; count: number }

/** Hikâye yürütücü: oyun olaylarını saf makineye verir, dönen işaretleri sıraya dizer. */
export class Journey {
  state: StoryState = initialState();
  /** Bekleyen konuşma ve mırıldanmalar; ilki ekrandadır. */ readonly talks: Talk[] = [];
  /** Her ilerlemede artar; dünya bunu görünce yeniden dizilir. */ version = 0;
  private readonly stops: (() => void)[];
  private counted: StoryState | null = null;
  private list: Need[] = [];

  constructor(private readonly events: EventBus) {
    this.stops = [
      events.on('story:talk', ({ npc }) => this.tell({ on: 'talk', npc })),
      events.on('story:collect', ({ item }) => this.tell({ on: 'collect', item })),
      events.on('story:flag', ({ flag }) => { if (flag in SIGNALS && !this.has(flag)) this.tell({ on: 'flag', flag: flag as keyof typeof SIGNALS }); }),
      events.on('combat:death', ({ target }) => { if (target.kind) this.tell({ on: 'defeat', target: target.kind }); }),
      events.on('region:enter', ({ region }) => this.tell({ on: 'region', region })),
    ];
  }

  has(flag: string): boolean { return (this.state.flags as string[]).includes(flag); }
  done(id: QuestId): boolean { return isDone(this.state, id); }
  /** Bekleyen adımlar; durum değişmedikçe aynı liste. */
  get needs(): readonly Need[] {
    if (this.counted !== this.state) { this.counted = this.state; this.list = activeQuests(this.state).map((q) => this.needOf(q)); }
    return this.list;
  }
  /** Bu olayı bekleyen adım. */
  waiting(on: Trigger['on'], id?: string): Need | undefined {
    return this.needs.find(({ when }) => when.on === on && (id === undefined || targetOf(when) === id));
  }
  get lines(): LineId[] { return this.state.flags.filter((f) => f.startsWith('line.')).map((f) => f.slice('line.'.length) as LineId); }

  /** Konuşma bitti: sıradaki gelir. Seçimli konuşma yalnız bir seçenekle biter. */
  next(talk: Talk, option?: string): void {
    if (this.talks[0] !== talk) return;
    if (talk.choice && !talk.choice.options.some((o) => o.id === option)) return;
    this.talks.shift();
    if (talk.choice) this.tell({ on: 'choose', choice: talk.choice.id, option: option! });
  }
  get talk(): Talk | null { return this.talks[0] ?? null; }
  /** Bu kişinin ayaküstü sözü sürüyor. */
  heard(npc: string): boolean { return this.talks.some((t) => t.near === npc); }
  /** Oyuncuyu durduran bir konuşma sürüyor ya da sırada. */
  get blocking(): boolean { return this.talks.some((t) => !t.murmur); }

  restore(state: StoryState): void {
    this.state = migrated({ ...initialState(), ...state });
    this.talks.length = 0;
    this.version++;
    this.play(unanswered(this.state));
  }
  dispose(): void { for (const stop of this.stops) stop(); }

  private needOf(quest: Quest): Need {
    const step = this.state.step[quest.id] ?? 0, { when } = quest.steps[step]!;
    return { quest, step, when, have: this.state.count[quest.id] ?? 0, count: 'count' in when ? when.count ?? 1 : 1 };
  }
  private tell(event: StoryEvent): void {
    const waited = this.needs, { state, cues } = advance(this.state, event);
    this.state = state;
    this.version++;
    for (const { quest: { id }, step } of waited) if (isDone(state, id) || (state.step[id] ?? 0) > step) this.events.emit('story:step', { step: `${id}.${step}` });
    this.play(cues);
  }
  private play(cues: readonly Cue[]): void {
    for (const c of cues) {
      if (c.type === 'dialogue') this.say(DIALOGUE[c.id]!, false, LETTERS.find((l) => l === c.id));
      else if (c.type === 'choice') this.talks.filter((t) => !t.murmur).at(-1)!.choice = CHOICES[c.id];
      else if (c.type === 'murmur') this.say(DIALOGUE[c.id]!, true);
      else if (c.type === 'bark') this.reply(c.npc, c.text);
      // Taştaki yazıyı kahraman okur.
      else if (c.type === 'lore') this.say(LORE.find((l) => l.id === c.id)!.lines.map((text) => ({ who: 'hero', text })), true);
      else if (c.type === 'flag') this.events.emit('story:flag', { flag: c.flag });
    }
  }
  /** Oyuncunun yaptığına hemen karşılık: mırıldanma arkaya kayar, önceki kişinin yarım sözü düşer. */
  reply(who: string, text: Localized): void {
    const waiting = this.talks.filter((t) => !t.near), at = waiting.findIndex((t) => t.murmur);
    waiting.splice(at < 0 ? waiting.length : at, 0, { lines: [{ who, text }], murmur: true, reply: true, ...(who !== 'hero' && { near: who }) });
    this.talks.splice(0, this.talks.length, ...waiting);
  }
  private say(lines: Dialogue, murmur: boolean, letter?: LetterId): void {
    // Asıl konuşma, araya giren mırıldanmayı keser ve öne geçer.
    if (murmur) { this.talks.push({ lines, murmur }); return; }
    if (this.talks[0]?.murmur) this.talks.shift();
    const after = this.talks.findIndex((t) => t.murmur);
    this.talks.splice(after < 0 ? this.talks.length : after, 0, { lines, murmur, ...(letter && { letter }) });
  }
}

export const targetOf = (w: Trigger): string => (w.on === 'region' ? w.region : w.on === 'talk' ? w.npc : w.on === 'defeat' ? w.target : w.on === 'collect' ? w.item : w.flag);

/** Usta nerede: ilk görevde yol kıyısındaki ot tarhında bekler, gök yırtılınca kaybolur, ejderha sakinleşince yanında bulunur, gök tamamlanınca evine döner. */
export function odaAt(s: StoryState): { region: RegionId; spot: string } | 'home' | null {
  if (s.flags.includes('sky.complete')) return 'home';
  if (!s.flags.includes('sky.torn')) return { region: 'goldenfield', spot: 'herb-bed' };
  return QUESTS.find((q) => q.id === 'heart')!.steps.findIndex((st) => st.when.on === 'talk' && st.when.npc === 'oda') <= (s.step.heart ?? 0) ? { region: 'ashcrown', spot: 'dragon-side' } : null;
}

const HALF_SKY = 0.5, PER_LINE = 0.12;
/** Son çizginin başladığı doluluk. */
export const BEFORE_LAST = HALF_SKY + 3 * PER_LINE;
/** Gök mührünün tamamlanması. Yırtılmadan önce ve finalden sonra bütündür. */
export function sealOf(s: StoryState): number {
  if (!s.flags.includes('sky.torn') || s.flags.includes('sky.complete')) return 1;
  return HALF_SKY + PER_LINE * s.flags.filter((f) => f.startsWith('line.')).length;
}
