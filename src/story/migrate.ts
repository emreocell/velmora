import { settled } from './machine';
import { QUESTS } from './quests';
import type { StoryState } from './types';

const TIDE = QUESTS.find((q) => q.id === 'tide')!.steps.length;

/**
 * `tide` görevinden önceki kayıt: tebeşir o zaman `heart` görevinin ilk adımıydı. O adımı geçen oyuncu için deniz dönmüştür,
 * geri kalan adımlar birer geri kayar. Yeni kayıtlarda `heart` ancak `tide` bitince ilerlediğinden bir daha dokunulmaz.
 */
export function migrated(old: StoryState): StoryState {
  const heart = old.step.heart ?? 0;
  if (!heart || old.step.tide) return settled(old);
  return settled({ ...old, step: { ...old.step, tide: TIDE, heart: heart - 1 }, flags: old.flags.includes('tide.returned') ? old.flags : [...old.flags, 'tide.returned'] });
}
