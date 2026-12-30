/** Bölgelerin özgün adımlarında takılana ipucu: yakınındayken ilerleme olmadan geçen süre dolunca tek cümle. İlerleyince susar. */
import type { Localized } from '../contracts';
import { t } from '../story/types';
import { targetOf, type Journey, type Need } from './journey';
import { flatDistance } from './places';

/** İlerlemesiz geçen süre, sn; bu yakınlıkta sayılır, m. */
export const STUCK = 25;
const NEAR = 70;
const TIPS: Readonly<Record<string, Localized>> = {
  'windteeth.chimed': t('Sıradaki çanın üstünde işaret var, onu çal {{key:interact}}', 'The next bell now has a sign above it. Ring that one {{key:interact}}'),
  'root-page.last': t('Sayfa birkaç kaçışta yorulur; ayaz ya da rüzgâr onu hemen durdurur {{key:frost wind}}', 'The page tires after a few hops; frost or wind stops it at once {{key:frost wind}}'),
  'ice-fish': t('Ateş buzu hemen eritir; ateşin yoksa saldırıyı basılı tutup ağır vur {{key:fire attack}}', 'Fire melts the ice at once. Or hold attack for a heavy blow {{key:fire attack}}'),
  'windteeth.risen': t('Avlunun ortasında zıpla, havadayken bir daha zıpla: akım taşır {{key:jump}}', 'Jump in the middle of the yard, then again in the air: the current lifts you {{key:jump}}'),
};

/** Adımın ipucu adı; sayılan adımda sona kalanın kendi adı vardır. */
const nameOf = ({ when, have, count }: Need): string => { const name = targetOf(when), last = `${name}.last`; return count > 1 && have === count - 1 && last in TIPS ? last : name; };

export interface NudgeHost { journey: Journey; whereIs(need: Need): { x: number; z: number } | null; /** Adımın içindeki ilerleme; değişince süre baştan sayılır. */ progress(need: Need): number; /** Şu an ipucu gerekmez. */ quiet(need: Need): boolean }

export class Nudge {
  /** Ekrandaki ipucu. */ text: Localized | null = null;
  private seconds = 0; private step = ''; private progress = 0;
  constructor(private readonly host: NudgeHost) {}

  /** `counts`: oyun oyuncunun elinde ve savaş yok. */
  update(dt: number, counts: boolean, player: { x: number; z: number }): void {
    const { host } = this, need = host.journey.needs.find((n) => { const at = nameOf(n) in TIPS && !host.quiet(n) && host.whereIs(n); return at && flatDistance(at, player) < NEAR; });
    if (!need) { this.reset(); return; }
    const step = nameOf(need), progress = host.progress(need);
    if (step !== this.step || progress !== this.progress) { this.reset(); this.step = step; this.progress = progress; }
    if (counts) this.seconds += dt;
    this.text = this.seconds > STUCK ? TIPS[step]! : null;
  }
  /** Bu adımda ipucu veriliyor. */
  shows(step: string): boolean { return this.text !== null && this.step === step; }
  reset(): void { this.seconds = 0; this.step = ''; this.text = null; }
}
