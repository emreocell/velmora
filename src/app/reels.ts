/** Filmlerin tek listesi: hangisi hazır, hangisi ne zaman oynar, hangisi sıradadır. Oynatma `film.ts`te, sıraya koyma `programme.ts`tedir. */
import { activeQuests } from '../story/machine';
import type { StoryState, Trigger } from '../story/types';

/**
 * `ready`: yeni kurgu `public/film/<ad>.mp4` olarak geldi. Gelen her film için yalnız burada true yazılır.
 * `old`: o gelene dek yerine çalan eski dosya. İkisi de yoksa oyun film olmadan sürer.
 */
export const FILMS = {
  acilis: { ready: true },
  'nobetci-once': { ready: true }, 'nobetci-sonra': { ready: true },
  'turna-once': { ready: true }, 'turna-sonra': { ready: true },
  'kok-once': { ready: true }, 'kok-sonra': { ready: true },
  'geyik-once': { ready: true }, 'geyik-sonra': { ready: true },
  'kiyi-once': { ready: true }, 'kiyi-sonra': { ready: true },
  'ejder-once': { ready: true }, 'ejder-sonra': { ready: true },
  'kapanis-1': { ready: true }, 'kapanis-2': { ready: true },
} satisfies Record<string, { ready: boolean; old?: string }>;
export type FilmId = keyof typeof FILMS;

/** Çalacak dosyanın adı; yoksa null. */
export const fileOf = (id: FilmId): string | null => { const film: { ready: boolean; old?: string } = FILMS[id]; return film.ready ? id : film.old ?? null; };

/** Koruyucuyla dövüş başlarken. Fırtınası dağılan ejderha ikinci kez tanıtılmaz. */
export const BEFORE: Readonly<Record<string, FilmId>> = { 'stone-sentinel': 'nobetci-once', 'cliff-crane': 'turna-once', 'root-mother': 'kok-once', 'frost-stag': 'geyik-once', 'last-guardian-storm': 'ejder-once' };
/** Koruyucu yatışınca. Fırtına dağılınca film yok, Oda'nın sesi doğrudan gelir. */
export const AFTER: Readonly<Record<string, FilmId>> = { 'stone-sentinel': 'nobetci-sonra', 'cliff-crane': 'turna-sonra', 'root-mother': 'kok-sonra', 'frost-stag': 'geyik-sonra', 'last-guardian-crown': 'ejder-sonra' };
/** Hikâye işareti verilince. */
export const ON_FLAG: Readonly<Record<string, FilmId>> = { 'tide.returned': 'kiyi-sonra', 'seal.drawn': 'kapanis-1' };
/** Tirel'den sonra, koyun boş yatağına inince. */
export const SHORE: FilmId = 'kiyi-once';
/** Son konuşmadan sonra, afişten önce. */
export const LAST: FilmId = 'kapanis-2';

/** Bir film bu kadar adım önceden indirilmeye başlar. */
const AHEAD = 2;
const around = (when: Trigger): (FilmId | undefined)[] => {
  if (when.on === 'defeat') return [BEFORE[when.target], AFTER[when.target]];
  if (when.on === 'talk') return when.npc === 'tirel' ? [SHORE] : [];
  if (when.on !== 'flag') return [];
  return when.flag === 'sentinel.wrists' ? [BEFORE['stone-sentinel']] : [ON_FLAG[when.flag], when.flag === 'seal.drawn' ? LAST : undefined];
};
/** Sırası yaklaşan filmler, yakından uzağa. */
export const comingUp = (s: StoryState): FilmId[] => {
  const open = activeQuests(s).map((q) => q.steps.slice(s.step[q.id] ?? 0));
  return [...new Set(Array.from({ length: AHEAD + 1 }, (_, i) => open.flatMap((steps) => (steps[i] ? around(steps[i].when) : []))).flat())].filter((id): id is FilmId => id !== undefined);
};
