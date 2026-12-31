import type { Meter } from './index';
import type { Props } from './schema';

type Match = Props<'karsilasma'>;
function latency(seconds: number): Match['gecikme'] {
  return !seconds ? 'yok' : seconds < 0.05 ? '0-49' : seconds < 0.1 ? '50-99' : seconds < 0.2 ? '100-199' : '200+';
}

/** Raundlar tek maç. Bekleme ilk lobi ya da geri sayımla başlar. */
export function matchLog(measure: Meter['measure'] | undefined, clock: () => number = () => performance.now() / 1000) {
  let since: number | null = null, lobby: number | null = null, bekleme = 0;
  return (phase: string, mod: Match['mod'], robot: boolean, silah?: Match['silah'], trip = 0, direct = false, result?: Match['sonuc']) => {
    if (!measure) return;
    if (since === null && (phase === 'lobby' || phase === 'count')) lobby ??= clock();
    if (phase === 'fight' && since === null) {
      since = clock(); bekleme = Math.round(since - (lobby ?? since)); lobby = null;
      measure('mac', { mod, durum: 'basladi', sure: 0, robot });
    }
    if (since === null || !['done','won','lost','lobby'].includes(phase)) return;
    const sure = Math.round(clock() - since); since = null;
    if (phase !== 'lobby') measure('mac', { mod, durum: 'bitti', sure, robot });
    else lobby = clock();
    const sonuc = phase === 'lobby' ? 'birakti' : result ?? (phase === 'won' ? 'kazandi' : 'kaybetti');
    if (silah) measure('karsilasma', { mod, sure, bekleme, sonuc, silah, gecikme: latency(robot ? 0 : trip), yol: robot ? 'robot' : direct ? 'p2p' : 'sunucu' });
  };
}
