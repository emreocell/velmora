/** Hedef yıldızının gösterdiği yer: adı, kalan yol, gerekiyorsa ara durak ve işaretin dünyadakine devredildiği uzaklık. */
import type { Localized } from '../contracts';
import type { Player } from '../player';
import { goalName } from '../story/goals';
import { objective } from '../story/machine';
import { guardianName } from './foe';
import type { Journey, Need } from './journey';
import { flatDistance } from './places';
import { bridgeTo, currentTo, type Stop } from './route';
import { HANDOVER } from './signs';

export interface GoalAt {
  x: number; z: number; /** Hedefin yüksekliği ve adı. */ y: number; name: Localized;
  /** Önce varılacak ara durak. */ via: Stop | null;
  /** Ekrandaki yıldız bu uzaklıkta söner. */ until: number;
  /** Düşmanı bulmak görevdir: savaşta da gösterilir. */ hunt: boolean;
}
export interface GoalHost { journey: Journey; player: Player; whereIs(need: Need): { x: number; z: number; y?: number } | null; ground(x: number, z: number): number }

const ARRIVED = 5, HUNTED = 34;
/** Üç çizgi arasından bakılan yöndeki seçilir: arkadaki bu kat uzak sayılır. */
const BEHIND = 2;

export class Aim {
  readonly at: GoalAt = { x: 0, z: 0, y: 0, name: { tr: '', en: '' }, via: null, until: ARRIVED, hunt: false };
  constructor(private readonly host: GoalHost) {}

  update(): GoalAt | null {
    const { at, host: { player: { position, motion }, ground } } = this, need = this.need(), place = need && this.host.whereIs(need);
    if (!need || !place) return null;
    const { when } = need;
    at.x = place.x; at.z = place.z; at.y = place.y ?? ground(place.x, place.z); at.name = goalName(when);
    at.hunt = when.on === 'defeat' && !guardianName(when.target);
    at.until = when.on === 'talk' || when.on === 'flag' ? (HANDOVER.near + HANDOVER.far) / 2 : at.hunt ? HUNTED : ARRIVED;
    at.via = motion.canFly ? currentTo(position, at) : bridgeTo(position, at, ground);
    return at;
  }
  /** Sıradaki adım; çizgi seçiminde bakılan yöndeki yakın bölge. */
  private need(): Need | null {
    const { journey, player: { position, rig } } = this.host, { quest } = objective(journey.state);
    if (quest) return journey.needs.find((n) => n.quest.id === quest) ?? null;
    let best: Need | null = null, least = Infinity;
    for (const need of journey.needs) {
      const place = this.host.whereIs(need);
      if (!place) continue;
      const d = flatDistance(place, position), ahead = d ? ((place.x - position.x) * -Math.sin(rig.yaw) + (place.z - position.z) * -Math.cos(rig.yaw)) / d : 1, cost = d * (1 + BEHIND * (1 - ahead));
      if (cost < least) { least = cost; best = need; }
    }
    return best;
  }
}
