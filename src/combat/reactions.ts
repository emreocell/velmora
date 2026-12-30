/** Tepkime tablosu ve defteri. Saf mantık: hangi element nerede, ne zaman kaldı; ikinci element gelince ne olur. */
import type { Element, MarkKind } from '../contracts';
import { ELEMENTS, REACTIONS, REACTION_APART, REACTION_REST, REACTION_WINDOW, type ReactionId } from './balance';

/** Yerdeki izin taşıdığı element; ıslaklık ve krater taşımaz. */
export const MARK_ELEMENT: Partial<Record<MarkKind, Element>> = { scorch: 'fire', frost: 'frost', cut: 'wind', glass: 'storm' };
const MARKED = Object.entries(MARK_ELEMENT) as [MarkKind, Element][];
/** Bundan soluk iz tepkimeye girmez */
const FAINT = 0.3;
/** İzin arandığı noktalar: büyünün indiği yer ve çevresi, m */
const PROBES = [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]] as const;

/** Sıra önemsizdir; aynı element kendisiyle tepkimez. */
export const reactionOf = (a: Element, b: Element): ReactionId | null => {
  if (a === b) return null;
  const [p, q] = ELEMENTS.indexOf(a) < ELEMENTS.indexOf(b) ? [a, b] : [b, a]; return `${p}-${q}` as ReactionId;
};

interface Touch { element: Element; until: number; /** Bundan doğacak tepkimenin gücü */ power: number }
interface Spot { x: number; z: number; until: number }

export class ReactionBook {
  private readonly touched = new Map<string, Touch[]>();
  private spots: Spot[] = [];

  /** Hedefe değen element; üstündeki taze başka elementle buluşursa ikisi de tükenir. */
  touch(target: string, element: Element, now: number): ReactionId | null {
    const fresh = (this.touched.get(target) ?? []).filter((t) => t.until >= now && t.element !== element), old = fresh.at(-1);
    if (old) { this.touched.delete(target); return reactionOf(old.element, element); }
    this.touched.set(target, [{ element, until: now + REACTION_WINDOW, power: 1 }]); return null;
  }
  /** Hedefte bekleyen elementi tazeler ve gücünü yükseltir; element yoksa null. */
  brace(target: string, now: number, power: number): Element | null {
    const t = this.touched.get(target)?.at(-1); if (!t || t.until < now) return null;
    t.until = now + REACTION_WINDOW; t.power = power; return t.element;
  }
  /** `touch`tan önce okunur: bekleyen elementin gücü. */
  power(target: string, now: number): number { const t = this.touched.get(target)?.at(-1); return t && t.until >= now ? t.power : 1; }
  forget(target: string): void { this.touched.delete(target); }

  /** Yere inen element ile oradaki en koyu iz. */
  ground(x: number, z: number, element: Element, sample: (x: number, z: number, kind: MarkKind) => number): ReactionId | null {
    let best = FAINT, found: Element | null = null;
    for (const [kind, other] of MARKED) if (other !== element) for (const [dx, dz] of PROBES) { const k = sample(x + dx, z + dz, kind); if (k > best) { best = k; found = other; } }
    return found && reactionOf(found, element);
  }

  /** Yer dinleniyorsa false. İz kalıcıdır; aynı yer `cooldown` dolmadan yeniden tepkimez. */
  claim(id: ReactionId, x: number, z: number, now: number, onGround: boolean): boolean {
    this.spots = this.spots.filter((s) => s.until > now); if (this.spots.some((s) => Math.hypot(s.x - x, s.z - z) < REACTION_APART)) return false;
    this.spots.push({ x, z, until: now + (onGround ? REACTIONS[id].cooldown : REACTION_REST) }); return true;
  }
  clear(): void { this.touched.clear(); this.spots.length = 0; }
}
