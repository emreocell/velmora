/** Sekme arkadayken oyunu yürüten nabız; `step` geçen süreyi alır, sn. Durduran işlevi verir. */
export function afar(step: (dt: number) => void, /** En sık, ms. */ every = 0): () => void {
  const worker = new Worker(new URL('./pulse.ts', import.meta.url), { type: 'module' }); let was = performance.now();
  worker.onmessage = () => { const now = performance.now(), past = now - was; if (past < every) return; was = now; step(past / 1000); };
  return () => worker.terminate();
}
