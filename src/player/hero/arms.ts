/** Seçili silahın elde mi yerinde mi olduğuna karar verir: kılıç kına, asa ve yay sırta. Koymak ve çekmek üst gövdenin klibidir: her an yarıda kesilebilir, vuruşu bekletmez. Silah değişince yenisi o an eldedir, yarıktan gelişini `weapons` çizer. */
import type { Weapon } from '../../contracts';
import type { ActName } from '../anim';
import type { BodyView } from '../figure';
import { committed } from './sheath';
import type { ClipName, Hero } from './index';

/** Savrulmayan kılıç bu kadar sonra kına, asa ve yay sırta girer, sn; koşarken daha erken. */
const QUIET = { still: 4, running: 2, speed: 3 };
const FADE = 0.14;
/** Kılıç şu andan sonra elden kına geçmiş sayılır, sn. */
const SEATED_AT = 0.67;
/** Sırta uzanan el silahı bu anda bırakır ya da alır. */
const REACHED_AT = 0.12;

type Move = 'sheathe' | 'stow' | 'fetch';
/** Sırttaki silahı bırakan el, onu alan elin klibidir. */
const clipOf = (move: Move, w: Weapon | null): ClipName => (move === 'sheathe' ? 'sheathe' : w === 'bow' ? 'reach_l' : 'reach');

export class Arms {
  private wanted: Weapon | null = null;
  private move: Move | null = null;
  private time = 0;
  private quiet = 0;
  /** Yeni seçildi, daha ele verilmedi. */ private due = false;
  /** Geçiş yarıktan. */ private gated = false;

  constructor(private readonly hero: Hero) {}

  /** Üst gövde silahla uğraşıyor; bacaklar yoluna devam eder. */
  get busy(): boolean { return this.move !== null; }
  get sheathed(): boolean { return this.wanted === 'sword' && this.hero.weapon === null; }

  /** `gated`: silahlar yarıktan geçiyor, eller uzanır. */
  hold(w: Weapon | null, gated = false): void {
    if (w === this.wanted) return;
    this.settle(); this.wanted = w; this.quiet = 0; this.due = w !== null; this.gated = gated;
    if (w === null && this.hero.weapon !== null) this.hero.setWeapon(null);
  }
  reset(): void { this.move = null; this.quiet = 0; this.due = this.gated = false; this.hero.setWeapon(this.wanted === 'sword' ? null : this.wanted); }

  /** Vuruşun klibi: kılıç kındaysa çekiş vuruşun kendisidir. */
  strike(act: ActName): ClipName {
    const { hero, wanted } = this, sheathed = this.sheathed && !this.due;
    this.quiet = 0; this.settle(); this.due = this.gated = false; hero.pluck.drop(); hero.weapons.hurry();
    if (!act.startsWith('sword')) { if (wanted !== 'sword') hero.arm(wanted); return act; }
    hero.arm('sword'); return act === 'sword_1' && sheathed ? 'sword_1_draw' : act;
  }

  /** `away`: eller boş kalmalı (yüzerken, konuşurken). Asada kılıç kınında durur. */
  update(dt: number, v: BodyView, away: boolean): void {
    const { hero, wanted } = this, { act, state } = v.anim, sword = wanted === 'sword';
    if (this.move) {
      if (hero.playing('upper') !== clipOf(this.move, wanted) || state === 'dash' || state === 'ride' || state === 'down' || act) this.settle();
      else {
        this.time = hero.clock;
        if (this.time >= (this.move === 'sheathe' ? SEATED_AT : REACHED_AT)) hero.arm(this.move === 'fetch' ? wanted : null);
        if (this.time >= hero.duration(clipOf(this.move, wanted)) - FADE) this.move = null;
      }
      return;
    }
    if (this.due && !away && state !== 'ride') this.take(v);
    if (act) { this.quiet = 0; return; }
    const free = state === 'idle' || state === 'walk' || state === 'run' || state === 'land', inHand = hero.weapon !== null;
    if (state === 'ride') {
      this.due = false;
      if (hero.weapon !== (sword ? null : wanted)) hero.setWeapon(sword ? null : wanted);
      return;
    }
    if (away) {
      this.due = false;
      if (inHand) if (sword && hero.weapon === 'sword' && free && !v.swim) this.start('sheathe'); else hero.setWeapon(null);
      return;
    }
    if (!free || v.tumble > 0) return;
    // Nişan alan yayı sırtından alır.
    const aims = wanted === 'bow' && !!v.aside && !!v.gaze; if (aims) { this.quiet = 0; if (!inHand) this.start('fetch'); return; }
    if (!inHand) return;
    this.quiet += dt;
    if (this.quiet > (v.speed > QUIET.speed ? QUIET.running : QUIET.still)) this.start(sword ? 'sheathe' : 'stow');
  }

  /** Yeni silah hangi hâlde olursa olsun o an eldedir; eller boştaysa biri eskisini yarığa iter, öteki yenisini çeker. */
  private take(v: BodyView): void {
    const { hero, gated, wanted } = this, { state } = v.anim, had = hero.weapon; this.due = this.gated = false; hero.setWeapon(wanted);
    if (!gated || state === 'dash' || state === 'down' || v.tumble > 0 || (v.calm ?? 0) > 0.5) return;
    for (const w of [had, wanted]) if (w && w !== 'staff') hero.pluck.start(w, w === had);
  }
  private start(move: Move): void { this.move = move; this.time = 0; this.quiet = 0; this.hero.play(clipOf(move, this.wanted), { fade: FADE, layer: 'upper' }); }

  /** Yarıda kalan hareketi en yakın sonuna bağlar. */
  private settle(): void {
    const { move, hero, time, wanted } = this; if (!move) return;
    this.move = null;
    if (move === 'sheathe') hero.arm(committed(time) ? null : 'sword'); else hero.arm(move === 'fetch' ? wanted : null);
  }
}
