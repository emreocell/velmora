/** Elementsiz saldırıların silaha ve silahın kademesine göre tablosu. */
import type { SpellDef, Weapon } from '../../contracts';
import { CHARGED, MOUNTED, PLUNGES } from '../balance';
import { corridor, needle } from './charged-bow';
import { fallingComet } from './charged-bow-comet';
import { craneWings, featherSplit, gyreShaft, ironShaft, loopingComet } from './charged-bow-ranks';
import { echoStar, starfall } from './charged-staff';
import { orbitals, trine } from './charged-staff-ranks';
import { briefWell, deepWell, moonletFall, planetFall } from './charged-staff-worlds';
import { wideArc } from './charged-sword';
import { longRift, polaris, rollingWheel, shortRift, starlet, twinCut, windCrescent } from './charged-sword-ranks';
import { drawBow, forever, kindle, whet } from './charge';
import { fourfold, perRank, type Four } from './fourfold';
import { crest, fan, reap } from './mounted';
import { bowFall, staffFall, swordFall } from './plunge';
import { arrowfall, steelfall } from './plunge-land';
import { arrowCircle, arrowCurtain, starRain } from './plunge-bow';
import { lightCourt, sealWave, starDescent, windCushion } from './plunge-staff';
import { bladeHedge, fateBlade, starRift } from './plunge-sword';
import { BOW_SHOT, STAFF_SHOT } from './shots';
import { SWORD_CHAIN } from './sword';

export { castBrand } from './charge';
export type { Four } from './fourfold';
export { tinge } from './palette';
export { BOW_SHOT, STAFF_SHOT } from './shots';
export { SWORD_CHAIN } from './sword';

const CHARGE = { tr: 'Yükleme', en: 'Charge' }, FALL = { tr: 'Dalış', en: 'Plunge' };
export const CHARGING: Record<Weapon, Four<SpellDef>> = {
  sword: fourfold('charge-sword', forever(CHARGED['sword-arc']), CHARGE, perRank(whet)),
  staff: fourfold('charge-staff', forever(CHARGED['staff-star']), CHARGE, perRank(kindle)),
  bow: fourfold('bow-draw', forever(CHARGED['bow-pierce']), { tr: 'Germe', en: 'Draw' }, perRank(drawBow)),
};
/** Silah başına iki basamak, basamak başına dört kademe */
export const CHARGED_ACTS: Record<Weapon, readonly [Four<SpellDef>, Four<SpellDef>]> = {
  sword: [
    fourfold('sword-arc', CHARGED['sword-arc'], { tr: 'Geniş Yay', en: 'Wide Arc' }, [wideArc, twinCut, shortRift, starlet]),
    fourfold('sword-rift', CHARGED['sword-rift'], { tr: 'Mürekkep Yarığı', en: 'Ink Rift' }, [windCrescent, rollingWheel, longRift, polaris]),
  ],
  staff: [
    fourfold('staff-star', CHARGED['staff-star'], { tr: 'Yıldız Çekirdeği', en: 'Star Kernel' }, [starfall, trine, briefWell, moonletFall]),
    fourfold('staff-well', CHARGED['staff-well'], { tr: 'Tebeşir Kuyusu', en: 'Chalk Well' }, [echoStar, orbitals, deepWell, planetFall]),
  ],
  bow: [
    fourfold('bow-pierce', CHARGED['bow-pierce'], { tr: 'Delici Ok', en: 'Piercing Arrow' }, [needle, gyreShaft, featherSplit, loopingComet]),
    fourfold('bow-gale', CHARGED['bow-gale'], { tr: 'Rüzgâr Koridoru', en: 'Gale Corridor' }, [ironShaft, corridor, craneWings, fallingComet]),
  ],
};
export const PLUNGE_FALLS: Record<Weapon, Four<SpellDef>> = {
  sword: fourfold('sword-fall', forever(PLUNGES['sword-plunge']), FALL, perRank(swordFall)),
  staff: fourfold('staff-fall', forever(PLUNGES['staff-plunge']), FALL, perRank(staffFall)),
  bow: fourfold('bow-fall', forever(PLUNGES['bow-plunge']), FALL, perRank(bowFall)),
};
export const PLUNGE_ACTS: Record<Weapon, Four<SpellDef>> = {
  sword: fourfold('sword-plunge', PLUNGES['sword-plunge'], { tr: 'Çelik Dalış', en: 'Steel Plunge' }, [steelfall, starRift, bladeHedge, fateBlade]),
  staff: fourfold('staff-plunge', PLUNGES['staff-plunge'], { tr: 'Mühür Dalışı', en: 'Seal Plunge' }, [windCushion, sealWave, lightCourt, starDescent]),
  bow: fourfold('bow-plunge', PLUNGES['bow-plunge'], { tr: 'Ok Yağmuru', en: 'Arrow Plunge' }, [arrowfall, arrowCircle, arrowCurtain, starRain]),
};
/** At üstünde bırakılan yüklü vuruş; iki kademenin de sahnesi birdir. */
export const MOUNTED_ACTS: Record<Weapon, Four<SpellDef>> = {
  sword: fourfold('sword-reap', MOUNTED['sword-reap'], { tr: 'Dörtnal Biçişi', en: 'Galloping Reap' }, perRank(() => reap)),
  staff: fourfold('staff-crest', MOUNTED['staff-crest'], { tr: 'Işık Dalgası', en: 'Crest of Light' }, perRank(() => crest)),
  bow: fourfold('bow-fan', MOUNTED['bow-fan'], { tr: 'Yelpaze Atış', en: 'Fan Shot' }, perRank(() => fan)),
};
/** Bırakılana ya da yere değene kadar süren, kendisi vurmayan sahneler */
export const HELD_ACTS: readonly SpellDef[] = [CHARGING, PLUNGE_FALLS].flatMap((t) => Object.values(t).flat());
/** Vuran saldırıların hepsi */
export const STRIKE_ACTS: readonly SpellDef[] = [...SWORD_CHAIN, STAFF_SHOT, BOW_SHOT, ...Object.values(CHARGED_ACTS).flat(2), ...Object.values(PLUNGE_ACTS).flat(), ...Object.values(MOUNTED_ACTS).flat()];
export const ATTACK_ACTS: readonly SpellDef[] = [...STRIKE_ACTS, ...HELD_ACTS];
