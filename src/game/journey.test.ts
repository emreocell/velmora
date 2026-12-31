import { expect, it, vi } from 'vitest';
import { createEvents } from '../core/events';
import { isStep } from '../olcum/schema';
import { QUESTS } from '../story/quests';
import { Journey } from './journey';

it('biten her adımı bir kez söyler; yarım sayaç ve kayıt yükleme söylemez', () => {
  const events = createEvents(), journey = new Journey(events), said = vi.fn(); events.on('story:step', ({ step }) => said(step));
  const first = journey.needs[0]!, { quest, when } = first; journey.restore(journey.state); expect(said).not.toHaveBeenCalled();
  const poke = (): void => { if (when.on === 'talk') events.emit('story:talk', { npc: when.npc }); else if (when.on === 'collect') events.emit('story:collect', { item: when.item }); else if (when.on === 'flag') events.emit('story:flag', { flag: when.flag }); else throw new Error(when.on); };
  for (let i = 0; i < first.count - 1; i++) poke(); expect(said).not.toHaveBeenCalled();
  poke(); expect(said.mock.calls).toEqual([[`${quest.id}.${first.step}`]]);
});
it('ölçüm hikâyenin bütün adımlarını tanır', () => { for (const { id, steps } of QUESTS) for (let i = 0; i < steps.length; i++) expect(isStep(`${id}.${i}`), `${id}.${i}`).toBe(true); });
