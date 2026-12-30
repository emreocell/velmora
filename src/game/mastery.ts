/** Ustalığın oyundaki yüzü: savaş olaylarını dinler, elementleri güçlendirir, basamak anını oynatır, kayda girer. Kuralın kendisi `combat/mastery`dedir. */
import type { Act } from '../combat/act';
import { HELD, SPELLS, isHeld, type Row } from '../combat/balance';
import { HOLD_RANK, Mastery, inherited, type MasterySave, type Rank } from '../combat/mastery';
import type { Combatant, Element, GameContext } from '../contracts';
import type { Player } from '../player';
import { isDone } from '../story/machine';
import { QUESTS } from '../story/quests';
import type { StoryState } from '../story/types';
import { guardianName, type Foe } from './foe';
import { risen } from './risen';
import { ELEMENTS } from './spellbook';
import type { Vitals } from './vitals';

type Four<T> = [T, T, T, T];
/** Arayüzün okuduğu: elementler ateş, buz, rüzgâr, yıldırım sırasındadır. */
export interface MasteryView { ranks: Four<Rank>; /** Basamağın içindeki yol, 0..1. */ shares: Four<number>; /** Yeni açılan basamak; satırı okunana dek durur. */ rise: { slot: number; rank: Rank } | null }
export interface MasteryHost { ctx: GameContext; player: Player; vitals: Vitals; view: { mastery?: MasteryView } }

/** Bir atış en çok bu kadar düşmandan öğretir; basılı büyü mana ettiği kadar çok öğretir. */
const TARGETS = 3, HELD_WORTH = [1, 2, 3] as const;
/** Tepkime ancak bu uzaklıkta düşman varsa öğretir, m. */
const WITNESS = 9;
/** Basamak satırının ekranda kalışı, sn. */
const READ = 3;
/** Yatıştırılan her koruyucu dünyadaki düşmanları bu kadar dayanıklı yapar: güçlenen oyuncunun önü boş kalmaz. */
const GRIT = 0.05;
const near: Combatant[] = [];
const rowOf = (id: string): Row | undefined => (isHeld(id) ? HELD[id] : (SPELLS as Record<string, Row>)[id]);

/** Hikâyenin durumundan yatıştırılmış koruyucular; ustalıktan önceki kayıt bununla başlar. */
export const calmedIn = (state: StoryState): string[] =>
  QUESTS.flatMap((quest) => quest.steps.flatMap(({ when }, step) => (when.on === 'defeat' && guardianName(when.target) && (isDone(state, quest.id) || (state.step[quest.id] ?? 0) > step) ? [when.target] : [])));

export class Craft {
  readonly mastery = new Mastery((element, rank) => this.queue.push({ element, rank }));
  private readonly queue: { element: Element; rank: Rank }[] = [];
  private readonly live: Act[] = [];
  private readonly view: MasteryView = { ranks: [1, 1, 1, 1], shares: [0, 0, 0, 0], rise: null };
  /** Elementin son atışının değdikleri; aynı atış aynı düşmandan bir kez öğretir. */
  private readonly struck: Record<Element, Set<Combatant>> = { fire: new Set(), frost: new Set(), wind: new Set(), storm: new Set() };
  private readonly worth: Record<Element, number> = { fire: 1, frost: 1, wind: 1, storm: 1 };
  private reading = 0;
  private readonly stops: (() => void)[];

  constructor(private readonly host: MasteryHost) {
    const { events, combat } = host.ctx, { mastery } = this; host.view.mastery = this.view;
    this.stops = [
      events.on('spell:cast', ({ id }) => { const element = rowOf(id)?.element; if (!element) return; this.struck[element as Element].clear(); this.worth[element as Element] = HELD_WORTH[isHeld(id) ? (Number(id.at(-1)) as 1 | 2) : 0]; }),
      events.on('combat:hit', ({ target, damage: { source, weapon, element } }) => {
        if (source !== 'player' || !weapon || !element || target.team !== 'enemy') return;
        const struck = this.struck[element]; if (struck.has(target) || struck.size >= TARGETS) return;
        struck.add(target); mastery.hit(element, (target as Partial<Foe>).kind ?? target.id, this.worth[element]);
      }),
      events.on('reaction', ({ a, b, point }) => { if (combat.query(point, WITNESS, 'enemy', near).length) mastery.react(a, b); }),
      events.on('guardian:end', ({ kind, won }) => { if (won) mastery.calm(kind); this.toughen(); }),
      // Olay sözleşmeye tekrar dövüşleriyle girecek; o güne dek kimse yayınlamaz. İkinci yazım sözleşmenin düzenidir.
      ...['guardian.again', 'guardian:again'].map((id) => events.on(id as 'guardian:start', ({ kind }) => mastery.repeat(kind))),
    ];
  }

  rank(element: Element): Rank { return this.mastery.rank(element); }
  /** Basılı tutmak bir elementte açıldı. */
  get holds(): boolean { return ELEMENTS.some((e) => this.rank(e) >= HOLD_RANK[1]); }

  /** Kayıt: ustalık yoksa ilerlenen hikâyeden türer. */
  restore(kept: MasterySave | undefined, story: StoryState): void { this.quiet(); this.mastery.restore(kept ?? inherited(calmedIn(story))); this.toughen(); this.publish(); }
  save(): MasterySave { return this.mastery.save(); }
  clear(): void { this.quiet(); this.mastery.clear(); this.toughen(); this.publish(); }

  /** Büyülerle aynı saatte: mühür ağır çekimde de tam süresinde söner. */
  early(realDt: number): void {
    for (const a of this.live) a.update(realDt);
    for (let i = this.live.length; i--;) if (this.live[i]!.done) this.live.splice(i, 1);
    if (this.view.rise && (this.reading -= realDt) <= 0) this.view.rise = null;
    if (!this.view.rise && this.queue.length) this.show(this.queue.shift()!);
  }
  publish(): void { const { ranks, shares } = this.view; ELEMENTS.forEach((e, i) => { ranks[i] = this.rank(e); shares[i] = this.mastery.share(e); }); }
  dispose(): void { for (const stop of this.stops) stop(); this.quiet(); }

  private show({ element, rank }: { element: Element; rank: Rank }): void {
    const { ctx, player } = this.host;
    this.view.rise = { slot: ELEMENTS.indexOf(element), rank }; this.reading = READ;
    this.live.push(risen(ctx, player, element, rank));
    ctx.audio.play('seal_close', { at: player.position, gain: 1, rate: 0.94 + rank * 0.06 });
  }
  private toughen(): void { this.host.vitals.grit = 1 + GRIT * this.mastery.wins; }
  private quiet(): void { for (const a of this.live) a.dispose(); this.live.length = this.queue.length = 0; this.view.rise = null; for (const e of ELEMENTS) this.struck[e].clear(); }
}
