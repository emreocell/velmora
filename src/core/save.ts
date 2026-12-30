const VERSION = 1;
type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Bölümlere ayrılmış kayıt. Her modül kendi dilimini yazar; bozuk ya da eski kayıt oyunu düşürmez. */
export interface Save {
  read<T>(slice: string): T | null;
  write(slice: string, data: unknown): void;
  /** Yalnız bu dilimi hemen diske yazar; başka sekmenin yazdığı dilimlere dokunmaz. */
  put(slice: string, data: unknown): void;
  /** Bekleyen değişikliği diske yazar. */
  flush(): boolean;
  clear(): void;
}

export const createSave = (storage: KeyValue | null, key = 'kayit'): Save => {
  const onDisk = (): Record<string, unknown> => {
    try {
      const raw = JSON.parse(storage?.getItem(key) ?? 'null') as { v: number; slices: Record<string, unknown> } | null;
      if (raw?.v === VERSION && raw.slices && typeof raw.slices === 'object') return raw.slices;
    } catch { /* bozuk kayıt: temiz başla */ }
    return {};
  };
  let slices = onDisk();
  let dirty = false;
  return {
    read: <T>(slice: string) => (slices[slice] as T | undefined) ?? null,
    write(slice, data) { slices[slice] = data; dirty = true; },
    put(slice, data) {
      slices[slice] = data;
      try { storage?.setItem(key, JSON.stringify({ v: VERSION, slices: { ...onDisk(), [slice]: data } })); } catch { dirty = true; }
    },
    flush() {
      if (!dirty) return true;
      try {
        storage?.setItem(key, JSON.stringify({ v: VERSION, slices }));
        dirty = false;
        return true;
      } catch { return false; }
    },
    clear() { slices = {}; dirty = false; storage?.removeItem(key); },
  };
};

/** Gizli sekmede `localStorage`'a dokunmak bile hata atabilir. */
export const browserStorage = (): KeyValue | null => {
  try { return globalThis.localStorage ?? null; } catch { return null; }
};
