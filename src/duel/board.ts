/** Düellonun göstergesi: hikâyenin göstergesi neyi okuyorsa onu maçtan doldurur. Rakibin canı koruyucu çubuğundadır. */
import { MANA, WEAPONS } from '../combat/balance';
import type { Fight } from '../game/fight';
import type { Vitals } from '../game/vitals';
import type { Player } from '../player';
import { ELEMENTS } from '../ui/ink';
import type { UiModel } from '../ui';
import { ROWS } from './balance';
import type { Bout } from './bout';
import type { DuelClient, DuelEvents } from './client';
import type { Puppet } from './puppet';

type Struck = Parameters<NonNullable<DuelEvents['struck']>>[0];
/** İsabet sayısı rakibin göğsünden çıkar, boyun payı. */
const CHEST = 0.7;
const costs = Object.fromEntries(WEAPONS.map(w => [w, ELEMENTS.map(e => ROWS[`${w}-${e}`]!.mana)]));

/** Kahramanın kendi değerleri; oda oyunlarının hepsinde aynı okunur. */
export function readHero(model: UiModel, { player, vitals, fight }: { player: Player; vitals: Vitals; fight: Fight }): void {
  const { motion, position } = player, { weapon } = vitals;
  model.breath = motion.breath; model.winded = motion.winded; model.maxHp = player.maxHp; model.mana = vitals.mana; model.weapon = weapon; model.grand = vitals.grand;
  const mana = costs[weapon]!;
  for (let i = 0; i < mana.length; i++) { model.cooldowns[i] = vitals.cooldowns[i]!; model.affordable[i] = vitals.mana >= mana[i]!; }
  model.load = fight.load ?? null; model.aiming = player.rig.aiming; model.lock = fight.lock.foe ? fight.lock.mark : null;
  model.player.x = position.x; model.player.y = position.y; model.player.z = position.z; model.player.heading = -motion.yaw; model.canFly = motion.canFly; model.flying = motion.mode === 'ride';
}

export class Board {
  private guardian: NonNullable<UiModel['guardian']> | null = null;
  private round = -1;

  constructor(private readonly model: UiModel, private readonly client: DuelClient) { model.hits = []; model.maxMana = MANA.max; model.armed = true; }

  hit(m: Struck, foe: Puppet): void { const { position: p } = foe; this.model.hits!.push({ to: 'rakip', amount: m.damage, element: ROWS[m.id]?.element ?? null, strong: false, x: p.x, y: p.y + foe.height * CHEST, z: p.z }); }

  sync(bout: Bout): void {
    const { model, client } = this, { player } = bout, { view, rival } = client; readHero(model, bout); model.hp = client.hp; model.combat = view.phase === 'fight';
    // İzleyenin canı, manası ve silahı yoktur: gösterge çekilir, iki oyuncuyu üstteki çizgi söyler.
    model.quiet = client.watching; if (client.watching) { model.guardian = null; return; }
    // Yeni turda yeni ad nesnesi: çubuk eski candan akmaz, dolu başlar.
    if (rival && (this.guardian?.name.tr !== rival.name || this.round !== view.round)) this.guardian = { ...this.guardian, name: { tr: rival.name, en: rival.name }, hp: 1 } as NonNullable<UiModel['guardian']>;
    this.round = view.round; if (this.guardian) this.guardian.hp = client.foeHp / player.maxHp; model.guardian = rival && view.phase !== 'lobby' ? this.guardian : null;
  }
}
