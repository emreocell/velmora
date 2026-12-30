/**
 * Donanım, oyunun içinde. `&an=odul&parca=sword|staff|bow|cape&kademe=2|3|4` ödül töreni; `t` törenin saniyesi.
 * `&an=sayfa` Donanım sayfası; `&an=iz&parca=sword&kademe=4` temel saldırının izleri. `&azalt=1` hareketi azaltır. `&yer=x,z,yaw` ve `oyun` sahnesinin öteki seçenekleri geçer.
 */
import type { App } from '../app';
import type { GameContext, Lab, Weapon } from '../contracts';
import { STEP } from '../core/loop';
import type { Gear } from '../game/gear';
import { QUESTS } from '../story/quests';
import { REWARDS, stepAt, type Gift, type GearTier, type Reward } from '../story/rewards';
import game from './oyun';

const PLACE = '-12,640,0', OPEN_LIMIT = 12, ENOUGH = 1500, WAIT = 4;
/** Saldırı tuşu bu aralıkla basılır, sn; yay `HOLD` kadar gerilir. */
const BEAT: Record<Weapon, { every: number; held: number }> = { sword: { every: 0.36, held: 0.1 }, staff: { every: 0.45, held: 0.1 }, bow: { every: 1.4, held: 0.9 } };

const passStep = ({ events }: GameContext, r: Reward, position: App['player']['position']): void => {
  const { when } = QUESTS.find((q) => q.id === r.quest)!.steps[stepAt(r)]!;
  if (when.on === 'talk') events.emit('story:talk', { npc: when.npc });
  else if (when.on === 'collect') events.emit('story:collect', { item: when.item });
  else if (when.on === 'region') events.emit('region:enter', { region: when.region });
  else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag });
  else events.emit('combat:death', { target: { kind: when.target, position } as never });
};

const lab: Lab = {
  duration: 60,
  async start(stage) {
    const { query } = stage, an = query.get('an') ?? 'odul', gift = (query.get('parca') ?? 'sword') as Gift, tier = Number(query.get('kademe') ?? 2);
    const wanted = REWARDS.filter((r) => r.gift === gift)[tier - 2], inner = new URLSearchParams(query);
    inner.set('an', 'serbest'); if (!inner.has('yer')) inner.set('yer', PLACE);
    if (!inner.has('adim')) inner.set('adim', an === 'odul' && wanted ? `${wanted.quest}.${stepAt(wanted)}` : 'heart.2');
    const run = await game.start({ ...stage, query: inner }), app = (window as unknown as { __oyun: App }).__oyun, { flow, player, ui } = app, { input, ctx } = app.game;
    const gear = (flow as unknown as { gear: Gear }).gear, breathe = (): Promise<void> => new Promise((next) => { setTimeout(next, WAIT); });
    // Çekim yapan makinenin hareket ayarı töreni değiştirmesin.
    ui.model.settings.reducedMotion = query.has('azalt'); ui.apply();
    void gear.settle(); if (gift === 'cape') flow.vitals.robes = tier - 1;
    for (let i = 0; i < ENOUGH && ui.titling; i++) { flow.journey.talks.length = 0; app.advance(STEP); }
    let clock = 0, drive = (): void => {};
    if (an === 'odul' && wanted) {
      passStep(ctx, wanted, player.position);
      for (let t = 0; t < OPEN_LIMIT && flow.scene?.kind !== 'award'; t += STEP) { flow.journey.talks.length = 0; app.advance(STEP); await breathe(); }
    } else if (an === 'sayfa') { ui.go('pause'); app.advance(STEP); ui.go('gear'); }
    else if (gift !== 'cape') {
      const { every, held } = BEAT[gift];
      flow.vitals.tiers[gift] = flow.vitals.worn[gift] = tier as GearTier; flow.vitals.weapon = gift; player.hold(gift);
      await (player.body as { rank?(w: Weapon, t: GearTier): Promise<void> }).rank?.(gift, tier as GearTier);
      drive = () => input.set('script', 'attack', clock % every < held);
    }
    return {
      update: (dt) => { clock += dt; if (dt > 0) { drive(); app.advance(dt); } },
      // Sahne açılırken geçen birkaç kare geri alınmaz.
      reset: () => {},
      render: () => (run as unknown as { render(): void }).render(),
    } as Awaited<ReturnType<Lab['start']>>;
  },
};
export default lab;
