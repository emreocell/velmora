/** Baş üstü çubuklarının ve hasar yazılarının verisi: hangi düşman gösterilir, nerede, ne kadar canı kaldı. Karede yeni nesne üretmez. */
import { Vector3 } from 'three';
import type { Combatant, Element, GameContext, Localized } from '../contracts';
import { BELL, WRIST } from '../creatures/sentinel/moves';
import { t } from '../story/types';
import { guardianName } from './foe';

export interface FoeMark {
  id: string; /** Yalnız güçlü olanın adı yazılır. */ name: Localized | null;
  /** Başının üstü, dünyada. */ x: number; y: number; z: number;
  /** 0..1 */ hp: number; /** Güçlü olanın kalan zırhı, 0..1. */ armour: number; weak: Element | null; elite: boolean; locked: boolean;
  /** Kamerayla arasında duvar ya da tepe yok. */ clear: boolean; /** Kahramana uzaklık, m. */ distance: number;
}
/** Bir isabetin gerçek hasarı. */
export interface HitMark { /** Vurulanın kimliği. */ to: string; amount: number; element: Element | null; /** Zayıf yanından vuruldu. */ strong: boolean; x: number; y: number; z: number }

/** Yaratıkların sözleşmede olmayan, varsa okunan alanları. */
interface Traits { readonly state?: string; readonly spec?: { readonly weak?: Element }; readonly rank?: string; readonly name?: Localized; readonly weak?: Element; /** 0..1; dolunca sendeler. */ readonly poise?: number; /** Açık verdi; başının üstünde zayıflık mührü yanar. */ readonly exposed?: boolean }
export interface FoeView { foes?: FoeMark[]; hits?: HitMark[] }
interface Track extends FoeMark { foe: Combatant | null; /** Öldükten sonra kalan süre. */ parting: number; seen: boolean; /** Mühre yer açan iniş, m. */ drop: number }

const NAMES: Record<string, Localized> = {
  'ink-hound': t('Mürekkep İti', 'Ink Hound'), 'shell-back': t('Kabuk Sırt', 'Shellback'), whisper: t('Fısıltı', 'Whisper'),
  'bell-warden': t('Çan Bekçisi', 'Bell Warden'), 'ice-fish': t('Buz Balığı', 'Ice Fish'), 'ember-crow': t('Kor Kargası', 'Ember Crow'), hush: t('Suskun', 'Hush'),
};
/** Dövüşün huyunu değiştirdiği can payları: Taş Nöbetçi'nin bilekleri kırılınca ve çanı yarılanınca, ejderhanın tacı yarılanınca, öbürlerinin canı üçte bir eksilince. */
const WHOLE = WRIST.hp * 2 + BELL, HALF = [0.5], THIRD = [0.33, 0.66];
export const STAGES: Record<string, readonly number[] | undefined> = { 'stone-sentinel': [BELL / 2 / WHOLE, BELL / WHOLE], 'cliff-crane': THIRD, 'frost-stag': THIRD, 'root-mother': THIRD, 'last-guardian-crown': HALF };
export const MOST = 6;
const REACH = 46, ABOVE = 0.26, DROP = 0.36, DROP_RATE = 9, PARTING = 0.9, HITS = 24;
/** Görüş noktası başın biraz altıdır; ışın son yarım metreyi saymaz. */ const EYE_DROP = 0.35, SHORT = 0.5;
/** Seçimde metre olarak öncelikler; elde olan küçük payla kalır, sıra titremez. */ const LOCK_FIRST = 1000, ELITE_FIRST = 100, KEEP = 4;
const UNAWARE: readonly string[] = ['idle', 'roam'];
/** Bundan uzun gövdede yazı vurulan noktadan çıkar. */ const TALL = 3.2;

/** Oyuncuyu fark etmiş, yaralı ya da kilitli. */
export const noticed = (foe: Combatant, lock: Combatant | null): boolean => { const { state } = foe as Traits; return foe === lock || foe.hp < foe.maxHp || (state !== undefined && !UNAWARE.includes(state)); };
export const weakOf = (foe: Combatant): Element | null => { const { spec, weak } = foe as Traits; return spec?.weak ?? weak ?? null; };

const from = new Vector3(), way = new Vector3(), out = new Vector3();

export class FoeWatch {
  private readonly tracks: Track[] = Array.from({ length: MOST }, () => ({ id: '', name: null, x: 0, y: 0, z: 0, hp: 1, armour: 1, weak: null, elite: false, locked: false, clear: false, distance: 0, foe: null, parting: 0, seen: false, drop: 0 }));
  private readonly foes: FoeMark[] = []; private readonly hits: HitMark[] = [];
  private readonly spare: HitMark[] = Array.from({ length: HITS }, () => ({ to: '', amount: 0, element: null, strong: false, x: 0, y: 0, z: 0 }));
  private readonly around: Combatant[] = [];
  /** Son bilinen can; hasar ondan çıkar, zırh ve zayıflık çarpanı içindedir. */ private readonly known = new WeakMap<Combatant, number>();
  private turn = 0;
  private readonly stop: () => void;

