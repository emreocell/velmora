import { PARTY, PURSE } from '../birlikte/balance';
import type { Bout } from '../birlikte/bout';
import { CoopClient } from '../birlikte/client';
import type { Blow, Phase } from '../birlikte/protocol';
import { MANA } from '../combat/balance';
import type { Challenge } from './kural';
import { DOUBLE, LIGHT } from './sure';

/** İkinci koltuk ve ağ yok. Odanın evrelerini ve vuruş kesesini bu saat sürer. */
export class Solo extends CoopClient {
  time = 0;
  hits = 0;
  private bout!: Bout;
  private purse: number = PURSE.most;
  constructor(readonly round: Challenge) {
    super();
    this.kind = round.kind;
    this.gear.weapon = round.rule === 'bow' ? 'bow' : 'staff';
  }

  get ms(): number { return Math.max(0, Math.round((this.time - PARTY.count) * 1000)); }
  private change(phase: Phase): void {
    this.take({ k: 'match', phase, now: this.time, left: phase === 'count' ? PARTY.count : -1 });
  }
  begin(bout: Bout): void {
    this.bout = bout;
    const { keeper, lair, player, vitals } = bout, { rule } = this.round;
    this.time = this.hits = 0;
    this.purse = PURSE.most;
    // Yatan ejderha taç biçimindedir. Her deneme ilk candan başlar.
    const { model, foe } = lair.pack!;
    if ('crownOnly' in model) { model.crownOnly = false; model.reset(); }
    keeper.summon(this.kind); keeper.rally(1);
    this.change('count');
    player.motion.canFly = rule !== 'ground';
    if (rule === 'rush') { keeper.haste = LIGHT; foe.rally({ heft: LIGHT, might: 1 }); }
    if (rule === 'poise') model.grip = 1 / DOUBLE;
    if (rule === 'seal') vitals.grand = 1;
  }

  before(dt: number): void {
    if (!this.playing) return;
    this.time += dt;
    if (this.phase === 'count' && this.time >= PARTY.count) this.change('fight');
    if (this.phase !== 'fight') return;
    this.purse = Math.min(PURSE.most, this.purse + dt * PURSE.perSecond);
    const { vitals } = this.bout;
    if (this.round.rule === 'thirst') vitals.mana = Math.max(0, vitals.mana - MANA.perSecond * dt / DOUBLE);
    if (this.round.rule === 'spring') vitals.mana = MANA.max;
  }
  override hurt(b: Blow): void {
    if (this.phase !== 'fight' || this.purse <= 0) return;
    const { rule } = this.round;
    b.a = Math.min(b.a, PURSE.blow, this.purse);
    this.purse -= b.a;
    if ((rule === 'bow' && b.w === 'bow') || (rule === 'blend' && !b.w)) b.a *= DOUBLE;
    this.bout.keeper.take(this.seat, b); this.hits++;
  }
  after(): void {
    if (this.phase !== 'fight') return;
    if (this.bout.keeper.beaten) this.change('won');
    else if (!this.bout.player.alive) this.change('lost');
  }
}
