/** Robotun kanadı: adalar arasında uçar, boşluğa bakan adımı atmaz, düşerken asasına biner. Yalnız gökte kurulu arenada iş görür. */
import type { Rng } from '../../contracts';
import type { Action } from '../../core/actions';
import { clamp, wrap } from '../../player/maths';
import type { Table } from '../open';
import type { Triple } from '../protocol';
import type { Guide } from './guide';
import { refuge, share, type Isle, type Sky } from './isles';

/** Ada değiştirme arası, rakibi görmeden ya da başka adada beklenen süre ve bir geçişin en uzunu, sn. */
/** Yola çıkmaya yeten soluk; `low` altında, adadan alçakta kalınmışsa `deep` altında rüzgâra uğranır, dolunca ayrılır. */
const BREATH = { least: 0.45, low: 0.4, deep: 0.75, full: 0.92, reach: 20 };
const TIMES = { least: 26, most: 48, apart: 2.2, trip: 7 };
/** Adanın üstünde inişe geçilen yükseklik, tırmanışın payı, inilen yerin adadaki payı, gidilen adanın en uzağı, yükselmeden girilmeyen uzaklık ve rüzgâra uğramaya değen yol, m. */
const PATH = { over: 3.4, climb: 1.6, near: 0.62, reach: 34, close: 9, stop: 15 };
/** Ayağın altında bu kadar boşluk varsa düşülüyordur, m; kalkışta tuşun ritmi. */
/** Sütunun içi (m) ve orada tutulan hız (m/s). */
const INSIDE = 2.4, SLOW = 6;
const DROP = 2.6, BEAT = 25, TURN = 7, STRIDE = 2.4;
const MOVES: readonly (readonly [Action, number, number])[] = [['forward', 1, 0], ['back', -1, 0], ['right', 0, 1], ['left', 0, -1]];

export class Wings {
  private goal: { x: number; y: number; z: number } | null = null;
  /** Soluklanmak için girilen sütun. */ private wind: { x: number; y: number; z: number } | null = null;
  private time = 0;
  private until = 0;
  private roamAt: number;
  private apart = 0;
  private readonly here: Triple = [0, 0, 0];
  constructor(private readonly table: Table, private readonly rng: Rng) { this.roamAt = rng.range(TIMES.least * 0.5, TIMES.most); }

  get busy(): boolean { return this.goal !== null; }
  private get sky(): Sky | undefined { return this.table.bout.plan.field.sky; }
  private isle(p: { x: number; z: number }): Isle | undefined { return this.sky?.isles.find((s) => share(s, p.x, p.z) < 1); }
  /** Dalınabilir mi: altında ada var. Yer arenasında hep evet. */
  over(p: { x: number; z: number }): boolean { const { position } = this.table.bout.player, mine = this.isle(position); return !this.sky || (this.isle(p) !== undefined && mine !== undefined && position.y > mine.y); }
  /** En yakın adaya in. */
  land(): void { const { sky } = this, { x, z } = this.table.bout.player.position; if (sky) this.go(refuge(sky, x, z)); }
  private go(to: { x: number; y: number; z: number }): void { this.goal = to; this.until = this.time + TIMES.trip; }

  /** Geçiş sürüyorsa tuşları o sürer. */
  step(dt: number, clear: boolean, idle: boolean, held: Set<Action>): boolean {
    const { sky } = this; if (!sky) return false; this.time += dt;
    const { player, foe } = this.table.bout, { position: p, motion } = player, mine = this.isle(p), his = this.isle(foe.position), riding = motion.mode === 'ride';
    if (motion.carried) { this.goal = null; return true; }
    if (!this.goal) {
      if (motion.mode === 'air' && motion.plunging === null && motion.vel.y < 0 && (!mine || p.y < mine.y - DROP)) this.land();
      this.apart = his && his !== mine ? this.apart + dt * (clear ? 0.4 : 1) : 0;
      const fit = motion.breath > BREATH.least;
      if (!this.goal && fit && idle && !riding && his && this.apart > TIMES.apart) this.go(this.beside(his, p));
      if (!this.goal && fit && idle && !riding && motion.canFly && this.time > this.roamAt) { this.roamAt = this.time + this.rng.range(TIMES.least, TIMES.most); const near = sky.isles.filter((s) => s !== mine && Math.hypot(s.x - p.x, s.z - p.z) < PATH.reach); if (near.length) this.go(this.beside(near[Math.floor(this.rng.next() * near.length)]!, p)); }
      if (!this.goal) return false;
    }
    this.travel(dt, held, riding, mine); return true;
  }
  private beside(s: Isle, from: { x: number; z: number }): { x: number; y: number; z: number } { const far = Math.hypot(from.x - s.x, from.z - s.z) || 1, k = (s.r * PATH.near) / far; return { x: s.x + (from.x - s.x) * k, y: s.y, z: s.z + (from.z - s.z) * k }; }

