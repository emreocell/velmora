/** Bir kurulum işi. Girdi küçük ya da sıkıştırılmıştır, işçi açılamazsa burada tekrar kullanılabilir. */
export async function prepare<T>(start: () => Worker, input: unknown): Promise<T | undefined> {
  let worker: Worker | undefined;
  try {
    const task = worker = start();
    return await new Promise<T>((done, fail) => {
      task.onmessage = (e: MessageEvent<T>) => done(e.data);
      task.onerror = task.onmessageerror = fail;
      void Promise.resolve(input).then((data) => task.postMessage(data)).catch(fail);
    });
  } catch { return undefined; }
  finally { worker?.terminate(); }
}
