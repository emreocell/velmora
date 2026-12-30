/** Bütün yerleşimlerin listesi; sıra önemsiz. Yerleşimler bölgeleriyle taşınır, geçitler yolun köprülerinden türer. */
import type { SiteData } from '../types';
import { ASHCROWN } from './ashcrown';
import { crossings } from './crossings';
import { FROSTSTRAIT } from './froststrait';
import { GOLDENFIELD } from './goldenfield';
import { MIRRORCOVE } from './mirrorcove';
import { moved } from './moved';
import { OBSERVATORY } from './observatory';
import { ROOTLIBRARY } from './rootlibrary';
import { WINDTEETH } from './windteeth';

const BUILT = [...GOLDENFIELD, ...MIRRORCOVE, ...WINDTEETH, ...ROOTLIBRARY, ...FROSTSTRAIT, ...ASHCROWN, ...OBSERVATORY].map(moved);
export const SITES: readonly SiteData[] = [...BUILT, ...crossings(BUILT)];
