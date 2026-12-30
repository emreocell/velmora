import type { EventBus, GameEvents } from '../contracts';

type Handler = (e: never) => void;

export const createEvents = (): EventBus => {
  const handlers = new Map<keyof GameEvents, Set<Handler>>();
  return {
    on(kind, f) {
      let set = handlers.get(kind);
      if (!set) handlers.set(kind, (set = new Set()));
      set.add(f as Handler);
      return () => { set.delete(f as Handler); };
    },
    emit(kind, e) {
      // Bir dinleyicinin hatası ötekileri ve oyun döngüsünü durdurmasın.
      for (const f of handlers.get(kind) ?? []) {
        try { f(e as never); } catch (err) { console.error(`olay ${kind}`, err); }
      }
    },
  };
};
