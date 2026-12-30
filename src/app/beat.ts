/** Kare döngüsü: sekme arkadayken durur; dönüşte uyunan süre atlanır, dünya sıçramaz. */
export interface Beat { setAnimationLoop(step: ((now: number) => void) | null): void }

export function keepBeat(beat: Beat, step: (seconds: number) => void, page: Pick<Document, 'hidden' | 'addEventListener'> = document): void {
  let last = NaN;
  const frame = (now: number): void => {
    // Uyanınca ilk kare yalnız saati kurar.
    const seconds = Number.isNaN(last) ? 0 : Math.max(0, now - last) / 1000;
    last = now;
    step(seconds);
  };
  const wake = (): void => { last = NaN; beat.setAnimationLoop(page.hidden ? null : frame); };
  page.addEventListener('visibilitychange', wake);
  wake();
}
