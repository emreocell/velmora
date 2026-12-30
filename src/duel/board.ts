/** Düellonun göstergesi: hikâyenin göstergesi neyi okuyorsa onu maçtan doldurur. Rakibin canı koruyucu çubuğundadır. */
import { MANA } from '../combat/balance';
import { ELEMENTS } from '../ui/ink';
import type { UiModel } from '../ui';
import { ROWS } from './balance';
import type { Bout } from './bout';
import type { DuelClient, DuelEvents } from './client';
import type { Puppet } from './puppet';

type Struck = Parameters<NonNullable<DuelEvents['struck']>>[0];
/** İsabet sayısı rakibin göğsünden çıkar, boyun payı. */
const CHEST = 0.7;

export class Board {
  private guardian: NonNullable<UiModel['guardian']> | null = null;
  private round = -1;

  constructor(private readonly model: UiModel, private readonly client: DuelClient) { model.hits = []; model.maxMana = MANA.max; model.armed = true; }

  hit(m: Struck, foe: Puppet): void { const { position: p } = foe; this.model.hits!.push({ to: 'rakip', amount: m.damage, element: ROWS[m.id]?.element ?? null, strong: false, x: p.x, y: p.y + foe.height * CHEST, z: p.z }); }

  sync({ player, vitals, fight }: Bout): void {
    const { model, client } = this, { motion, position } = player, { view, rival } = client, { weapon } = vitals;
    model.breath = motion.breath; model.winded = motion.winded; model.hp = client.hp; model.maxHp = player.maxHp; model.mana = vitals.mana; model.weapon = weapon; model.grand = vitals.grand;
    ELEMENTS.forEach((e, i) => { model.cooldowns[i] = vitals.cooldowns[i]!; model.affordable[i] = vitals.mana >= ROWS[`${weapon}-${e}`]!.mana; });
    model.combat = view.phase === 'fight'; model.load = fight.load ?? null; model.aiming = player.rig.aiming; model.lock = fight.lock.foe ? fight.lock.mark : null;
    model.player.x = position.x; model.player.y = position.y; model.player.z = position.z; model.player.heading = -motion.yaw; model.canFly = motion.canFly; model.flying = motion.mode === 'ride';
    // Yeni turda yeni ad nesnesi: çubuk eski candan akmaz, dolu başlar.
    if (rival && (this.guardian?.name.tr !== rival.name || this.round !== view.round)) this.guardian = { ...this.guardian, name: { tr: rival.name, en: rival.name }, hp: 1 } as NonNullable<UiModel['guardian']>;
    this.round = view.round; if (this.guardian) this.guardian.hp = client.foeHp / player.maxHp; model.guardian = rival && view.phase !== 'lobby' ? this.guardian : null;
  }
}
