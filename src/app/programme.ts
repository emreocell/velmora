import type { EventBus } from '../contracts';
import type { GameFlow } from '../game';
import { flatDistance } from '../game/places';
import { AFTER, BEFORE, ON_FLAG, SHORE, comingUp, type FilmId } from './reels';

/** Filmleri oynatan; sınamada ve filmsiz oyunda yerine başkası geçer. */
export interface Projector {
  readonly playing: boolean;
  /** Dosyası var, daha görülmedi ve hareket azaltılmadı. */ will(id: FilmId): boolean;
  /** `then` film bitince, geçilince ya da açılamayınca bir kez çağrılır. */ play(id: FilmId, then: () => void): void;
  /** Bunları sırayla indir. */ want(ids: readonly FilmId[]): void;
}
/** Koruyucu düştükten sonra film bu kadar bekler, sn; çöküşü oyunda görünür. */
const SINKS = 1.2;
/** Boş yatağa inmiş sayılan uzaklık, m. */
const DOWN_THERE = 34;

/** Hangi film ne zaman: hikâyeyi dinler, filmi sıraya koyar; o bitene dek konuşmayı ve ödülü bekletir. */
export class Programme {
  private readonly queue: { id: FilmId; left: number; then: () => void }[] = [];
  private readonly stops: (() => void)[];
  private seen = -1;

  constructor(events: EventBus, private readonly flow: GameFlow, private readonly films: Projector) {
    const show = (id: FilmId | undefined, wait = 0): void => { if (id) this.show(id, wait); };
    this.stops = [
      events.on('guardian:start', ({ kind }) => { if (!this.memory) show(BEFORE[kind]); }),
      events.on('combat:death', ({ target }) => { if (!this.memory) show(AFTER[target.kind ?? ''], SINKS); }),
      events.on('story:flag', ({ flag }) => show(ON_FLAG[flag])),
    ];
  }
  /** Oynamayacak film beklenmez, `then` hemen çağrılır. */
  show(id: FilmId, wait = 0, then: () => void = () => {}): void {
    if (!this.films.will(id) || this.queue.some((q) => q.id === id)) { then(); return; }
    this.queue.push({ id, left: wait, then });
    this.flow.curtain = true;
  }
  update(dt: number): void {
    const { flow, films, queue: [next] } = this, { journey } = flow;
    if (journey.version !== this.seen) { this.seen = journey.version; films.want(comingUp(journey.state)); }
    if (films.playing) return;
    if (!next) { if (!flow.idle && !journey.blocking && this.ashore) this.show(SHORE); return; }
    if (flow.idle || (next.left -= dt) > 0) return;
    films.play(next.id, () => { this.queue.shift(); flow.curtain = this.queue.length > 0; next.then(); });
  }
  /** Oyun baştan ya da kayıttan açıldı. */
  clear(): void { this.queue.length = 0; this.flow.curtain = false; this.seen = -1; }
  dispose(): void { for (const stop of this.stops) stop(); this.clear(); }

  /** Yeniden doğan koruyucunun filmi yoktur. */
  private get memory(): boolean { return this.flow.encounters.returns.foe !== null; }
  private get ashore(): boolean {
    const { journey, places, player } = this.flow, bed = places.anchor('mirrorcove', 'sea-bed'), step = journey.state.step.tide ?? 0;
    return step > 1 && !journey.has('tide.returned') && !!bed && flatDistance(bed, player.position) < DOWN_THERE;
  }
}
