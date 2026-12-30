/** Ayna: konuğun ekranındaki koruyucu. Hamleyi ev sahibinden alır, burada baştan sona kendi oynatır; yeri ve canı seyrek hâllerle düzelir. */
import { MathUtils, Vector3 } from 'three';
import type { Combatant, Damage } from '../contracts';
import type { Lead } from '../creatures/koruyucu/bond';
import type { Tie } from '../game/guardian';
import { GUARD_EVERY } from './balance';
import type { Pack } from './keeper';
import type { Act, Erupt, Guard } from './protocol';

/** Geriden izleme: hâl aralığının üstüne pay, en az ve en çok, sn; hazırlık kısalmasın diye hamle de bu kadar geriden başlar. */
const LAG = { margin: 0.02, least: 0.09, most: 0.4, rise: 0.5, fall: 0.04, forget: 0.03 };
/** Hamlenin saati tutmazsa hızı bu kadar oynar; bundan büyük fark atlanır, sn. */
const PACE = { pull: 3, least: 0.75, most: 1.3, skip: 0.6 };
/** Duyulmamış hamle bu kadar beklenir, sn: yeni dönen de süren hamleyi yakalar. */
const ASTRAY = 0.35;
/** Sekme uyuduysa bundan eski hamleler oynanmaz, sn. */
const STALE = 1.5;
const KEEP = 24, ALMOST_DEAD = 0.001;
const { clamp, lerp } = MathUtils;
const turned = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class Mirror implements Tie {
  readonly lead: Lead = { position: new Vector3(), velocity: new Vector3(), target: new Vector3(), yaw: 0 };
  readonly haste = 1;
  /** Bakılan koltuk ve ikinci hedef. */ who = -1;
  second = -1;
  private pack: Pack | null = null;
  private lag = 0.15;
  private want = 0.15;
  private at = 0;
  private astray = 0;
  private placed = false;
  private readonly guards: Guard[] = [];
  private readonly acts: Act[] = [];
  private readonly rifts: Erupt[] = [];
  private readonly spot = new Vector3();
  private readonly drift = new Vector3();

  constructor(readonly crowd: readonly (Combatant | undefined)[], readonly struck: (d: Damage) => void) {}

  own(pack: Pack): void { this.pack = pack; pack.foe.join(this); this.guards.length = this.acts.length = this.rifts.length = 0; this.at = this.astray = 0; this.placed = false; this.who = this.second = -1; const { lead } = this, { position, yaw } = pack.model; lead.position.copy(position); lead.target.copy(position); lead.velocity.set(0, 0, 0); lead.yaw = yaw; }
  /** Şu an kaç saniye geriden oynatılıyor. */ get behind(): number { return this.lag; }

  /** `now` oda saati. */
  hear(g: Guard, now: number): void {
    const { guards } = this; if (guards.length && g.t <= guards.at(-1)!.t) return;
    guards.push(g); if (guards.length > KEEP) guards.shift();
    const late = clamp(now - g.t + GUARD_EVERY + LAG.margin, LAG.least, LAG.most); this.want = late > this.want ? late : lerp(this.want, late, LAG.forget);
  }
  /** Hamlenin duyurusu aynı zamanda bir hâldir. */
  act(a: Act): void { this.acts.push(a); this.guards.push(a); }
  erupt(e: Erupt): void { this.rifts.push(e); }

  /** Koruyucu yürümeden önce, her karede. */
  step(dt: number, now: number): void {
    const { model } = this.pack ?? {}; if (!model) return;
    this.lag += clamp(this.want - this.lag, -LAG.fall * dt, LAG.rise * dt); this.at = Math.max(this.at, now - this.lag);
    while (this.acts.length && this.acts[0]!.t <= this.at) { const a = this.acts.shift()!; if (this.at - a.t < STALE || !this.acts.length) this.begin(a); }
    while (this.rifts.length && this.rifts[0]!.t <= this.at) { const r = this.rifts.shift()!; if (this.at - r.t < STALE) model.quake({ at: this.spot.fromArray(r.p), drift: this.drift.set(r.drift[0], 0, r.drift[1]), n: r.n, tall: r.tall, turn: r.turn }); }
    this.follow(dt);
  }
  private begin(a: Act): void {
    const { model } = this.pack!; this.who = a.who; this.second = a.mate; this.lead.target.fromArray(a.g); this.astray = 0;
    model.mend(a.parts); model.follow(a); model.elapsed = Math.min(this.at - a.t, model.elapsed + PACE.skip); if (a.clip !== 'calm') model.hp = Math.max(ALMOST_DEAD, a.hp);
  }
  private follow(dt: number): void {
    const { guards, lead, at } = this, { model } = this.pack!; if (!guards.length) return;
    let i = guards.length - 1; while (i > 0 && guards[i]!.t > at) i--;
    const a = guards[i]!, b = guards[i + 1] ?? a, k = b === a ? 0 : clamp((at - a.t) / (b.t - a.t), 0, 1);
    lead.position.set(lerp(a.p[0], b.p[0], k), lerp(a.p[1], b.p[1], k), lerp(a.p[2], b.p[2], k)); lead.yaw = turned(a.yaw, b.yaw, k); lead.velocity.set(lerp(a.v[0], b.v[0], k), 0, lerp(a.v[1], b.v[1], k));
    if (!this.placed) { this.placed = true; model.position.copy(lead.position); model.yaw = lead.yaw; }
    if (a.clip !== model.clip) { model.speed = 1; if (at > a.t) this.astray += dt; if (this.astray > ASTRAY) this.rescue(a); return; }
    this.astray = 0; if (a.clip === 'calm') return;
    // Aynı hamlenin iki hâli arasında hedef de yürür.
    if (b.clip === a.clip && b.e >= a.e) lead.target.set(lerp(a.g[0], b.g[0], k), lerp(a.g[1], b.g[1], k), lerp(a.g[2], b.g[2], k));
    this.who = a.who; this.second = a.mate; model.hp = Math.max(ALMOST_DEAD, a.hp); model.poise = lerp(a.poise, b.poise, k); model.mend(a.parts);
    const off = a.e + at - a.t - model.elapsed; if (Math.abs(off) > PACE.skip) { model.elapsed += off; model.speed = 1; } else model.speed = clamp(1 + off * PACE.pull, PACE.least, PACE.most);
  }
  /** Hamlenin duyurusu kaçtı: hâlden yakalanır. */
  private rescue(g: Guard): void {
    const { model } = this.pack!, base = { clock: model.time, crown: g.crown, turns: model.turns }; this.astray = 0; this.who = g.who; this.second = g.mate; this.lead.target.fromArray(g.g);
    for (let n = model.phase + 1; n <= g.phase; n++) model.follow({ ...base, clip: 'phase', phase: n });
    if (model.clip !== g.clip) model.follow({ ...base, clip: g.clip, phase: g.phase }); model.elapsed = g.e;
  }

  aim(): Combatant | undefined { return this.crowd[this.who]; }
  mate(): Combatant | undefined { return this.crowd[this.second]; }
  turn(): void {}
  rift(): void {}
}