  constructor(private readonly ctx: GameContext, view: FoeView) {
    view.foes = this.foes; view.hits = this.hits;
    this.stop = ctx.events.on('combat:hit', ({ target, damage }) => {
      if (target.team === 'player') return;
      const dealt = (this.known.get(target) ?? target.maxHp) - target.hp;
      this.known.set(target, target.hp);
      const track = this.of(target);
      if (track) { track.hp = target.hp / target.maxHp; if (!target.alive) track.parting = PARTING; }
      const mark = this.spare[this.hits.length];
      if (dealt <= 0 || damage.source !== 'player' || !mark) return;
      const { position: p, height } = target, high = height > TALL;
      mark.to = target.id; mark.amount = dealt; mark.element = damage.element; mark.strong = damage.element !== null && damage.element === weakOf(target);
      mark.x = high ? damage.point.x : p.x; mark.y = high ? damage.point.y : p.y + height * 0.8; mark.z = high ? damage.point.z : p.z;
      this.hits.push(mark);
    });
  }
  dispose(): void { this.stop(); }

  update(dt: number, hero: Vector3, lock: Combatant | null): void {
    const { tracks, around } = this;
    this.ctx.combat.query(hero, REACH, 'enemy', around);
    for (const track of tracks) {
      if (track.foe?.alive) track.parting = 0;
      else if (track.foe && (track.parting -= dt) <= 0) track.foe = null;
      track.seen = track.parting > 0;
    }
    for (const foe of around) this.known.set(foe, foe.hp);
    for (let n = 0; n < MOST; n++) { const foe = this.best(hero, lock); if (!foe) break; this.follow(foe); }
    this.foes.length = 0;
    for (const track of tracks) {
      if (!track.foe) continue;
      if (!track.seen) { track.foe = null; continue; }
      track.drop += (((track.foe as Traits).exposed ? DROP : 0) - track.drop) * Math.min(1, dt * DROP_RATE);
      this.write(track, track.foe, hero, lock);
      this.foes.push(track);
    }
    this.look();
  }

  private of(foe: Combatant): Track | null { for (const track of this.tracks) if (track.foe === foe) return track; return null; }
  /** Henüz seçilmemişlerin en önceliklisi: kilitli, güçlü, yakın. */
  private best(hero: Vector3, lock: Combatant | null): Combatant | null {
    let best: Combatant | null = null, least = Infinity;
    for (const foe of this.around) {
      const track = this.of(foe);
      if (track?.seen || !noticed(foe, lock) || guardianName(foe.kind ?? '')) continue;
      const score = foe.position.distanceTo(hero) - (foe === lock ? LOCK_FIRST : (foe as Traits).rank === 'elite' ? ELITE_FIRST : 0) - (track ? KEEP : 0);
      if (score < least) { least = score; best = foe; }
    }
    return best;
  }
  private follow(foe: Combatant): void {
    let track = this.of(foe);
    if (!track) {
      for (const other of this.tracks) if (!other.seen && (!track || !other.foe)) track = other;
      if (!track) return;
      const { rank, name } = foe as Traits;
      track.foe = foe; track.id = foe.id; track.weak = weakOf(foe); track.elite = rank === 'elite'; track.name = track.elite ? name ?? NAMES[foe.kind ?? ''] ?? null : null; track.parting = track.drop = 0;
      this.place(track, foe); track.clear = this.sees(track);
    }
    track.seen = true;
  }
  private place(track: Track, { position: p, height }: Combatant): void { track.x = p.x; track.y = p.y + height + ABOVE - track.drop; track.z = p.z; }
  private write(track: Track, foe: Combatant, hero: Vector3, lock: Combatant | null): void {
    if (foe.alive) this.place(track, foe);
    track.hp = Math.max(0, foe.hp / foe.maxHp); track.armour = 1 - ((foe as Traits).poise ?? 0); track.locked = foe === lock; track.distance = foe.position.distanceTo(hero);
  }
  /** Görüş karede tek düşmana bakılır. */
  private look(): void {
    const track = this.tracks[(this.turn = (this.turn + 1) % MOST)]!;
    if (track.foe) track.clear = this.sees(track);
  }
  private sees(m: FoeMark): boolean {
    const { camera, terrain, solids } = this.ctx;
    from.setFromMatrixPosition(camera.matrixWorld);
    way.set(m.x, m.y - EYE_DROP, m.z).sub(from);
    const far = way.length() - SHORT;
    if (far <= 0) return true;
    way.normalize();
    return solids.raycast(from, way, far, 0) >= far && !terrain.raycast(from, way, far, out);
  }
}
