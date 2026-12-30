import { expect, it } from 'vitest';
import { keepBeat } from './beat';

it('sekme arkadayken kare gelmez, dönünce uyunan süre sayılmaz', () => {
  let loop: ((now: number) => void) | null = null, turn = (): void => {};
  const page = { hidden: false, addEventListener: (_: string, f: () => void) => { turn = f; } }, steps: number[] = [];
  keepBeat({ setAnimationLoop: (f) => { loop = f; } }, (s) => steps.push(s), page as unknown as Document);
  const tick = (now: number): void => loop?.(now);
  tick(1000); tick(1016);
  page.hidden = true; turn(); tick(5000);
  page.hidden = false; turn(); tick(90000); tick(90016);
  expect(steps).toEqual([0, 0.016, 0, 0.016]);
});
