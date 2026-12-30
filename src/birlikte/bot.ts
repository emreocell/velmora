/** Yoldaş robot: kahramanı insan gibi yalnız tuşlarla sürer. Bilerek kusurludur; geç görür, ara sıra ıskalar, düşeni kaldırmaya koşar. */
import type { Rng, Weapon } from '../contracts';
import type { Action } from '../core/actions';
import { ROWS } from '../duel/balance';
import { ELEMENTS } from '../game/spellbook';
import { clamp, wrap } from '../player/maths';
import { PARTY } from './balance';
import type { Table } from './open';
import { SEATS } from './protocol';

/** Koruyucunun gövdesine uzaklık, m; saldırının ritmi ve basılı kalışı, sn. */
const APART: Record<Weapon, number> = { sword: 1.5, staff: 9, bow: 12 }, BEAT = 0.42, PRESS = 0.24, LOOSE = 2.5, FAR = 30;
/** Hazırlanan vuruşa bu kadar kala atılır, sn; görme payı ve iki kaçış arası. */
const DODGE = { from: 0.34, notice: 0.72, rest: 1.1 };
const SPELL = { least: 1.4, most: 3.6, tap: 0.1, hold: 0.9, holdIn: 0.3 }, SIDE = { least: 1.4, most: 4 }, TURN = 7, WANDER = 0.05;
/** Kaldırmaya bu yakınlıkta durur, m. */ const BESIDE = PARTY.reach * 0.6;
const KEYS: readonly Action[] = ['forward', 'back', 'left', 'right', 'dash', 'attack', 'interact', 'seal', ...ELEMENTS];

export class Bot {
  private readonly held = new Set<Action>();
  private time = 0;
  private side = 1;
  private sideAt = 0;
  private spellAt = 2;
  private slot = 0;
  private holding = 0;
  private restAt = 0;
  /** Bu vuruşu gördü mü; her hazırlıkta bir kez karar verilir. */ private seen: boolean | null = null;

  constructor(private readonly table: Table, private readonly rng: Rng) {}

  /** Her kareden önce bir kez. */
  step(dt: number): void {
    const { bout, game } = this.table; this.time += dt; this.held.clear();
    if (bout.fighting && bout.player.alive && bout.lair.pack) this.fight(dt); else this.holding = 0;
    for (const key of KEYS) game.input.set('script', key, this.held.has(key));
  }

  private fight(dt: number): void {
    const { bout } = this.table, { player: { position: p }, client, mates } = bout, { foe } = bout.lair.pack!;
    const fallen = SEATS.find((s) => s !== client.seat && client.stands[s]?.s === 'down');
    if (fallen !== undefined) { const { position: at } = mates.at(fallen).puppet, gap = Math.hypot(at.x - p.x, at.z - p.z); this.face(at.x, at.y, at.z, dt); if (gap > BESIDE) this.held.add('forward'); if (bout.near === fallen) this.held.add('interact'); this.evade(foe.impending, dt); return; }
    const at = foe.weakPoints[0] ?? foe.position, { vitals: { weapon } } = bout, gap = Math.hypot(foe.position.x - p.x, foe.position.z - p.z) - foe.radius, want = APART[weapon];
    this.face(at.x, at.y, at.z, dt); if (this.time > this.sideAt) { this.side = this.rng.next() < 0.5 ? -1 : 1; this.sideAt = this.time + this.rng.range(SIDE.least, SIDE.most); }
    this.held.add(this.side > 0 ? 'right' : 'left'); if (gap > want + LOOSE) this.held.add('forward'); else if (gap < want - LOOSE) this.held.add('back');
    this.evade(foe.impending, dt); if (gap > FAR) return;
    if (bout.vitals.grand >= 1) this.held.add('seal'); else if (!this.cast(dt) && this.time % BEAT < PRESS) this.held.add('attack');
  }
  private evade(left: number, _dt: number): void {
    if (left > DODGE.from) { this.seen = null; return; } this.seen ??= this.rng.next() < DODGE.notice;
    if (this.seen && this.time > this.restAt) { this.held.add('dash'); this.restAt = this.time + DODGE.rest; }
  }
  private cast(dt: number): boolean {
    if (this.holding > 0) { this.holding -= dt; if (this.holding > 0) this.held.add(ELEMENTS[this.slot]!); return true; }
    const { vitals } = this.table.bout; if (this.time < this.spellAt) return false; this.spellAt = this.time + this.rng.range(SPELL.least, SPELL.most);
    this.slot = Math.floor(this.rng.next() * ELEMENTS.length); if (vitals.cooldowns[this.slot]! > 0 || vitals.mana < ROWS[`${vitals.weapon}-${ELEMENTS[this.slot]}`]!.mana) return false;
    this.holding = this.rng.next() < SPELL.holdIn ? SPELL.hold : SPELL.tap; this.held.add(ELEMENTS[this.slot]!); return true;
  }
  private face(x: number, y: number, z: number, dt: number): void {
    const { player: { rig, position: p } } = this.table, k = Math.min(1, TURN * dt), far = Math.max(2, Math.hypot(p.x - x, p.z - z)), stray = WANDER * Math.sin(this.time * 1.7);
    this.table.game.input.turn(-wrap(Math.atan2(p.x - x, p.z - z) + stray - rig.yaw) * k, (rig.pitch - clamp(Math.atan2(y - p.y - 1.4, far), -0.7, 0.8)) * k);
  }
}
