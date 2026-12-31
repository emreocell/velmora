/** Takım oyununun göstergesi: hikâyenin göstergesi neyi okuyorsa onu odanın sözünden doldurur. */
import { MANA } from '../combat/balance';
import { readHero } from '../duel/board';
import { ROWS } from '../duel/balance';
import type { UiModel } from '../ui';
import type { Bout } from './bout';
import type { Struck } from './protocol';

/** İsabet sayısı göğüsten çıkar, boyun payı. */
const CHEST = 0.7;

export class Board {
  constructor(private readonly model: UiModel) { model.hits = []; model.maxMana = MANA.max; model.armed = true; }
  /** Benim vuruşum: sayı, hakemin söylediğidir. */
  hit(m: Struck, bout: Bout): void { const f = bout.at(m.seat); if (m.from !== bout.client.seat || !f) return; const { position: p, height, id } = f.puppet; this.model.hits!.push({ to: id, amount: m.damage, element: ROWS[m.id]!.element, strong: false, x: p.x, y: p.y + height * CHEST, z: p.z }); }
  sync(bout: Bout): void { const { model } = this, { client } = bout; readHero(model, bout); model.hp = client.hp(client.seat); model.combat = bout.fighting; }
}
