/** Betikli oyuncu: sınamada ve labda gerçek kahramanı tuşlarla oynatır. Oyunda kullanılmaz. */
import type { Rng } from '../contracts';
import type { Action } from '../core/actions';
import type { Table } from './open';

/** Vuruşa girdiği uzaklık (m), basılı ve boş süreler (sn), elementli büyüler arası (sn). */
const NEAR = 9, TAP = 0.08, BEAT = 0.75, SPELL = { least: 2.2, most: 4 };
const SPELLS = ['fire', 'frost', 'wind', 'storm'] as const satisfies readonly Action[], KEYS = ['forward', 'attack', ...SPELLS] as const satisfies readonly Action[];
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class Pilot {
  private time = 0; private beatAt = 0; private spellAt = 1.5; private spell: Action = 'fire'; private until = 0; private key: Action = 'attack';
  constructor(private readonly table: Table, private readonly rng: Rng) {}

  step(dt: number): void {
    this.time += dt; const { game: { input }, player, bout } = this.table, { client } = bout, seal = client.plan.kind === 'muhur';
    let best: { x: number; z: number } | null = null, least = Infinity;
    for (const f of bout.figures) { if (f.seat < 0 || f.mate || !f.puppet.alive) continue; const { x, z } = f.puppet.position, far = Math.hypot(x - player.position.x, z - player.position.z); if (far < least) { least = far; best = { x, z }; } }
    const on = bout.fighting && player.alive, home = Math.hypot(player.position.x, player.position.z), goal = seal && home > 3 ? { x: 0, z: 0 } : best; for (const k of KEYS) input.set('script', k, false); if (!on || !goal) return;
    const look = seal && least < NEAR * 2 && best && home <= 3 ? best : goal, want = Math.atan2(player.position.x - look.x, player.position.z - look.z), { rig } = player; rig.yaw += wrap(want - rig.yaw) * Math.min(1, dt * 8); rig.pitch *= Math.exp(-dt * 4);
    input.set('script', 'forward', goal !== best || least > NEAR);
    if (least < NEAR * 1.6 && this.time >= this.beatAt) { if (this.time >= this.spellAt) { this.spell = SPELLS[Math.floor(this.rng.next() * SPELLS.length)]!; this.key = this.spell; this.spellAt = this.time + this.rng.range(SPELL.least, SPELL.most); } else this.key = 'attack'; this.until = this.time + TAP; this.beatAt = this.time + BEAT; }
    if (this.time < this.until) input.set('script', this.key, true);
  }
}
