/** Basamağın büyüye kattığı: aynı büyü üçüncü basamakta büyür ve ek davranış kazanır, beşincide son biçimini alır. */
import * as THREE from 'three';
import type { Element, GameContext, SpellDef, SpellInstance } from '../../../contracts';
import { spell, type ActDef, type Stage } from '../../act';
import { ELEMENTS, SPELLS, type SpellId } from '../../balance';
import { ALL } from '../../book';
import { EXTRA_RANK, TOP_RANK } from '../../mastery';
import { enlarge } from '../held/enlarge';
import { LAST_MIGHT, echo, wideFor, type EchoCast } from './common';
import { embers } from './fire';
import { longFrost } from './frost';
import { grow } from './grow';
import { leaping } from './storm';
import { gathering } from './wind';

/** Etki alanının büyümesi: üçüncü ve beşinci basamak; görüntüsü bir gözle ayırt edilsin diye daha çok açılır */
const GROWN = [1.1, 1.22] as const, SHOWN = [1.16, 1.38] as const;
const STAGES: Record<Element, readonly [Stage, Stage]> = { fire: [embers(false), embers(true)], frost: [longFrost(false), longFrost(true)], wind: [gathering(false), gathering(true)], storm: [leaping(false), leaping(true)] };

/** Göğün Hükmü alanını zaten doldurur: yalnız görüntüsü büyür. */
const grown = GROWN.map((k, i) => new Map(ALL.filter((d) => d.element && d.id in SPELLS).map((d) => { const id = d.id as SpellId, num = SPELLS[id]; return [d.id, spell(id, { ...num, radius: num.radius * (id === 'staff-storm' ? 1 : k) }, d.name, enlarge(id, grow(id, (d as ActDef).stage, SHOWN[i]!), k))] as const; })));
/** Bas-bırak büyünün bu basamaktaki hâli. */
export const atRank = (def: SpellDef, rank: number): SpellDef => (rank < EXTRA_RANK ? def : grown[rank >= TOP_RANK ? 1 : 0]!.get(def.id) ?? def);

/** Büyünün değdiği yerde açılan ek; `radius` büyününki. */
export const castEcho = (ctx: GameContext, element: Element, rank: number, point: THREE.Vector3, dir: THREE.Vector3, radius: number, seed: number, power: number): SpellInstance => {
  const last = rank >= TOP_RANK, cast: EchoCast = { origin: point.clone(), target: point.clone(), dir: dir.clone(), seed, power: power * (last ? LAST_MIGHT : 1), wide: wideFor(radius) }; return echo(ctx, element, STAGES[element][last ? 1 : 0], cast);
};
/** `warmActs` için. */
export const ECHO_CASTS: readonly Pick<SpellDef, 'cast'>[] = ELEMENTS.flatMap((e) => [EXTRA_RANK, TOP_RANK].map((rank) => ({ cast: (ctx: GameContext, c: { target: THREE.Vector3; dir: THREE.Vector3; seed: number }) => castEcho(ctx, e, rank, c.target, c.dir, SPELLS['staff-fire'].radius, c.seed, 1) })));
