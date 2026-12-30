/** Kayda giren biçimler ve bitiş afişinin verisi. */
import type { MasterySave } from '../combat/mastery';
import { anchor, carried, REGIONS } from '../world/layout';
import type { AgainSave } from './again';
import type { Lock } from '../story/locks';
import type { LineId, StoryState } from '../story/types';
import type { StrideSave } from './strides';
import type { VitalsSave } from './vitals';
import type { Finale } from './view';

export interface StorySave {
  story: StoryState; taken: string[]; views: string[]; seconds: number; used: Record<string, number>;
  line: { x: number; y: number }[]; endedAt: string | null; hinted?: Lock[];
  /** Altın silueti görülmüş yerler. */ traces?: string[];
  /** Yapılmış, bir daha gösterilmeyecek dersler. */ learnt?: string[];
  /** Eski kayıt: asaya binilmiş. */ flown?: boolean;
  /** Yoksa ilerlenen hikâyeden türer. */ mastery?: MasterySave; /** At ve uçuş; yoksa o da öyle. */ strides?: StrideSave;
  /** Yeniden doğan koruyucular; yoksa yenilmiş olanların hepsi hazırdır. */ again?: AgainSave;
}
export interface PlayerSave { x: number; z: number; yaw: number; vitals: VitalsSave; /** Yerin yazıldığı harita; yoksa bölgelerin uzak durduğu ilk harita. */ land?: number }
/** Haritanın sürümü: bölgelerin yeri değişince artar, eski kayıttaki yer yeni yerine taşınır. */
export const LAND = 2;
/** Kayıttaki yer kullanılamazsa en yakınına dönülen güvenli duraklar. */
export const HAVENS: readonly { x: number; z: number }[] = [anchor('observatory', 'dome')!, anchor('goldenfield', 'square')!, anchor('mirrorcove', 'pier')!, anchor('windteeth', 'fire')!, anchor('rootlibrary', 'door')!, anchor('ashcrown', 'camp')!];
/** İlk haritadaki yerin bugünkü karşılığı: içinde durduğu bölgeyle birlikte kayar. */
export function relocated<S extends PlayerSave>(at: S): S {
  if (at.land === LAND) return at;
  const far = (r: (typeof REGIONS)[number]): number => Math.hypot((at.x - r.home[0]) / r.rx, (at.z - r.home[1]) / r.rz);
  return carried(REGIONS.reduce((a, b) => (far(b) < far(a) ? b : a)).id, at);
}

const TOP_SPELLS = 4;

export const pack = (cells: Uint8Array): string => { let s = ''; for (const c of cells) s += String.fromCharCode(c); return btoa(s); };
export const unpack = (data: string, cells: Uint8Array): void => { const s = atob(data); if (s.length === cells.length) for (let i = 0; i < s.length; i++) cells[i] = s.charCodeAt(i); };

export const finaleOf = (line: Finale['line'], used: Record<string, number>, seconds: number, firstLine: LineId | null, endedAt: string | null): Finale => ({
  line, seconds, firstLine, date: new Date(endedAt ?? 0),
  spells: Object.entries(used).filter(([k]) => !k.endsWith('.grand')).sort((a, b) => b[1] - a[1]).slice(0, TOP_SPELLS).map(([k]) => k),
});
