/** Ustalığın oyunun içindeki anları; `ustalik` sahnesi açar, tek başına sahne değildir. `oyun` sahnesinin seçenekleri geçer. */
import type { App } from '../app';
import { STEPS } from '../combat/mastery';
import type { Element, Lab } from '../contracts';
import { STEP } from '../core/loop';
import { ELEMENTS } from '../game/spellbook';
import game from './oyun';

const PLACE = '-12,640,0', CHAPTER = 'heart.2', SETTLE = 1500;
/** Sahnenin açılışındaki basamaklar: sayfada her durum görünsün. */
const SPREAD: Record<Element, number> = { fire: 3.6, frost: 2.3, wind: 5, storm: 1.7 };
/** Basamak anı bu kadar sonra gelir; kilitli kademede tuş o andan sonra basılı kalır, sn. */
const RISE_AT = 0.3;

const pointsFor = (at: number): number => { const rank = Math.floor(at), base = STEPS[rank - 1]!; return base + (at - rank) * ((STEPS[rank] ?? base) - base); };

export const inGame = async (stage: Parameters<Lab['start']>[0], an: string): Promise<Awaited<ReturnType<Lab['start']>>> => {
  const { query } = stage, element = (query.get('element') ?? 'fire') as Element, rank = Number(query.get('kademe') ?? (an === 'kilit' ? 1 : 3)), inner = new URLSearchParams(query);
  inner.set('an', 'serbest'); if (!inner.has('yer')) inner.set('yer', PLACE); if (!inner.has('adim')) inner.set('adim', CHAPTER);
  const run = await game.start({ ...stage, query: inner }), app = (window as unknown as { __oyun: App }).__oyun, { flow, ui } = app, { input } = app.game, { mastery } = flow.craft;
  // Çekim yapan makinenin hareket ayarı anı değiştirmesin.
  ui.model.settings.reducedMotion = query.has('azalt'); if (query.get('dil') === 'en') ui.model.settings.lang = 'en'; ui.apply();
  for (const e of ELEMENTS) mastery.points[e] = pointsFor(SPREAD[e]);
  if (an !== 'sayfa') mastery.points[element] = an === 'atla' ? STEPS[rank - 1]! - 1 : STEPS[rank - 1]!;
  for (let i = 0; i < SETTLE && ui.titling; i++) { flow.journey.talks.length = 0; app.advance(STEP); }
  if (an === 'sayfa') { ui.go('pause'); app.advance(STEP); ui.go('mastery'); }
  let clock = 0, risen = false;
  const drive = (): void => {
    if (clock < RISE_AT) return;
    if (an === 'atla' && !risen) { risen = true; mastery.hit(element, 'lab'); }
    if (an === 'kilit') input.set('script', element, true);
  };
  return {
    update: (dt: number) => { clock += dt; if (dt > 0) { drive(); app.advance(dt); } },
    reset: () => undefined,
    render: () => (run as unknown as { render(): void }).render(),
  } as Awaited<ReturnType<Lab['start']>>;
};
