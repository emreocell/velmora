/** Çizmeden kurulan arena: arazi, yerleşim ve katılar. Kör uçta da çizen uçta da aynıdır. */
import type { Solid, Terrain } from '../../contracts';
import { planSite } from '../../world/settlements/plan';
import { solidsOf } from '../../world/settlements/solids';
import type { Placed, SiteData } from '../../world/settlements/types';
import type { ArenaId } from '../terms';
import { avluLand, avluMaps } from './avlu/ground';
import { AVLU_SITE } from './avlu/site';
import { FIELDS, type Field } from './fields';
import { gokLand, gokMaps, gokVoid } from './gok/ground';
import { GOK_SITE } from './gok/site';
import { halkaLand, halkaMaps } from './halka/ground';
import { HALKA_SITE } from './halka/site';
import { ovaLand, ovaMaps } from './ova/ground';
import { OVA_SITE } from './ova/site';

const MAPS = { halka: halkaMaps, gok: gokMaps, ova: ovaMaps, avlu: avluMaps };

export class ArenaPlan {
  maps() { return MAPS[this.field.id](this.ground); }
  readonly placed: readonly Placed[];
  /** Sahada tablonun katıları, dışında yapıların kendisi. */ readonly solids: readonly Solid[];
  /** `surface`: büyünün, otun ve yapıların oturduğu yer; ayağın bastığından yalnız gökte ayrıdır. */
  constructor(readonly field: Field, readonly ground: Terrain, readonly site: SiteData, readonly surface: Terrain = ground) {
    this.placed = planSite(surface, site);
    this.solids = [...field.solids, ...this.placed.flatMap(solidsOf).filter((s) => Math.hypot(s.x, s.z) > field.radius)];
  }
}
const MAKE: Record<ArenaId, () => ArenaPlan> = { halka: () => new ArenaPlan(FIELDS.halka, halkaLand(), HALKA_SITE), avlu: () => new ArenaPlan(FIELDS.avlu, avluLand(), AVLU_SITE), gok: () => new ArenaPlan(FIELDS.gok, gokVoid(), GOK_SITE, gokLand()), ova: () => new ArenaPlan(FIELDS.ova, ovaLand(), OVA_SITE) };
const made = new Map<ArenaId, ArenaPlan>();
/** Değişmezdir: aynı sayfadaki iki uç ve art arda maçlar bir kez kurulanı paylaşır. */
export const planOf = (id: ArenaId): ArenaPlan => { let plan = made.get(id); if (!plan) made.set(id, plan = MAKE[id]()); return plan; };
