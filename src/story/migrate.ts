import { settled } from './machine';
import { QUESTS } from './quests';
import type { Flag, QuestId, StoryState } from './types';

const TIDE = QUESTS.find((q) => q.id === 'tide')!.steps.length;

/** Sonradan araya giren adımlar, eklendikleri sırayla. Bayrağı olmadan sırasını geçmiş görev eski kayıttır: adım yapılmış sayılır, gerisi birer kayar. */
const ADDED: readonly { quest: QuestId; flag: Flag }[] = [{ quest: 'wind', flag: 'windteeth.chimed' }, { quest: 'wind', flag: 'windteeth.risen' }];
const placeOf = ({ quest, flag }: (typeof ADDED)[number]): number => QUESTS.find((q) => q.id === quest)!.steps.findIndex(({ when }) => when.on === 'flag' && when.flag === flag);

/**
 * `tide` görevinden önceki kayıt: tebeşir o zaman `heart` görevinin ilk adımıydı. O adımı geçen oyuncu için deniz dönmüştür,
 * geri kalan adımlar birer geri kayar. Yeni kayıtlarda `heart` ancak `tide` bitince ilerlediğinden bir daha dokunulmaz.
 */
export function migrated(old: StoryState): StoryState {
  const step = { ...old.step }, flags = [...old.flags];
  for (const added of ADDED) {
    const { quest, flag } = added, at = step[quest] ?? 0;
    if (at > placeOf(added) && !flags.includes(flag)) { flags.push(flag); step[quest] = at + 1; }
  }
  if (step.heart && !step.tide) { step.tide = TIDE; step.heart--; if (!flags.includes('tide.returned')) flags.push('tide.returned'); }
  return settled({ ...old, step, flags });
}
