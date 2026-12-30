/** Birlikte dövüşün göstergesi: hikâyenin göstergesi neyi okuyorsa onu doldurur. Koruyucunun canı ortak, kahramanınki benimdir. */
import { MANA } from '../combat/balance';
import type { GameContext } from '../contracts';
import { readHero } from '../duel/board';
import { guardianName } from '../game/foe';
import { STAGES, weakOf } from '../game/foes';
import type { UiModel } from '../ui';
import type { Bout } from './bout';
import { WORDS } from './ui/text';

type HitMark = NonNullable<UiModel['hits']>[number];
/** Bir karede en çok bu kadar isabet sayısı yazılır. */
const HITS = 24;

export class Board {
  private guardian: NonNullable<UiModel['guardian']> | null = null;
  private prompt: UiModel['prompt'] = null;
  private near = -1;
  private readonly spare: HitMark[] = Array.from({ length: HITS }, () => ({ to: '', amount: 0, element: null, strong: false, x: 0, y: 0, z: 0 }));
  private readonly stop: () => void;

  constructor(private readonly model: UiModel, ctx: GameContext, private readonly bout: Bout) {
    const hits: HitMark[] = model.hits = []; model.maxMana = MANA.max; model.armed = true;
    // Koruyucunun canını oda düşürür; sayı bu ekranın vuruşudur, hemen yazılır.
    this.stop = ctx.events.on('combat:hit', ({ target, damage: d }) => {
      const mark = this.spare[hits.length]; if (!mark || target !== bout.lair.pack?.foe || d.source !== 'player' || !bout.fighting) return;
      mark.to = target.id; mark.amount = d.amount; mark.element = d.element; mark.strong = d.element !== null && d.element === weakOf(target); mark.x = d.point.x; mark.y = d.point.y; mark.z = d.point.z; hits.push(mark);
    });
  }
  /** Yeni dövüş: çubuk eski candan akmaz, dolu başlar. */
  fresh(): void { this.guardian = null; }
  sync(): void {
    const { model, bout } = this, { client, lair: { pack }, player } = bout; readHero(model, bout); model.hp = player.hp; model.combat = bout.fighting;
    if (pack && client.playing) { const { foe } = pack, g = this.guardian ??= { name: { ...guardianName(foe.kind)! }, hp: 1, x: 0, z: 0 } as NonNullable<UiModel['guardian']>; g.hp = foe.hp / foe.maxHp; g.x = foe.position.x; g.z = foe.position.z; g.stages = STAGES[foe.kind]; g.poise = foe.poise; }
    model.guardian = client.playing ? this.guardian : null;
    if (bout.near !== this.near) { this.near = bout.near; this.prompt = this.near === -1 ? null : { kind: 'take', text: WORDS.lift, name: client.crew[this.near]?.name ?? '' }; } model.prompt = this.prompt;
  }
  dispose(): void { this.stop(); }
}