  private travel(dt: number, held: Set<Action>, riding: boolean, mine: Isle | undefined): void {
    const { player } = this.table.bout, { breath } = player.motion; if (!riding || breath > BREATH.full) this.wind = null; else if (!this.wind && (player.position.y < this.goal!.y - DROP ? breath < BREATH.deep : breath < BREATH.low && Math.hypot(this.goal!.x - player.position.x, this.goal!.z - player.position.z) > PATH.stop)) this.wind = this.draught(player.position);
    const { sky } = this, goal = this.wind ?? this.goal!, { position: p, motion, rig } = player, x = goal.x - p.x, z = goal.z - p.z, far = Math.hypot(x, z), rise = goal.y + PATH.over - p.y;
    if (this.wind) this.until += dt / 2; if (this.time > this.until || (motion.grounded && far < PATH.over)) { this.goal = null; this.apart = 0; return; }
    const above = p.y > goal.y - 0.5, k = Math.min(1, TURN * dt); this.table.game.input.turn(-wrap(Math.atan2(-x, -z) - rig.yaw) * k, (rig.pitch - clamp(Math.atan2(rise, Math.max(4, far)), -0.5, 0.6)) * k);
    if (!riding) { if (Math.sin(this.time * BEAT) > 0) held.add('jump'); if (!motion.grounded && !mine) held.add('forward'); return; }
    if (this.wind) { if (far > INSIDE) held.add('forward'); else if (motion.flatSpeed > SLOW) held.add('back'); if (p.y < sky!.isles[0]!.y + PATH.over * 3) held.add('jump'); return; }
    // Adanın altındaysa önce kıyının dışında yükselir.
    if (far < PATH.over && above) { held.add('descend'); if (far > 1.2) held.add('forward'); return; }
    if (above || far > PATH.close) held.add('forward'); else if (mine) held.add('back'); if (rise > PATH.climb) held.add('jump');
  }

  private draught(p: { x: number; y: number; z: number }): { x: number; y: number; z: number } | null {
    let best = null, least = BREATH.reach; for (const w of this.sky!.winds) { const far = Math.hypot(w.x - p.x, w.z - p.z); if (far < least) { least = far; best = { x: w.x, y: p.y, z: w.z }; } } return best;
  }

  /** Boşluğa götüren adım ve atılış tutulur. */
  careful(held: Set<Action>, guide: Guide | null): void {
    const { player } = this.table.bout; if (!this.sky || !guide || !player.motion.grounded) return; const { yaw } = player.rig, { here } = this, { x, y, z } = player.position; here[0] = x; here[1] = y; here[2] = z;
    let ahead = 0, side = 0; for (const [key, a, s] of MOVES) if (held.has(key)) { ahead += a; side += s; }
    if (ahead === 0 && side === 0) { if (held.has('dash')) ahead = 1; else return; }
    const u = -Math.sin(yaw) * ahead + Math.cos(yaw) * side, v = -Math.cos(yaw) * ahead - Math.sin(yaw) * side; if (guide.free(here, Math.atan2(v, u), held.has('dash') ? STRIDE * 2.6 : STRIDE)) return;
    for (const [key] of MOVES) held.delete(key); held.delete('dash'); held.delete('jump');
  }
}
